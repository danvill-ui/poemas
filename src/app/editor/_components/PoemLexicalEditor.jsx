'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getRoot,
  $createParagraphNode,
  $createTextNode,
  $createLineBreakNode,
  KEY_ENTER_COMMAND,
  INSERT_LINE_BREAK_COMMAND,
  COMMAND_PRIORITY_HIGH,
} from 'lexical';
import { Check } from 'lucide-react';

import {
  cargarPoemaEditorService,
  guardarVersionPoemaService,
  publicarVersionPoemaService,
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

          const lines = String(getVersionText(versionToLoad)).split(/\r?\n/);
          const paragraph = $createParagraphNode();

          lines.forEach((line, index) => {
            if (index > 0) {
              paragraph.append($createLineBreakNode());
            }
            if (line.length > 0) {
              paragraph.append($createTextNode(line));
            }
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

  const resolvedId = useMemo(
    () => parsePoemId(rawPoemId ?? initialWorkspace?.poem?.id),
    [rawPoemId, initialWorkspace?.poem?.id]
  );

  const [workspace, setWorkspace] = useState(
    initialWorkspace || {
      isNewDraft: !resolvedId,
      poem: { id: resolvedId || null, title: 'Poema sin título' },
      commits: [],
    }
  );

  const commits = workspace.commits || workspace.versions || [];
  const [selectedCommitId, setSelectedCommitId] = useState(commits[0]?.id ?? '');

  const selectedVersion = useMemo(() => {
    if (!commits.length) return null;
    return commits.find((c) => String(c.id) === String(selectedCommitId)) || commits[0];
  }, [commits, selectedCommitId]);

  const baseText = getVersionText(selectedVersion);
  const baseTitle = workspace.poem?.title || workspace.poem?.titulo || 'Poema sin título';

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
      try {
        const data = await cargarPoemaEditorService(resolvedId, user?.id ?? 1);
        if (cancelled || !data) return;
        const list = data.commits || data.versions || [];
        const first = list[0] || null;
        const firstText = getVersionText(first);

        setWorkspace({ ...data, commits: list });
        setTitle(data.poem?.title || data.poem?.titulo || 'Poema sin título');
        setSelectedCommitId(first?.id ? String(first.id) : '');
        setDraft({
          plainText: firstText,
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
      const nextText = getVersionText(target);
      setDraft({
        plainText: nextText,
        editorStateJSON: target.editor_state ? JSON.stringify(target.editor_state) : null,
      });
      setVersionToLoad(target);
    }
  };

  const handlePublish = async () => {
    if (!currentPoemId || isSaving) return;

    setIsSaving(true);
    try {
      const published = await publicarVersionPoemaService({
        userId: user?.id ?? 1,
        poemId: currentPoemId,
        versionId: selectedCommitId || null,
      });

      setWorkspace((prev) => ({
        ...prev,
        poem: {
          ...prev.poem,
          id: published.poemId ?? currentPoemId,
          estado: published.estado ?? 'publicado',
          version_publicada_id: published.versionPublicada?.id ?? selectedCommitId,
        },
      }));
    } catch (err) {
      console.error('Error al publicar la versión:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!hasChanges || isSaving) return;

    setIsSaving(true);
    try {
      const saved = await guardarVersionPoemaService({
        userId: user?.id ?? 1,
        poemId: currentPoemId,
        titulo: title,
        contenido: draft.plainText,
        editorStateJSON: draft.editorStateJSON,
      });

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
              editor_state: null,
            },
          ];

      const nextPoemId = saved.poemId ?? saved.poemaId ?? currentPoemId;
      const nextTitle = saved.titulo ?? title;

      setWorkspace({
        isNewDraft: false,
        poem: { id: nextPoemId, title: nextTitle },
        commits: nextCommits,
      });

      setTitle(nextTitle);
      setSelectedCommitId(String(nextCommits[0].id));
      setDraft((prev) => ({
        ...prev,
        plainText: getVersionText(nextCommits[0]),
      }));

      if (typeof window !== 'undefined' && nextPoemId && !currentPoemId) {
        window.history.replaceState(null, '', `/editor/${nextPoemId}`);
      }
    } catch (err) {
      console.error('Error al guardar:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const initialConfig = useMemo(
    () => ({
      namespace: 'PoemLexicalEditor',
      theme: poemTheme,
      onError: (error) => console.error('Lexical Error:', error),
    }),
    []
  );

  return (
    <div className="w-full max-w-4xl mx-auto px-2 sm:px-6">
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-3 sm:px-5 py-3 bg-primary-20 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Título del poema"
              className="flex-1 min-w-0 bg-transparent font-semibold text-slate-900 text-base min-h-[40px] focus:outline-none focus:bg-white focus:px-2.5 focus:ring-1 focus:ring-amber-400 rounded"
            />
            <span className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-700 shrink-0">
              {workspace.poem?.estado === 'publicado' ? 'Publicado' : 'Borrador'}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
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

            <button
              type="button"
              onClick={handlePublish}
              disabled={!currentPoemId || !selectedCommitId || isSaving}
              className="flex-1 sm:flex-initial min-h-[42px] px-3 rounded-lg text-xs font-medium border border-amber-600 text-amber-700 hover:bg-amber-50 disabled:opacity-40 transition-colors touch-manipulation"
            >
              Publicar versión
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              className="flex-1 sm:flex-initial min-h-[42px] px-4 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white flex items-center justify-center gap-1.5 transition-colors touch-manipulation"
            >
              <Check size={14} />
              {isSaving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>

        <LexicalComposer initialConfig={initialConfig}>
          <div className="relative min-h-[300px] sm:min-h-[360px] p-3 sm:p-6">
            <RichTextPlugin
              contentEditable={
                <ContentEditable
                  aria-label="Cuerpo del poema"
                  className="min-h-[260px] sm:min-h-[320px] outline-none text-base leading-8 text-slate-800 break-words [overflow-wrap:anywhere] touch-manipulation"
                />
              }
              placeholder={
                <div className="absolute top-3 left-3 sm:top-6 sm:left-6 text-slate-400 pointer-events-none italic">
                  Escribe aquí el poema...
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />
            <HistoryPlugin />
            <EnterAsLineBreakPlugin />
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