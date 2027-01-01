'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getRoot,
  $getNearestNodeFromDOMNode,
  $isTextNode,
  $createParagraphNode,
  $createTextNode,
  $createLineBreakNode,
  KEY_ENTER_COMMAND,
  INSERT_LINE_BREAK_COMMAND,
  COMMAND_PRIORITY_HIGH,
} from 'lexical';
import { Check, Compass, GitCompare, Tag, X } from 'lucide-react';

import { getPoemMetrics, computeVerseDiff } from '@/utils/poemMetrics';
import { upsertPoemaEnLista } from '@/lib/store/userSlice';
import {
  HITOS_VITALES,
  composeTemasClave,
  normalizeHitoVital,
  splitTemasClave,
  cargarPoemaEditorService,
  guardarVersionPoemaService,
  publicarPoemaDirectoService,
  publicarVersionPoemaService,
  crearYPublicarPoemaService,
} from '../_lib/poemEditorService';

import WordInfoModal from './WordInfoModal';

const MAX_TAGS = 10;

const poemTheme = {
  paragraph: 'mb-1 leading-relaxed text-slate-800',
  quote: 'border-l-4 border-amber-500 pl-4 italic text-slate-600 my-3',
  text: {
    bold: 'font-bold',
    italic: 'italic',
    underline: 'underline',
    strikethrough: 'line-through',
  },
};

const FALLBACK_API_URL = 'https://apipoemas.onrender.com';

function getApiBaseUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return String(raw).trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
}

function normalizeTags(input) {
  const list = Array.isArray(input)
    ? input
    : typeof input === 'string'
    ? input.split(',')
    : [];

  return Array.from(
    new Set(
      list
        .map((t) => (typeof t === 'string' ? t : t?.nombre ?? t?.tema ?? ''))
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, MAX_TAGS);
}

function areTagListsEqual(a = [], b = []) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

async function fetchJsonSafe(url, options = {}) {
  try {
    const res = await fetch(url, options);
    const rawText = await res.text();

    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { rawText };
      }
    }

    return {
      status: res.status,
      ok: res.ok,
      data,
      networkError: null,
    };
  } catch (err) {
    return {
      status: 0,
      ok: false,
      data: null,
      networkError: err?.message || 'Error de red o CORS',
    };
  }
}

function getCaretPosition(clientX, clientY) {
  if (typeof document === 'undefined') return null;

  if (document.caretRangeFromPoint) {
    const range = document.caretRangeFromPoint(clientX, clientY);
    if (!range) return null;
    return { node: range.startContainer, offset: range.startOffset };
  }

  if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(clientX, clientY);
    if (!pos) return null;
    return { node: pos.offsetNode, offset: pos.offset };
  }

  return null;
}

function WordClickPlugin({ onWordClick }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (typeof onWordClick !== 'function') return;

    return editor.registerRootListener((rootElement) => {
      if (!rootElement) return;

      let touchTimer = null;

      const clearTouchTimer = () => {
        if (touchTimer) {
          clearTimeout(touchTimer);
          touchTimer = null;
        }
      };

      const extractWordAtPosition = (clientX, clientY) => {
        const caret = getCaretPosition(clientX, clientY);
        if (!caret) return;

        editor.getEditorState().read(
          () => {
            const lexicalNode = $getNearestNodeFromDOMNode(caret.node);
            if (!lexicalNode || !$isTextNode(lexicalNode)) return;

            const textContent = lexicalNode.getTextContent();
            const offset = Math.min(Math.max(caret.offset, 0), textContent.length);

            let start = offset;
            while (start > 0 && /[\p{L}\p{N}_'-]/u.test(textContent.charAt(start - 1))) {
              start--;
            }

            let end = offset;
            while (end < textContent.length && /[\p{L}\p{N}_'-]/u.test(textContent.charAt(end))) {
              end++;
            }

            const palabra = textContent.slice(start, end).trim();
            if (palabra.length > 0) {
              editor.blur();
              rootElement.blur?.();
              if (document.activeElement instanceof HTMLElement) {
                document.activeElement.blur();
              }
              onWordClick(palabra);
            }
          },
          { editor }
        );
      };

      const handleDoubleClick = (event) => {
        extractWordAtPosition(event.clientX, event.clientY);
      };

      const handleTouchStart = (event) => {
        if (event.touches.length !== 1) return;
        const { clientX, clientY } = event.touches[0];

        clearTouchTimer();
        touchTimer = setTimeout(() => {
          extractWordAtPosition(clientX, clientY);
          touchTimer = null;
        }, 500);
      };

      rootElement.addEventListener('dblclick', handleDoubleClick);
      rootElement.addEventListener('touchstart', handleTouchStart, { passive: true });
      rootElement.addEventListener('touchend', clearTouchTimer);
      rootElement.addEventListener('touchmove', clearTouchTimer, { passive: true });
      rootElement.addEventListener('touchcancel', clearTouchTimer);

      return () => {
        clearTouchTimer();
        rootElement.removeEventListener('dblclick', handleDoubleClick);
        rootElement.removeEventListener('touchstart', handleTouchStart);
        rootElement.removeEventListener('touchend', clearTouchTimer);
        rootElement.removeEventListener('touchmove', clearTouchTimer);
        rootElement.removeEventListener('touchcancel', clearTouchTimer);
      };
    });
  }, [editor, onWordClick]);

  return null;
}

function parsePoemId(rawId) {
  if (!rawId) return null;
  const str = String(rawId).trim();
  if (!str || str === 'nuevo' || str === 'new') return null;
  const lastSegment = str.split('-').pop();
  const num = Number(lastSegment);
  return Number.isFinite(num) && num > 0 ? num : str;
}

function getVersionText(version) {
  if (!version) return '';
  return version.plain_text ?? version.contenido ?? '';
}

function formatVersionLabel(version, index, total) {
  if (version?.message) return version.message;
  if (version?.fecha_version) {
    const d = new Date(version.fecha_version);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return `Versión ${total - index}`;
}

function EnterAsLineBreakPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        event?.preventDefault();
        return editor.dispatchCommand(INSERT_LINE_BREAK_COMMAND, false);
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor]);

  return null;
}

function EnsureEditablePlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editor.setEditable(true);
  }, [editor]);

  return null;
}

function PoemBridgePlugin({ onTextAndStateChange, versionToLoad, onVersionLoaded }) {
  const [editor] = useLexicalComposerContext();
  const isApplyingExternalRef = useRef(false);
  const lastLoadedKeyRef = useRef(null);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      if (isApplyingExternalRef.current) return;

      editorState.read(() => {
        const plainText = $getRoot().getTextContent();
        const editorStateJSON = JSON.stringify(editorState.toJSON());
        onTextAndStateChange({ plainText, editorStateJSON });
      });
    });
  }, [editor, onTextAndStateChange]);

  useEffect(() => {
    if (!versionToLoad) return;

    const text = getVersionText(versionToLoad);
    const stateStr = versionToLoad.editor_state
      ? typeof versionToLoad.editor_state === 'string'
        ? versionToLoad.editor_state
        : JSON.stringify(versionToLoad.editor_state)
      : '';
    const loadKey = `${versionToLoad.id ?? 'draft'}::${stateStr || text}`;

    if (lastLoadedKeyRef.current === loadKey) return;
    lastLoadedKeyRef.current = loadKey;

    isApplyingExternalRef.current = true;

    try {
      if (stateStr) {
        const parsed = editor.parseEditorState(stateStr);
        editor.setEditorState(parsed);
      } else {
        editor.update(() => {
          const root = $getRoot();
          root.clear();

          const lines = String(text).split(/\r?\n/);
          const paragraph = $createParagraphNode();

          lines.forEach((line, index) => {
            if (index > 0) paragraph.append($createLineBreakNode());
            if (line.length > 0) paragraph.append($createTextNode(line));
          });

          root.append(paragraph);
        });
      }
    } catch (err) {
      console.error('Error aplicando versión en Lexical:', err);
    } finally {
      editor.setEditable(true);
      requestAnimationFrame(() => {
        isApplyingExternalRef.current = false;
        onVersionLoaded?.();
      });
    }
  }, [editor, versionToLoad, onVersionLoaded]);

  return null;
}

function resolverPropiedadPoema(poem, isNewDraft, { userId, autorIds = [] }) {
  if (isNewDraft) return true;

  const ownerUserId =
    poem?.autor_usuario_id ?? poem?.usuario_id ?? poem?.usuarioId ?? null;
  if (ownerUserId != null && userId != null) {
    if (String(ownerUserId).trim() === String(userId).trim()) {
      return true;
    }
  }

  const poemOwnerAutorId = poem?.autor_id ?? poem?.autorId ?? null;
  if (poemOwnerAutorId != null) {
    const normalizedAutorIds = autorIds
      .filter((v) => v != null && String(v).trim() !== '')
      .map((v) => String(v).trim());
    if (normalizedAutorIds.includes(String(poemOwnerAutorId).trim())) {
      return true;
    }
  }

  return false;
}

function createEmptyWorkspace(poemId = null) {
  return {
    isNewDraft: !poemId,
    poem: {
      id: poemId || null,
      title: 'Poema sin título',
      titulo: 'Poema sin título',
      estado: 'borrador',
      hito_vital: null,
      temas_clave: [],
    },
    commits: [],
  };
}

export default function PoemLexicalEditor(props) {
  const { user, initialWorkspace } = props;
  const rawPoemId = props.poemaId ?? props.poemId;

  const dispatch = useDispatch();
  const { autorId, sessionUser, poeta } = useSelector((state) => state.user);

  const effectiveUserId = sessionUser?.id ?? user?.id ?? null;
  const effectiveEmail = sessionUser?.email ?? user?.email ?? null;
  const effectiveRole = String(sessionUser?.rol ?? user?.rol ?? '')
    .trim()
    .toLowerCase();
  const isAdmin = effectiveRole === 'admin';

  const resolvedId = useMemo(
    () => parsePoemId(rawPoemId ?? initialWorkspace?.poem?.id),
    [rawPoemId, initialWorkspace?.poem?.id]
  );

  const [workspace, setWorkspace] = useState(
    () => initialWorkspace || createEmptyWorkspace(resolvedId)
  );

  const autorKey = [
    autorId ?? '',
    typeof sessionUser?.autor === 'object'
      ? sessionUser?.autor?.id ?? ''
      : sessionUser?.autor ?? '',
    typeof user?.autor === 'object' ? user?.autor?.id ?? '' : user?.autor ?? '',
  ].join('|');

  const ownerAutorIds = useMemo(
    () => autorKey.split('|').filter(Boolean),
    [autorKey]
  );

  const isOwnPoem = useMemo(
    () =>
      resolverPropiedadPoema(workspace.poem, workspace.isNewDraft, {
        userId: effectiveUserId,
        autorIds: ownerAutorIds,
      }),
    [workspace.poem, workspace.isNewDraft, effectiveUserId, ownerAutorIds]
  );

  const useAdminDirectEdit = isAdmin && !isOwnPoem;

  const commits = useMemo(
    () => workspace.commits || workspace.versions || [],
    [workspace.commits, workspace.versions]
  );
  const [selectedCommitId, setSelectedCommitId] = useState(() => commits[0]?.id ?? '');

  const selectedVersion = useMemo(() => {
    if (!commits.length) return null;
    return commits.find((c) => String(c.id) === String(selectedCommitId)) || commits[0];
  }, [commits, selectedCommitId]);

  const initialSplit = useMemo(
    () => splitTemasClave(workspace.poem?.temas_clave ?? workspace.poem?.temas ?? []),
    [workspace.poem?.temas_clave, workspace.poem?.temas]
  );

  const baseText = useAdminDirectEdit
    ? workspace.poem?.contenido ?? workspace.poem?.texto ?? getVersionText(selectedVersion)
    : getVersionText(selectedVersion);
  const baseTitle = workspace.poem?.title || workspace.poem?.titulo || 'Poema sin título';
  const baseHito = normalizeHitoVital(
    workspace.poem?.hito_vital ?? workspace.poem?.hitoVital ?? initialSplit.hitoVital
  );
  const baseTags = useMemo(
    () => normalizeTags(initialSplit.tags),
    [initialSplit.tags]
  );

  const [title, setTitle] = useState(baseTitle);
  const [hitoVital, setHitoVital] = useState(baseHito);
  const [tags, setTags] = useState(baseTags);
  const [tagInput, setTagInput] = useState('');
  const [draft, setDraft] = useState({
    plainText: baseText,
    editorStateJSON: selectedVersion?.editor_state
      ? JSON.stringify(selectedVersion.editor_state)
      : null,
  });

  const [versionToLoad, setVersionToLoad] = useState(selectedVersion);
  const [compareTargetCommit, setCompareTargetCommit] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const [wordModal, setWordModal] = useState({
    isOpen: false,
    palabra: '',
    rae: null,
    source: null,
    loading: false,
    error: null,
  });

  const noticeTimeoutRef = useRef(null);
  const lastSavedAtRef = useRef(0);

  const notify = useCallback((msg) => {
    setStatusNotice(msg);
    if (noticeTimeoutRef.current) clearTimeout(noticeTimeoutRef.current);
    noticeTimeoutRef.current = setTimeout(() => setStatusNotice(''), 3000);
  }, []);

  const syncEditorUrlToPoemId = useCallback((newId) => {
    if (typeof window === 'undefined' || !newId) return;
    const cleanId = encodeURIComponent(String(newId).trim());
    const targetUrl = `/editor/${cleanId}`;
    if (window.location.pathname !== targetUrl) {
      window.history.replaceState(window.history.state, '', targetUrl);
    }
  }, []);

  useEffect(() => () => clearTimeout(noticeTimeoutRef.current), []);

  const addTagsFromText = useCallback(
    (rawValue) => {
      const candidates = normalizeTags(rawValue).filter((t) => t !== hitoVital);
      if (!candidates.length) return;

      setTags((prev) => Array.from(new Set([...prev, ...candidates])).slice(0, MAX_TAGS));
    },
    [hitoVital]
  );

  const handleHitoChange = useCallback((e) => {
    const nextHito = normalizeHitoVital(e.target.value);
    setHitoVital(nextHito);
    if (nextHito) {
      setTags((prev) => prev.filter((t) => t !== nextHito));
    }
  }, []);

  const handleTagKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (tagInput.trim()) {
        addTagsFromText(tagInput);
        setTagInput('');
      }
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleRemoveTag = (tagToRemove) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleWordClick = useCallback(async (rawWord) => {
    const palabra = String(rawWord || '')
      .trim()
      .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');

    if (!palabra) return;

    setWordModal({
      isOpen: true,
      palabra,
      rae: null,
      source: null,
      loading: true,
      error: null,
    });

    const baseUrl = getApiBaseUrl();
    const res = await fetchJsonSafe(
      `${baseUrl}/palabra/${encodeURIComponent(palabra.toLowerCase())}`,
      { cache: 'no-store' }
    );

    if (!res.ok) {
      setWordModal((prev) => ({
        ...prev,
        loading: false,
        error: res.data?.error || res.networkError || 'No se pudo obtener la información.',
      }));
      return;
    }

    setWordModal({
      isOpen: true,
      palabra: res.data?.palabra?.texto || palabra,
      rae: res.data?.palabra?.rae || null,
      source: res.data?.source || null,
      loading: false,
      error: null,
    });
  }, []);

  const metrics = useMemo(() => getPoemMetrics(draft.plainText), [draft.plainText]);

  const verseDiffParts = useMemo(() => {
    if (useAdminDirectEdit || !compareTargetCommit) return [];
    return computeVerseDiff(getVersionText(compareTargetCommit), draft.plainText);
  }, [useAdminDirectEdit, compareTargetCommit, draft.plainText]);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      if (!resolvedId) {
        if (Date.now() - lastSavedAtRef.current < 1500) return;
        const empty = initialWorkspace || createEmptyWorkspace(null);
        setWorkspace(empty);
        setTitle(empty.poem?.title || empty.poem?.titulo || 'Poema sin título');
        setHitoVital('');
        setTags([]);
        setTagInput('');
        setSelectedCommitId('');
        setCompareTargetCommit(null);
        setDraft({ plainText: '', editorStateJSON: null });
        return;
      }

      if (!effectiveUserId) return;

      try {
        const data = await cargarPoemaEditorService(resolvedId, effectiveUserId, effectiveEmail);
        if (cancelled || !data) return;

        if (Date.now() - lastSavedAtRef.current < 1500) return;

        const ownsLoadedPoem = resolverPropiedadPoema(data.poem, data.isNewDraft, {
          userId: effectiveUserId,
          autorIds: ownerAutorIds,
        });
        const directMode = isAdmin && !ownsLoadedPoem;

        const list = directMode ? [] : data.commits || data.versions || [];
        const first = list[0] || null;
        const initialText = directMode
          ? data.poem?.contenido ?? data.poem?.texto ?? getVersionText(first)
          : getVersionText(first);

        const split = splitTemasClave(data.poem?.temas_clave ?? data.poem?.temas ?? []);
        const loadedHito = normalizeHitoVital(
          data.poem?.hito_vital ?? data.poem?.hitoVital ?? split.hitoVital
        );
        const loadedTags = normalizeTags(split.tags).filter((t) => t !== loadedHito);
        const composedTemas = composeTemasClave(loadedHito, loadedTags, MAX_TAGS);

        setWorkspace({
          ...data,
          commits: list,
          poem: {
            ...data.poem,
            hito_vital: loadedHito || null,
            temas_clave: composedTemas,
          },
        });
        setTitle(data.poem?.title || data.poem?.titulo || 'Poema sin título');
        setHitoVital(loadedHito);
        setTags(loadedTags);
        setTagInput('');
        setSelectedCommitId(first?.id ? String(first.id) : '');
        setCompareTargetCommit(null);
        setDraft({
          plainText: initialText,
          editorStateJSON: first?.editor_state ? JSON.stringify(first.editor_state) : null,
        });
        setVersionToLoad(
          first || {
            id: `poem-${resolvedId}`,
            plain_text: initialText,
            contenido: initialText,
          }
        );
      } catch (err) {
        console.error('Error al cargar el poema:', err);
        notify('No se pudo cargar el poema.');
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [resolvedId, initialWorkspace, effectiveUserId, effectiveEmail, isAdmin, autorKey, ownerAutorIds, notify]);

  const currentPoemId = workspace.poem?.id || resolvedId || null;
  const hasPoemInDb = Boolean(currentPoemId) && !workspace.isNewDraft;

  const hasChanges = useMemo(() => {
    const textChanged = draft.plainText !== baseText;
    const titleChanged = hasPoemInDb
      ? title.trim() !== baseTitle.trim()
      : title.trim() !== '' && title.trim() !== 'Poema sin título';
    const hitoChanged = normalizeHitoVital(hitoVital) !== baseHito;
    const tagsChanged = !areTagListsEqual(tags, baseTags);

    return hasPoemInDb
      ? textChanged || titleChanged || hitoChanged || tagsChanged
      : draft.plainText.trim().length > 0 ||
          titleChanged ||
          Boolean(normalizeHitoVital(hitoVital)) ||
          tags.length > 0;
  }, [draft.plainText, baseText, title, baseTitle, hasPoemInDb, hitoVital, baseHito, tags, baseTags]);

  const canPublish = useMemo(() => {
    if (!effectiveUserId || isSaving) return false;
    if (useAdminDirectEdit) return Boolean(currentPoemId);
    if (currentPoemId && selectedCommitId) return true;
    return (
      !currentPoemId &&
      (draft.plainText.trim().length > 0 ||
        (title.trim() !== '' && title.trim() !== 'Poema sin título'))
    );
  }, [effectiveUserId, isSaving, useAdminDirectEdit, currentPoemId, selectedCommitId, draft.plainText, title]);

  const handleTextAndStateChange = useCallback((nextState) => {
    setDraft(nextState);
  }, []);

  const handleSelectVersion = (e) => {
    if (useAdminDirectEdit) return;
    const nextId = e.target.value;
    setSelectedCommitId(nextId);

    const target = commits.find((c) => String(c.id) === String(nextId));
    if (target) {
      const nextText = getVersionText(target);
      setDraft({
        plainText: nextText,
        editorStateJSON: target.editor_state ? JSON.stringify(target.editor_state) : null,
      });
      setVersionToLoad(target);
    }
  };

  const getFinalMetadataForSubmit = useCallback(() => {
    const hitoToSend = normalizeHitoVital(hitoVital) || null;
    const mergedTags = tagInput.trim()
      ? normalizeTags([...tags, ...normalizeTags(tagInput)]).filter((t) => t !== hitoToSend)
      : normalizeTags(tags).filter((t) => t !== hitoToSend);

    if (tagInput.trim()) {
      setTags(mergedTags);
      setTagInput('');
    }

    const temasClaveToSend = composeTemasClave(hitoToSend, mergedTags, MAX_TAGS);
    return { hitoToSend, tagsToSend: mergedTags, temasClaveToSend };
  }, [hitoVital, tags, tagInput]);

  const handlePublish = async () => {
    if (!canPublish) return;

    const wasNewPoem = !currentPoemId || Boolean(workspace.isNewDraft);
    const { hitoToSend, tagsToSend, temasClaveToSend } = getFinalMetadataForSubmit();

    setIsSaving(true);
    try {
      const published = wasNewPoem
        ? await crearYPublicarPoemaService({
            userId: effectiveUserId,
            email: effectiveEmail,
            poemId: currentPoemId,
            versionId: selectedCommitId || null,
            titulo: title,
            contenido: draft.plainText,
            editorStateJSON: draft.editorStateJSON,
            hito_vital: hitoToSend,
            temas: temasClaveToSend,
            temas_clave: temasClaveToSend,
            modoDirecto: useAdminDirectEdit,
            sinVersiones: useAdminDirectEdit,
          })
        : useAdminDirectEdit
          ? await publicarPoemaDirectoService({
              userId: effectiveUserId,
              email: effectiveEmail,
              poemId: currentPoemId,
              titulo: title,
              contenido: draft.plainText,
              editorStateJSON: draft.editorStateJSON,
              hito_vital: hitoToSend,
              temas: temasClaveToSend,
              temas_clave: temasClaveToSend,
            })
          : await publicarVersionPoemaService({
              userId: effectiveUserId,
              email: effectiveEmail,
              poemId: currentPoemId,
              versionId: selectedCommitId,
              hito_vital: hitoToSend,
              temas: temasClaveToSend,
              temas_clave: temasClaveToSend,
            });

      lastSavedAtRef.current = Date.now();

      const nextEstado = published.estado ?? 'publicado';
      const nextPoemId =
        published.poemId ?? published.poemaId ?? published.id ?? currentPoemId;
      const nextTitle = published.titulo ?? title;

      const respSplit = splitTemasClave(
        published.temas_clave ?? published.temas ?? temasClaveToSend
      );
      const nextHito = normalizeHitoVital(
        published.hito_vital ?? published.hitoVital ?? respSplit.hitoVital ?? hitoToSend
      );
      const nextTags = normalizeTags(respSplit.tags ?? tagsToSend).filter((t) => t !== nextHito);
      const nextTemasClave = composeTemasClave(nextHito, nextTags, MAX_TAGS);

      const rawList = published.commits || published.versions || [];
      const nextCommits = useAdminDirectEdit ? [] : rawList.length ? rawList : commits;

      setWorkspace((prev) => ({
        ...prev,
        isNewDraft: false,
        commits: nextCommits,
        poem: {
          ...prev.poem,
          id: nextPoemId,
          title: nextTitle,
          titulo: nextTitle,
          contenido: useAdminDirectEdit ? draft.plainText : prev.poem?.contenido,
          estado: nextEstado,
          hito_vital: nextHito || null,
          temas_clave: nextTemasClave,
          version_publicada_id: useAdminDirectEdit
            ? prev.poem?.version_publicada_id
            : (published.versionPublicada?.id ?? nextCommits[0]?.id ?? selectedCommitId),
        },
      }));

      if (!useAdminDirectEdit && nextCommits[0]?.id) {
        setSelectedCommitId(String(nextCommits[0].id));
      }

      setTitle(nextTitle);
      setHitoVital(nextHito);
      setTags(nextTags);
      dispatch(upsertPoemaEnLista({ id: nextPoemId, titulo: nextTitle, estado: nextEstado }));

      if (wasNewPoem && nextPoemId) {
        syncEditorUrlToPoemId(nextPoemId);
      }

      notify(
        wasNewPoem
          ? 'Poema creado y publicado'
          : useAdminDirectEdit
            ? 'Poema guardado y publicado'
            : 'Versión publicada'
      );
    } catch (err) {
      console.error('Error al publicar la versión:', err);
      notify(err?.message || 'Error al publicar');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if ((!hasChanges && !tagInput.trim()) || !effectiveUserId || isSaving) {
      if (!effectiveUserId) notify('Inicia sesión para guardar tu poema.');
      return;
    }

    const wasNewPoem = !currentPoemId || Boolean(workspace.isNewDraft);
    const { hitoToSend, tagsToSend, temasClaveToSend } = getFinalMetadataForSubmit();

    setIsSaving(true);
    try {
      const saved = await guardarVersionPoemaService({
        userId: effectiveUserId,
        email: effectiveEmail,
        poemId: currentPoemId,
        titulo: title,
        contenido: draft.plainText,
        editorStateJSON: draft.editorStateJSON,
        hito_vital: hitoToSend,
        temas: temasClaveToSend,
        temas_clave: temasClaveToSend,
        ...(useAdminDirectEdit ? { modoDirecto: true, sinVersiones: true } : {}),
      });

      lastSavedAtRef.current = Date.now();

      const nextPoemId = saved.poemId ?? saved.poemaId ?? saved.id ?? currentPoemId;
      const nextTitle = saved.titulo ?? title;
      const nextEstado = saved.estado ?? workspace.poem?.estado ?? 'borrador';

      const respSplit = splitTemasClave(
        saved.temas_clave ?? saved.temas ?? temasClaveToSend
      );
      const nextHito = normalizeHitoVital(
        saved.hito_vital ?? saved.hitoVital ?? respSplit.hitoVital ?? hitoToSend
      );
      const nextTags = normalizeTags(respSplit.tags ?? tagsToSend).filter((t) => t !== nextHito);
      const nextTemasClave = composeTemasClave(nextHito, nextTags, MAX_TAGS);

      if (useAdminDirectEdit) {
        setWorkspace((prev) => ({
          ...prev,
          isNewDraft: false,
          poem: {
            ...prev.poem,
            id: nextPoemId,
            title: nextTitle,
            titulo: nextTitle,
            contenido: draft.plainText,
            estado: nextEstado,
            hito_vital: nextHito || null,
            temas_clave: nextTemasClave,
          },
          commits: [],
        }));
        setTitle(nextTitle);
        setHitoVital(nextHito);
        setTags(nextTags);
        setSelectedCommitId('');
        setDraft((prev) => ({
          plainText: draft.plainText,
          editorStateJSON: draft.editorStateJSON ?? prev.editorStateJSON,
        }));
        setCompareTargetCommit(null);

        dispatch(upsertPoemaEnLista({ id: nextPoemId, titulo: nextTitle, estado: nextEstado }));

        if (wasNewPoem && nextPoemId) {
          syncEditorUrlToPoemId(nextPoemId);
        }

        notify('Poema guardado (sin versiones)');
        return;
      }

      const rawList = saved.commits || saved.versions || [];
      const nextCommits = rawList.length
        ? rawList
        : [
            {
              id: saved.savedVersion?.id ?? Date.now(),
              message: 'Versión guardada',
              plain_text: draft.plainText,
              contenido: draft.plainText,
              fecha_version: saved.savedVersion?.fecha_version ?? new Date().toISOString(),
              editor_state: saved.savedVersion?.editor_state ?? null,
            },
          ];

      const syncedText = rawList.length ? getVersionText(nextCommits[0]) : draft.plainText;

      setWorkspace((prev) => ({
        ...prev,
        isNewDraft: false,
        poem: {
          ...prev.poem,
          id: nextPoemId,
          title: nextTitle,
          titulo: nextTitle,
          contenido: syncedText,
          estado: nextEstado,
          hito_vital: nextHito || null,
          temas_clave: nextTemasClave,
        },
        commits: nextCommits,
      }));

      setTitle(nextTitle);
      setHitoVital(nextHito);
      setTags(nextTags);
      setSelectedCommitId(String(nextCommits[0].id));
      setDraft((prev) => ({ ...prev, plainText: syncedText }));
      setCompareTargetCommit(null);

      dispatch(upsertPoemaEnLista({ id: nextPoemId, titulo: nextTitle, estado: nextEstado }));

      if (wasNewPoem && nextPoemId) {
        syncEditorUrlToPoemId(nextPoemId);
      }

      notify(wasNewPoem ? 'Borrador creado' : 'Versión guardada');
    } catch (err) {
      console.error('Error al guardar:', err);
      notify(err?.message || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const initialConfig = useMemo(
    () => ({
      namespace: 'PoemLexicalEditor',
      theme: poemTheme,
      editable: true,
      onError: (error) => console.error('Lexical Error:', error),
    }),
    []
  );

  const poemAuthorLabel =
    workspace.poem?.autor_nombre ||
    workspace.poem?.autor?.nombre ||
    workspace.poem?.nombre_autor ||
    null;

  const authorLabel = workspace.isNewDraft
    ? poeta?.nombre || sessionUser?.name || user?.name || null
    : poemAuthorLabel;

  return (
    <div className="w-full max-w-5xl mx-auto px-2 sm:px-6 flex flex-col gap-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-5 py-3 bg-primary-20 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Título del poema"
                placeholder="Título del poema"
                className="w-full min-w-0 bg-transparent font-semibold text-slate-900 text-base min-h-[38px] focus:outline-none focus:bg-white focus:px-2.5 focus:ring-1 focus:ring-amber-400 rounded"
              />
              {authorLabel && (
                <p className="text-[11px] text-slate-500 truncate px-0.5">
                  Poeta: <span className="font-medium text-slate-700">{authorLabel}</span>
                </p>
              )}
            </div>
            <span className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-700 shrink-0">
              {workspace.poem?.estado === 'publicado' ? 'Publicado' : 'Borrador'}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
            {!useAdminDirectEdit && (
              <>
                <select
                  aria-label="Seleccionar versión"
                  value={selectedCommitId}
                  disabled={commits.length === 0 || isSaving}
                  onChange={handleSelectVersion}
                  className="w-full sm:w-auto min-h-[42px] px-3 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-slate-100 disabled:text-slate-400"
                >
                  {commits.length === 0 ? (
                    <option value="">Sin versiones guardadas</option>
                  ) : (
                    commits.map((commit, idx) => (
                      <option key={commit.id} value={commit.id}>
                        {formatVersionLabel(commit, idx, commits.length)}
                      </option>
                    ))
                  )}
                </select>

                {selectedVersion && (
                  <button
                    type="button"
                    onClick={() =>
                      setCompareTargetCommit((prev) =>
                        prev?.id === selectedVersion.id ? null : selectedVersion
                      )
                    }
                    className="min-h-[42px] px-3 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1 transition-colors touch-manipulation"
                  >
                    <GitCompare size={14} /> Diff
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!effectiveUserId || isSaving || (!hasChanges && !tagInput.trim())}
                  className="flex-1 sm:flex-initial min-h-[42px] px-3 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 transition-colors touch-manipulation"
                >
                  {hasPoemInDb ? 'Guardar versión' : 'Crear borrador'}
                </button>

                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={!canPublish}
                  className="flex-1 sm:flex-initial min-h-[42px] px-3 rounded-lg text-xs font-medium border border-amber-600 text-amber-700 hover:bg-amber-50 disabled:opacity-40 transition-colors touch-manipulation"
                >
                  {currentPoemId ? 'Publicar versión' : 'Crear y publicar'}
                </button>
              </>
            )}

            {useAdminDirectEdit && (
              <>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!effectiveUserId || isSaving || (!hasChanges && !tagInput.trim())}
                  className="flex-1 sm:flex-initial min-h-[42px] px-3 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors touch-manipulation"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={!canPublish}
                  className="flex-1 sm:flex-initial min-h-[42px] px-3 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-40 transition-colors touch-manipulation"
                >
                  Guardar y publicar
                </button>
              </>
            )}
          </div>
        </div>

        {/* Metadatos: Hito vital y etiquetas */}
        <div className="px-3 sm:px-5 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0">
              <Compass size={14} className="text-amber-600" />
              Hito vital
            </label>
            <select
              value={hitoVital}
              onChange={handleHitoChange}
              disabled={isSaving}
              className="min-h-[34px] px-2.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="">Sin hito vital</option>
              {HITOS_VITALES.map((hito) => (
                <option key={hito} value={hito}>
                  {hito}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 flex-wrap flex-1">
              <Tag size={14} className="text-slate-500 shrink-0" />
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-900"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Quitar etiqueta ${tag}`}
                    className="hover:text-amber-700"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                disabled={isSaving || tags.length >= MAX_TAGS}
                placeholder={tags.length >= MAX_TAGS ? 'Máximo de etiquetas' : 'Añadir etiqueta...'}
                className="min-w-[130px] flex-1 bg-transparent text-xs text-slate-800 focus:outline-none py-1"
              />
            </div>
          </div>

          {statusNotice && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-700">
              <Check size={14} />
              <span>{statusNotice}</span>
            </div>
          )}
        </div>

        {/* Editor Lexical */}
        <LexicalComposer initialConfig={initialConfig}>
          <div className="relative min-h-[320px] px-4 sm:px-6 py-4">
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  aria-label="Contenido del poema"
                  className="min-h-[280px] outline-none font-serif text-base leading-relaxed text-slate-800"
                />
              }
              placeholder={
                <div className="pointer-events-none select-none absolute top-4 left-4 sm:left-6 font-serif text-base text-slate-400 italic">
                  Escribe aquí tus versos...
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <EnsureEditablePlugin />
            <EnterAsLineBreakPlugin />
            <WordClickPlugin onWordClick={handleWordClick} />
            <PoemBridgePlugin
              onTextAndStateChange={handleTextAndStateChange}
              versionToLoad={versionToLoad}
              onVersionLoaded={() => {}}
            />
          </div>
        </LexicalComposer>

        {/* Diff de versos */}
        {!useAdminDirectEdit && compareTargetCommit && (
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Comparando con: {formatVersionLabel(compareTargetCommit, 0, commits.length)}
              </span>
              <button
                type="button"
                onClick={() => setCompareTargetCommit(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Cerrar
              </button>
            </div>
            <div className="space-y-1 text-xs font-mono max-h-48 overflow-y-auto">
              {verseDiffParts.map((part, idx) => (
                <div
                  key={idx}
                  className={
                    part.type === 'added'
                      ? 'bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded'
                      : part.type === 'removed'
                        ? 'bg-rose-50 text-rose-800 px-2 py-0.5 rounded line-through'
                        : 'text-slate-600 px-2 py-0.5'
                  }
                >
                  {part.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Métricas */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-4">
            <span>Versos: <strong>{metrics?.verses ?? 0}</strong></span>
            <span>Palabras: <strong>{metrics?.words ?? 0}</strong></span>
            <span>Caracteres: <strong>{metrics?.characters ?? draft.plainText.length}</strong></span>
          </div>
          <span className="text-[11px] text-slate-400">
            Doble clic (o pulsación larga) en una palabra para consultar su definición
          </span>
        </div>
      </div>

      <WordInfoModal
        isOpen={wordModal.isOpen}
        palabra={wordModal.palabra}
        rae={wordModal.rae}
        source={wordModal.source}
        loading={wordModal.loading}
        error={wordModal.error}
        onClose={() => setWordModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}