'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { Compass, Tag, X } from 'lucide-react';

export const HITOS_VITALES = [
  'nacimiento',
  'matrimonio',
  'duelo',
  'muerte',
  'amor',
  'amistad',
  'guerra',
  'naturaleza',
  'viaje',
  'vida',
  'religión',
];

const MAX_TAGS = 10;

export function normalizeTagValue(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeHitoVital(value) {
  const val = normalizeTagValue(value);
  if (!val) return '';
  if (val === 'religion') return 'religión';
  return HITOS_VITALES.includes(val) ? val : '';
}

export function normalizeTagsList(input, max = MAX_TAGS) {
  let rawList = [];
  if (Array.isArray(input)) {
    rawList = input;
  } else if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        rawList = Array.isArray(parsed) ? parsed : trimmed.split(',');
      } catch (_) {
        rawList = trimmed.split(',');
      }
    } else {
      rawList = trimmed.split(',');
    }
  }

  return Array.from(
    new Set(
      rawList
        .map((item) =>
          typeof item === 'string' ? item : item?.nombre ?? item?.tema ?? item?.tag ?? ''
        )
        .map(normalizeTagValue)
        .filter(Boolean)
    )
  ).slice(0, max);
}

function buildUrl(baseUrl, path) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  const cleanPath = String(path || '').replace(/^\/+/, '');
  return cleanBase ? `${cleanBase}/${cleanPath}` : `/${cleanPath}`;
}

export default function SelectorHitoYTags({
  poemId: poemIdProp = null,
  userId = null,
  email = null,
  apiBaseUrl = '/api/poemas',
  persistRemote = true,
  hitoVital = '',
  hito_vital,
  onHitoVitalChange,
  tags = [],
  onTagsChange,
  sugerenciasTags = [],
  disabled = false,
  maxTags = MAX_TAGS,
  onSaveStart,
  onSaveSuccess,
  onSaveError,
}) {
  const params = useParams();
  const poemId = poemIdProp ?? params?.poemaId ?? params?.id ?? null;

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [remoteTags, setRemoteTags] = useState([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [savingField, setSavingField] = useState(null); // 'hito' | 'tags' | null

  const blurTimeoutRef = useRef(null);
  const hitoAbortRef = useRef(null);
  const hitoSeqRef = useRef(0);
  const tagsAbortRef = useRef(null);
  const tagsSeqRef = useRef(0);

  const authPayload = useMemo(() => {
    const payload = {};
    const numericId = Number(userId);
    if (Number.isInteger(numericId) && numericId > 0) payload.userId = numericId;
    if (typeof email === 'string' && email.trim()) payload.email = email.trim();
    return payload;
  }, [userId, email]);

  const rawHitoProp = hitoVital !== undefined && hitoVital !== '' ? hitoVital : hito_vital;
  const normalizedHito = useMemo(() => normalizeHitoVital(rawHitoProp), [rawHitoProp]);

  const normalizedTags = useMemo(() => normalizeTagsList(tags, maxTags), [tags, maxTags]);

  const mergedSuggestions = useMemo(
    () => normalizeTagsList([...sugerenciasTags, ...remoteTags], 500),
    [sugerenciasTags, remoteTags]
  );

  const filteredSuggestions = useMemo(() => {
    const q = normalizeTagValue(query);
    const selectedSet = new Set(normalizedTags.map(normalizeTagValue));

    return mergedSuggestions
      .filter((item) => !selectedSet.has(item))
      .filter((item) => (!q ? true : item.includes(q)))
      .slice(0, 8);
  }, [query, normalizedTags, mergedSuggestions]);

  useEffect(() => {
    if (disabled) setIsOpen(false);
  }, [disabled]);

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
      if (hitoAbortRef.current) hitoAbortRef.current.abort();
      if (tagsAbortRef.current) tagsAbortRef.current.abort();
    };
  }, []);

  // GET /tags con debounce y cancelación
  useEffect(() => {
    if (disabled || !isOpen) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingTags(true);
      try {
        const paramsObj = new URLSearchParams({
          q: query.trim(),
          limit: '15',
        });
        const res = await fetch(`${buildUrl(apiBaseUrl, 'tags')}?${paramsObj.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data?.tags)
          ? data.tags
          : Array.isArray(data?.items)
          ? data.items.map((i) => i?.tag ?? i?.nombre ?? i)
          : [];
        setRemoteTags(normalizeTagsList(list, 50));
      } catch (err) {
        if (err?.name !== 'AbortError') {
          console.warn('Error cargando sugerencias de tags:', err);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingTags(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, disabled, apiBaseUrl]);

  const postHitoVital = async (nextHito, seq) => {
    if (!poemId || !persistRemote) return null;

    if (hitoAbortRef.current) {
      hitoAbortRef.current.abort();
    }
    const controller = new AbortController();
    hitoAbortRef.current = controller;

    setSavingField('hito');
    onSaveStart?.('hito');

    try {
      const res = await fetch(buildUrl(apiBaseUrl, `${poemId}/hito-vital`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ...authPayload,
          hito_vital: nextHito || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Error al guardar el hito vital');
      }
      if (seq === hitoSeqRef.current) {
        const savedHito = normalizeHitoVital(data?.hito_vital ?? nextHito) || null;
        onHitoVitalChange?.(savedHito);
        onSaveSuccess?.('hito', data);
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      onSaveError?.('hito', err);
      throw err;
    } finally {
      if (seq === hitoSeqRef.current) {
        setSavingField(null);
      }
    }
  };

  const postTags = async (nextTags, seq) => {
    if (!poemId || !persistRemote) return null;

    if (tagsAbortRef.current) {
      tagsAbortRef.current.abort();
    }
    const controller = new AbortController();
    tagsAbortRef.current = controller;

    setSavingField('tags');
    onSaveStart?.('tags');

    try {
      const res = await fetch(buildUrl(apiBaseUrl, `${poemId}/tags`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ...authPayload,
          tags: nextTags,
          mode: 'replace',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Error al guardar las tags');
      }
      const savedTags = Array.isArray(data?.tags)
        ? normalizeTagsList(data.tags, maxTags)
        : nextTags;
      if (seq === tagsSeqRef.current) {
        onTagsChange?.(savedTags);
        onSaveSuccess?.('tags', data);
      }
      return data;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
      onSaveError?.('tags', err);
      throw err;
    } finally {
      if (seq === tagsSeqRef.current) {
        setSavingField(null);
      }
    }
  };

  const handleHitoChange = async (e) => {
    if (disabled) return;

    const prevHito = normalizedHito || null;
    const rawVal = e.target.value;
    const nextHito = rawVal ? normalizeHitoVital(rawVal) || null : null;

    onHitoVitalChange?.(nextHito);

    if (!persistRemote) return;
    if (!poemId) {
      console.warn('POST hito-vital omitido: falta poemId');
      return;
    }

    const seq = ++hitoSeqRef.current;
    try {
      await postHitoVital(nextHito, seq);
    } catch (_) {
      if (seq === hitoSeqRef.current) {
        onHitoVitalChange?.(prevHito);
      }
    }
  };

  const commitTagsChange = async (nextTags, prevTags) => {
    onTagsChange?.(nextTags);
    if (!persistRemote || !poemId) return;

    const seq = ++tagsSeqRef.current;
    try {
      await postTags(nextTags, seq);
    } catch (_) {
      if (seq === tagsSeqRef.current) {
        onTagsChange?.(prevTags);
      }
    }
  };

  const addTag = async (rawValue) => {
    if (disabled) return;
    const candidates = normalizeTagsList(rawValue, maxTags);
    if (!candidates.length) return;

    const prevTags = normalizedTags;
    const nextTags = Array.from(
      new Set([...normalizedTags.map(normalizeTagValue), ...candidates])
    ).slice(0, maxTags);

    setQuery('');
    setIsOpen(false);
    await commitTagsChange(nextTags, prevTags);
  };

  const removeTag = async (tagToRemove) => {
    if (disabled) return;
    const target = normalizeTagValue(tagToRemove);
    const prevTags = normalizedTags;
    const nextTags = normalizedTags.filter((t) => normalizeTagValue(t) !== target);
    await commitTagsChange(nextTags, prevTags);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (query.trim()) {
        addTag(query);
      }
    } else if (e.key === 'Backspace' && !query && normalizedTags.length > 0) {
      removeTag(normalizedTags[normalizedTags.length - 1]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const isBusy = disabled || savingField === 'tags';

  return (
    <div className="px-3 sm:px-5 py-2.5 bg-white border-b border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
      {/* Bloque 1: Hito vital (selección única) */}
      <div className="md:col-span-4 flex flex-col gap-1">
        <label
          htmlFor="hito-vital-select"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
        >
          <Compass size={13} className="text-amber-600" />
          Hito vital
          {savingField === 'hito' && (
            <span className="text-[11px] text-amber-700">Guardando…</span>
          )}
        </label>
        <select
          id="hito-vital-select"
          value={normalizedHito}
          disabled={disabled}
          onChange={handleHitoChange}
          className="w-full min-h-[38px] px-3 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-amber-500 disabled:opacity-50"
        >
          <option value="">Sin hito vital</option>
          {HITOS_VITALES.map((hito) => (
            <option key={hito} value={hito}>
              {hito.charAt(0).toUpperCase() + hito.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {/* Bloque 2: Autocomplete de tags de poemas (múltiples) */}
      <div className="md:col-span-8 flex flex-col gap-1 relative">
        <div className="flex items-center justify-between">
          <label
            htmlFor="tags-autocomplete-input"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
          >
            <Tag size={13} className="text-amber-600" />
            Tags del poema
            {savingField === 'tags' && (
              <span className="text-[11px] text-amber-700">Guardando…</span>
            )}
          </label>
          <span className="text-[11px] text-slate-400">
            {normalizedTags.length}/{maxTags}
          </span>
        </div>

        <div className="min-h-[38px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center gap-1.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-amber-500">
          {normalizedTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-900 border border-amber-200"
            >
              {tag}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => removeTag(tag)}
                aria-label={`Quitar tag ${tag}`}
                className="text-amber-700 hover:text-amber-950 disabled:opacity-40"
              >
                <X size={12} />
              </button>
            </span>
          ))}

          {normalizedTags.length < maxTags && (
            <input
              id="tags-autocomplete-input"
              type="text"
              value={query}
              disabled={isBusy}
              onFocus={() => {
                if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
                setIsOpen(true);
              }}
              onBlur={() => {
                blurTimeoutRef.current = setTimeout(() => {
                  if (query.trim()) addTag(query);
                  setIsOpen(false);
                }, 120);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                normalizedTags.length === 0
                  ? 'Buscar o añadir tags (Enter o coma)...'
                  : 'Añadir tag...'
              }
              className="min-w-[160px] flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          )}
        </div>

        {isOpen && !disabled && (filteredSuggestions.length > 0 || loadingTags) && (
          <ul
            role="listbox"
            className="absolute top-full left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg py-1"
          >
            {loadingTags && filteredSuggestions.length === 0 && (
              <li className="px-3 py-1.5 text-xs text-slate-400">Buscando tags…</li>
            )}
            {filteredSuggestions.map((sugerencia) => (
              <li key={sugerencia}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addTag(sugerencia);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-amber-50 hover:text-amber-900"
                >
                  {sugerencia}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
