'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  INSERT_LINE_BREAK_COMMAND,
  KEY_ENTER_COMMAND,
} from 'lexical';
import { $getNearestNodeFromDOMNode } from '@lexical/selection';

function getApiBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_ORFEOAPI_URL;
  if (!raw) return '';
  return String(raw).trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
}

async function fetchJsonSafe(url, options) {
  try {
    const res = await fetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, ok: res.ok, data, networkError: null };
  } catch (err) {
    return {
      status: 0,
      ok: false,
      data: null,
      networkError: err instanceof Error ? err.message : 'Error de red',
    };
  }
}

function parsePoemId(rawId) {
  if (!rawId) return null;
  const str = String(rawId).trim();
  if (!str) return null;
  const lastSegment = str.split('-').pop();
  const num = Number(lastSegment);
  return Number.isFinite(num) && num > 0 ? num : str;
}

function getVersionText(version) {
  if (!version) return '';
  return version.plain_text ?? version.contenido ?? '';
}

function WordClickPlugin({ onWordClick, getCaretPosition }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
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
        const caret = getCaretPosition?.(clientX, clientY);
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
  }, [editor, onWordClick, getCaretPosition]);

  return null;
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

function PoemBridgePlugin({ onTextAndStateChange, versionToLoad, onVersionLoaded }) {
  const [editor] = useLexicalComposerContext();
  const isApplyingExternalRef = useRef(false);

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      if (isApplyingExternalRef.current) return;

      editorState.read(() => {
        const plainText = $getRoot().getTextContent();
        const editorStateJSON = JSON.stringify(editorState.toJSON());
        onTextAndStateChange?.({ plainText, editorStateJSON });
      });
    });
  }, [editor, onTextAndStateChange]);

  useEffect(() => {
    if (!versionToLoad) return;

    isApplyingExternalRef.current = true;

    try {
      if (versionToLoad.editor_state) {
        const jsonStr =
          typeof versionToLoad.editor_state === 'string'
            ? versionToLoad.editor_state
            : JSON.stringify(versionToLoad.editor_state);
        const parsed = editor.parseEditorState(jsonStr);
        editor.setEditorState(parsed);
      } else {
        editor.update(() => {
          const root = $getRoot();
          root.clear();

          const lines = String(getVersionText(versionToLoad)).split(/\r?\n/);
          const paragraph = $createParagraphNode();

          lines.forEach((line, index) => {
            if (index > 0) paragraph.append($createLineBreakNode());
            if (line.length > 0) paragraph.append($createTextNode(line));
          });

          root.append(paragraph);
        });
      }
    } finally {
      requestAnimationFrame(() => {
        isApplyingExternalRef.current = false;
        onVersionLoaded?.();
      });
    }
  }, [editor, versionToLoad, onVersionLoaded]);

  return null;
}

export default function PoemLexicalEditor(props) {
  const { user, initialWorkspace } = props;
  const rawPoemId = props.poemaId ?? props.poemId;

  const { sessionUser, poeta } = useSelector((state) => state.user || {});

  const resolvedId = useMemo(
    () => parsePoemId(rawPoemId ?? initialWorkspace?.poem?.id),
    [rawPoemId, initialWorkspace?.poem?.id]
  );

  const workspace = useMemo(
    () =>
      initialWorkspace || {
        isNewDraft: !resolvedId,
        poem: { id: resolvedId || null, title: 'Poema sin título', estado: 'borrador' },
        commits: [],
      },
    [initialWorkspace, resolvedId]
  );

  const poemAuthorLabel =
    workspace.poem?.autor_nombre ||
    workspace.poem?.autor?.nombre ||
    workspace.poem?.nombre_autor ||
    null;

  const authorLabel = workspace.isNewDraft
    ? poeta?.nombre || sessionUser?.name || user?.name || null
    : poemAuthorLabel;

  const commits = useMemo(
    () => workspace.commits || workspace.versions || [],
    [workspace.commits, workspace.versions]
  );

  const selectedVersion = commits[0] || null;
  const baseTitle =
    workspace.poem?.title || workspace.poem?.titulo || 'Poema sin título';

  const [title, setTitle] = useState(baseTitle);
  const [, setDraft] = useState(() => ({
    plainText:
      workspace.poem?.contenido ??
      workspace.poem?.texto ??
      getVersionText(selectedVersion),
    editorStateJSON: selectedVersion?.editor_state
      ? JSON.stringify(selectedVersion.editor_state)
      : null,
  }));

  const [versionToLoad, setVersionToLoad] = useState(selectedVersion);
  const [wordModal, setWordModal] = useState({
    isOpen: false,
    palabra: '',
    rae: null,
    source: null,
    loading: false,
    error: null,
  });

  const requestSeqRef = useRef(0);

  const handleWordClick = useCallback(async (rawWord) => {
    const palabra = String(rawWord || '')
      .trim()
      .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
      .toLowerCase();
    if (!palabra) return;

    const baseUrl = getApiBaseUrl();
    if (!baseUrl) {
      setWordModal({
        isOpen: true,
        palabra,
        rae: null,
        source: null,
        loading: false,
        error: 'Falta configurar NEXT_PUBLIC_ORFEOAPI_URL.',
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setWordModal({
      isOpen: true,
      palabra,
      rae: null,
      source: null,
      loading: true,
      error: null,
    });

    const encoded = encodeURIComponent(palabra);

    const baseRes = await fetchJsonSafe(`${baseUrl}/palabra/${encoded}`, {
      cache: 'no-store',
    });

    if (seq !== requestSeqRef.current) return;

    if (!baseRes.ok) {
      setWordModal({
        isOpen: true,
        palabra,
        rae: null,
        source: null,
        loading: false,
        error: baseRes.networkError || baseRes.data?.error || `Error ${baseRes.status}`,
      });
      return;
    }

    const [acepciones, sinonimos, antonimos, origen, personaVerbal] = await Promise.all([
      fetchJsonSafe(`${baseUrl}/palabra/${encoded}/acepciones`, { cache: 'no-store' }),
      fetchJsonSafe(`${baseUrl}/palabra/${encoded}/sinonimos`, { cache: 'no-store' }),
      fetchJsonSafe(`${baseUrl}/palabra/${encoded}/antonimos`, { cache: 'no-store' }),
      fetchJsonSafe(`${baseUrl}/palabra/${encoded}/origen`, { cache: 'no-store' }),
      fetchJsonSafe(`${baseUrl}/palabra/${encoded}/persona-verbal`, { cache: 'no-store' }),
    ]);

    if (seq !== requestSeqRef.current) return;

    setWordModal({
      isOpen: true,
      palabra,
      source: baseRes.data?.source ?? null,
      loading: false,
      error: null,
      rae: {
        base: baseRes.data,
        acepciones: acepciones.ok ? acepciones.data?.acepciones ?? acepciones.data : null,
        sinonimos: sinonimos.ok ? sinonimos.data?.sinonimos ?? sinonimos.data : null,
        antonimos: antonimos.ok ? antonimos.data?.antonimos ?? antonimos.data : null,
        origen: origen.ok ? origen.data?.origen ?? origen.data : null,
        personaVerbal: personaVerbal.ok ? personaVerbal.data : null,
      },
    });
  }, []);

  const initialConfig = useMemo(
    () => ({
      namespace: 'OrfeoPoemEditor',
      onError(error) {
        console.error('[Lexical]', error);
      },
    }),
    []
  );

  const getCaretPosition = useCallback((clientX, clientY) => {
    if (typeof document === 'undefined') return null;
    if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(clientX, clientY);
      return pos ? { node: pos.offsetNode, offset: pos.offset } : null;
    }
    if (document.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(clientX, clientY);
      return range ? { node: range.startContainer, offset: range.startOffset } : null;
    }
    return null;
  }, []);

  return (
    <div className="poem-editor-shell">
      <div className="poem-editor-toolbar">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Título del poema"
        />
        {authorLabel && <span>{authorLabel}</span>}
        <span>{workspace.poem?.estado === 'publicado' ? 'Publicado' : 'Borrador'}</span>
      </div>

      <LexicalComposer initialConfig={initialConfig}>
        <RichTextPlugin
          contentEditable={<ContentEditable className="poem-editor-input" />}
          placeholder={<div className="poem-editor-placeholder">Escribe tu poema…</div>}
          ErrorBoundary={LexicalErrorBoundary}
        />
        <EnterAsLineBreakPlugin />
        <PoemBridgePlugin
          onTextAndStateChange={setDraft}
          versionToLoad={versionToLoad}
          onVersionLoaded={() => setVersionToLoad(null)}
        />
        <WordClickPlugin
          onWordClick={handleWordClick}
          getCaretPosition={getCaretPosition}
        />
      </LexicalComposer>

      {wordModal.isOpen && (
        <div role="dialog" aria-modal="true">
          <button
            type="button"
            onClick={() => setWordModal((prev) => ({ ...prev, isOpen: false }))}
          >
            Cerrar
          </button>
          <h3>{wordModal.palabra}</h3>
          {wordModal.loading && <p>Consultando…</p>}
          {wordModal.error && <p>{wordModal.error}</p>}
          {!wordModal.loading && !wordModal.error && wordModal.rae && (
            <pre>{JSON.stringify(wordModal.rae, null, 2)}</pre>
          )}
        </div>
      )}
    </div>
  );
}