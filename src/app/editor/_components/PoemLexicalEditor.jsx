'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical';
import { Check } from 'lucide-react';

import {
  cargarPoemaEditorService,
  guardarVersionPoemaService,
} from '../_lib/poemEditorService';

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

function parsePoemId(rawId) {
  if (!rawId) return null;
  const str = String(rawId).trim();
  if (!str) return null;
  const lastSegment = str.split('-').pop();
  const num = Number(lastSegment);
  return Number.isFinite(num) && num > 0 ? num : str;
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
        onTextAndStateChange({ plainText, editorStateJSON });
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
          const lines = String(versionToLoad.plain_text ?? '').split('\n');
          lines.forEach((line) => {
            const p = $createParagraphNode();
            if (line.length > 0) {
              p.append($createTextNode(line));
            }
            root.append(p);
          });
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

export default function PoemLexicalEditor({ user, poemaId, poemId, initialWorkspace }) {
  const resolvedId = useMemo(
    () => parsePoemId(poemaId ?? poemId ?? initialWorkspace?.poem?.id),
    [poemaId, poemId, initialWorkspace?.poem?.id]
  );

  const [workspace, setWorkspace] = useState(
    initialWorkspace || {
      isNewDraft: !resolvedId,
      poem: { id: resolvedId || null, title: 'Poema sin título' },
      commits: [],
    }
  );

  const commits = workspace.commits || [];
  const [selectedCommitId, setSelectedCommitId] = useState(commits[0]?.id ?? '');

  const selectedVersion = useMemo(() => {
    if (!commits.length) return null;
    return commits.find((c) => String(c.id) === String(selectedCommitId)) || commits[0];
  }, [commits, selectedCommitId]);

  const baseText = selectedVersion?.plain_text || '';
  const baseTitle = workspace.poem?.title || 'Poema sin título';

  const [title, setTitle] = useState(baseTitle);
  const [draft, setDraft] = useState({
    plainText: baseText,
    editorStateJSON: selectedVersion?.editor_state
      ? JSON.stringify(selectedVersion.editor_state)
      : null,
  });

  const [versionToLoad, setVersionToLoad] = useState(selectedVersion);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      if (initialWorkspace || !resolvedId) return;
      try {
        const data = await cargarPoemaEditorService(resolvedId, user?.id ?? null);
        if (cancelled || !data) return;

        const first = data.commits?.[0] || null;
        setWorkspace(data);
        setTitle(data.poem?.title || 'Poema sin título');
        setSelectedCommitId(first?.id ?? '');
        setDraft({
          plainText: first?.plain_text || '',
          editorStateJSON: first?.editor_state ? JSON.stringify(first.editor_state) : null,
        });
        setVersionToLoad(first);
      } catch (err) {
        console.error('Error al cargar el poema:', err);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialWorkspace, resolvedId, user?.id]);

  const currentPoemId = workspace.poem?.id || resolvedId || null;
  const hasPoemInDb = Boolean(currentPoemId) && !workspace.isNewDraft;

  const hasChanges = useMemo(() => {
    const textChanged = draft.plainText !== baseText;
    const titleChanged = hasPoemInDb
      ? title.trim() !== baseTitle.trim()
      : title.trim() !== '' && title.trim() !== 'Poema sin título';

    if (!hasPoemInDb) {
      return draft.plainText.trim().length > 0 || titleChanged;
    }

    return textChanged || titleChanged;
  }, [draft.plainText, baseText, title, baseTitle, hasPoemInDb]);

  const handleTextAndStateChange = useCallback((nextState) => {
    setDraft(nextState);
  }, []);

  const handleSelectVersion = (e) => {
    const nextId = e.target.value;
    setSelectedCommitId(nextId);

    const target = commits.find((c) => String(c.id) === String(nextId));
    if (target) {
      const nextText = target.plain_text || '';
      setDraft({
        plainText: nextText,
        editorStateJSON: target.editor_state ? JSON.stringify(target.editor_state) : null,
      });
      setVersionToLoad(target);
    }
  };

  const handleSave = async () => {
    if (!hasChanges || isSaving) return;

    setIsSaving(true);
    try {
      const saved = await guardarVersionPoemaService({
        userId: user?.id ?? 1, // temporal hasta activar sesión de usuario
        poemId: currentPoemId,
        titulo: title,
        contenido: draft.plainText,
        editorStateJSON: draft.editorStateJSON,
      });

      const nextCommits = saved.commits?.length
        ? saved.commits
        : [
            {
              id: saved.savedVersion?.id ?? Date.now(),
              message: 'Versión guardada',
              plain_text: draft.plainText,
              editor_state: null,
            },
          ];

      setWorkspace({
        isNewDraft: false,
        poem: {
          id: saved.poemId ?? currentPoemId,
          title: saved.titulo ?? title,
        },
        commits: nextCommits,
      });

      setTitle(saved.titulo ?? title);
      setSelectedCommitId(String(nextCommits[0].id));
      setDraft((prev) => ({
        ...prev,
        plainText: nextCommits[0].plain_text,
      }));

      if (typeof window !== 'undefined' && saved.poemId && !currentPoemId) {
        window.history.replaceState(null, '', `/editor/${saved.poemId}`);
      }
    } catch (err) {
      console.error('Error al guardar:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const initialConfig = {
    namespace: 'PoemLexicalEditor',
    theme: poemTheme,
    onError: (error) => console.error('Lexical Error:', error),
  };

  return (
    <div className="max-w-4xl mx-auto px-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 bg-primary-20 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Título del poema"
            className="flex-1 min-w-[200px] bg-transparent font-semibold text-slate-900 text-base focus:outline-none focus:bg-white focus:px-2 focus:py-1 focus:ring-1 focus:ring-amber-400 rounded"
          />

          <div className="flex items-center gap-2">
            <select
              aria-label="Seleccionar versión"
              value={selectedCommitId}
              disabled={commits.length === 0 || isSaving}
              onChange={handleSelectVersion}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:bg-slate-100 disabled:text-slate-400"
            >
              {commits.length === 0 ? (
                <option value="">Sin versiones guardadas</option>
              ) : (
                commits.map((commit, idx) => (
                  <option key={commit.id} value={commit.id}>
                    {commit.message || `Versión ${commits.length - idx}`}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white flex items-center gap-1.5 transition-colors"
            >
              <Check size={14} />
              {isSaving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>

        <LexicalComposer initialConfig={initialConfig}>
          <div className="relative min-h-[360px] p-6">
            <RichTextPlugin
              contentEditable={
                <ContentEditable className="min-h-[320px] outline-none text-base leading-8 text-slate-800" />
              }
              placeholder={
                <div className="absolute top-6 left-6 text-slate-400 pointer-events-none italic">
                  Escribe aquí el poema...
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <PoemBridgePlugin
              onTextAndStateChange={handleTextAndStateChange}
              versionToLoad={versionToLoad}
              onVersionLoaded={() => setVersionToLoad(null)}
            />
          </div>
        </LexicalComposer>
      </div>
    </div>
  );
}
