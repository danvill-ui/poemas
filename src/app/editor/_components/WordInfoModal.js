'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Sparkles, X } from 'lucide-react';

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function findVerbForm(conjugations, target) {
  if (!conjugations || typeof conjugations !== 'object' || !target) return null;
  const normTarget = normalizeText(target);

  for (const modo of Object.keys(conjugations)) {
    const tiempos = conjugations[modo];
    if (!tiempos || typeof tiempos !== 'object') continue;

    if (modo === 'non_personal') {
      for (const forma of Object.keys(tiempos)) {
        const val = tiempos[forma];
        if (typeof val === 'string' && normalizeText(val).includes(normTarget)) {
          return { modo, tiempo: forma, persona: null };
        }
      }
      continue;
    }

    for (const tiempo of Object.keys(tiempos)) {
      const personas = tiempos[tiempo];
      if (!personas || typeof personas !== 'object') continue;

      for (const persona of Object.keys(personas)) {
        const val = personas[persona];
        if (typeof val === 'string' && normalizeText(val).includes(normTarget)) {
          return { modo, tiempo, persona };
        }
      }
    }
  }

  return null;
}

function extractRaeDetails(rae, rawWord) {
  const meanings =
    (Array.isArray(rae?.data?.meanings) && rae.data.meanings) ||
    (Array.isArray(rae?.meanings) && rae.meanings) ||
    [];

  const acepciones = [];
  const sinonimosSet = new Set();
  const antonimosSet = new Set();
  const origenes = [];

  for (const m of meanings) {
    if (m?.origin && (m.origin.raw || m.origin.text || m.origin.voice || m.origin.type)) {
      origenes.push({
        origen_raw: m.origin.raw || '',
        origen_texto: m.origin.text || '',
        tipo: m.origin.type || '',
        voz: m.origin.voice || '',
      });
    }

    const senses = Array.isArray(m?.senses) ? m.senses : [];
    for (const s of senses) {
      acepciones.push({
        numero: s?.meaning_number ?? '',
        descripcion: s?.description || s?.raw || '',
        categoria: s?.category || '',
        uso: s?.usage || '',
      });

      if (Array.isArray(s?.synonyms)) {
        s.synonyms.forEach((syn) => syn && sinonimosSet.add(String(syn).trim()));
      }
      if (Array.isArray(s?.antonyms)) {
        s.antonyms.forEach((ant) => ant && antonimosSet.add(String(ant).trim()));
      }
    }
  }

  const personaVerbal = findVerbForm(meanings[0]?.conjugations, rawWord);

  return {
    sinonimos: Array.from(sinonimosSet),
    antonimos: Array.from(antonimosSet),
    acepciones,
    origenes,
    personaVerbal,
  };
}

export default function WordInfoModal({
  isOpen,
  onClose,
  palabra,
  rae,
  source,
  loading,
  error,
}) {
  const [activeTab, setActiveTab] = useState('sinonimos');

  useEffect(() => {
    if (isOpen) setActiveTab('sinonimos');
  }, [isOpen, palabra]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const active = document.activeElement;
    if (active && typeof active.blur === 'function') active.blur();

    const rafId = requestAnimationFrame(() => {
      const current = document.activeElement;
      if (current && current !== document.body && typeof current.blur === 'function') {
        current.blur();
      }
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      cancelAnimationFrame(rafId);
    };
  }, [isOpen]);

  const details = useMemo(() => extractRaeDetails(rae, palabra), [rae, palabra]);

  if (!isOpen) return null;

  const notFound = rae?.encontrado === false;

  const tabs = [
    { id: 'sinonimos', label: `Sinónimos (${details.sinonimos.length})` },
    { id: 'antonimos', label: `Antónimos (${details.antonimos.length})` },
    { id: 'acepciones', label: `Acepciones (${details.acepciones.length})` },
    { id: 'origen', label: `Origen (${details.origenes.length})` },
    { id: 'verbal', label: 'Forma verbal' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="word-modal-title"
        className="w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Cabecera */}
        <div className="px-5 py-4 bg-amber-50/80 border-b border-amber-200/70 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen size={18} className="text-amber-700 shrink-0" />
              <h2
                id="word-modal-title"
                className="text-lg font-bold tracking-wide text-slate-900 uppercase truncate"
              >
                {String(palabra || '')}
              </h2>
            </div>

            {source && !loading && !error && (
              <span className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300/70">
                <Sparkles size={11} />
                {source === 'rae' ? 'Obtenida de RAE y guardada' : 'Desde BD local'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Estados */}
        {loading && (
          <div className="p-6 text-sm text-slate-600 flex items-center gap-2.5">
            <span className="w-4 h-4 rounded-full border-2 border-amber-600 border-t-transparent animate-spin" />
            Consultando diccionario…
          </div>
        )}

        {!loading && error && (
          <p className="p-6 text-sm font-medium text-red-700 bg-red-50/50">{error}</p>
        )}

        {!loading && !error && notFound && (
          <p className="p-6 text-sm text-slate-600">
            No se encontró definición en la RAE para esta palabra.
          </p>
        )}

        {/* Contenido */}
        {!loading && !error && !notFound && (
          <>
            <div
              role="tablist"
              aria-label="Secciones de la palabra"
              className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors border ${
                      active
                        ? 'bg-white text-amber-900 border-amber-400 shadow-xs'
                        : 'bg-transparent text-slate-600 border-transparent hover:bg-white/70 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {activeTab === 'acepciones' &&
                (details.acepciones.length > 0 ? (
                  <ol className="list-decimal pl-5 space-y-2.5 text-sm text-slate-800 leading-relaxed">
                    {details.acepciones.map((a, idx) => (
                      <li key={`${a.numero}-${idx}`}>
                        {(a.categoria || a.uso) && (
                          <span className="text-xs italic text-slate-500 mr-1.5">
                            {[a.categoria, a.uso].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {a.descripcion}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-slate-500">Sin acepciones registradas.</p>
                ))}

              {activeTab === 'sinonimos' &&
                (details.sinonimos.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {details.sinonimos.map((s, idx) => (
                      <span
                        key={`${s}-${idx}`}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-950 border border-amber-200"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No hay sinónimos registrados.</p>
                ))}

              {activeTab === 'antonimos' &&
                (details.antonimos.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {details.antonimos.map((a, idx) => (
                      <span
                        key={`${a}-${idx}`}
                        className="px-3 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-800 border border-slate-200"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No hay antónimos registrados.</p>
                ))}

              {activeTab === 'origen' &&
                (details.origenes.length > 0 ? (
                  <div className="space-y-2.5">
                    {details.origenes.map((o, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <p className="text-sm text-slate-800">
                          {o.origen_raw || o.origen_texto}
                        </p>
                        {(o.tipo || o.voz) && (
                          <p className="mt-1 text-xs italic text-slate-500">
                            {[o.tipo, o.voz].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">Sin información etimológica.</p>
                ))}

              {activeTab === 'verbal' &&
                (details.personaVerbal ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-sm text-slate-800">
                    <p>
                      <strong className="font-semibold">Modo:</strong> {details.personaVerbal.modo}
                    </p>
                    <p>
                      <strong className="font-semibold">Tiempo:</strong> {details.personaVerbal.tiempo}
                    </p>
                    {details.personaVerbal.persona && (
                      <p>
                        <strong className="font-semibold">Persona:</strong>{' '}
                        {details.personaVerbal.persona}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No se identificó como una forma verbal conjugada.
                  </p>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}