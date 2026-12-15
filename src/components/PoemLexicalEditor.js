'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical';
import {
  Feather,
  GitBranch,
  GitCommit,
  History,
  Plus,
  RotateCcw,
  GitCompare,
  Check,
  X,
} from 'lucide-react';

import ToolbarPlugin from './ToolbarPlugin';
import { getPoemMetrics, computeVerseDiff } from '@/utils/poemMetrics';
import {
  createPoemAction,
  updatePoemTitleAction,
  commitPoemVersionAction,
  createPoemVariantAction,
  loadPoemWorkspaceAction,
} from '@/app/actions/poemGitActions';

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

function PoemBridgePlugin({ onTextAndStateChange, stateToLoad, onStateLoaded }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const plainText = $getRoot().getTextContent();
        const editorStateJSON = JSON.stringify(editorState.toJSON());
        onTextAndStateChange({ plainText, editorStateJSON });
      });
    });
  }, [editor, onTextAndStateChange]);

  useEffect(() => {
    if (!stateToLoad) return;

    if (stateToLoad.editor_state) {
      const jsonStr =
        typeof stateToLoad.editor_state === 'string'
          ? stateToLoad.editor_state
          : JSON.stringify(stateToLoad.editor_state);
      const parsed = editor.parseEditorState(jsonStr);
      editor.setEditorState(parsed);
    } else {
      editor.update(() => {
        const root = $getRoot();
        root.clear();
        const lines = String(stateToLoad.plain_text || '').split('\n');
        lines.forEach((line) => {
          const p = $createParagraphNode();
          if (line.length > 0) {
            p.append($createTextNode(line));
          }
          root.append(p);
        });
      });
    }

    onStateLoaded?.();
  }, [editor, stateToLoad, onStateLoaded]);

  return null;
}

export default function PoemLexicalEditor({ user, poemId, initialWorkspace }) {
  const [workspace, setWorkspace] = useState(
    initialWorkspace || {
      isNewDraft: !poemId,
      poem: { id: poemId || null, title: 'Poema sin título', current_branch: 'main' },
      activeBranch: 'main',
      branches: [{ name: 'main' }],
      commits: [],
    }
  );

  const headCommit = workspace.commits?.[0] || null;

  const [title, setTitle] = useState(workspace.poem?.title || 'Poema sin título');
  const [draft, setDraft] = useState({
    plainText: headCommit?.plain_text || '',
    editorStateJSON: headCommit?.editor_state ? JSON.stringify(headCommit.editor_state) : null,
  });

  const [stateToLoad, setStateToLoad] = useState(headCommit);
  const [commitMessage, setCommitMessage] = useState('');
  const [newVariantName, setNewVariantName] = useState('');
  const [showNewVariant, setShowNewVariant] = useState(false);
  const [compareTargetCommit, setCompareTargetCommit] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const metrics = useMemo(() => getPoemMetrics(draft.plainText), [draft.plainText]);

  const hasPoemInDb = Boolean(workspace.poem?.id) && !workspace.isNewDraft;
  const titleChanged = hasPoemInDb && title.trim() !== (workspace.poem?.title || '').trim();
  const isDirty = hasPoemInDb
    ? draft.plainText !== (headCommit?.plain_text || '') || titleChanged
    : draft.plainText.trim().length > 0 || title.trim() !== 'Poema sin título';

  const verseDiffParts = useMemo(() => {
    if (!compareTargetCommit) return [];
    return computeVerseDiff(compareTargetCommit.plain_text || '', draft.plainText);
  }, [compareTargetCommit, draft.plainText]);

  const handleTextAndStateChange = useCallback((nextState) => {
    setDraft(nextState);
  }, []);

  const notify = (msg) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(''), 3000);
  };

  const handleSaveCommit = async (e) => {
    e.preventDefault();
    if (!isDirty || isSaving) return;

    setIsSaving(true);
    try {
      if (!hasPoemInDb) {
        const created = await createPoemAction({
          userId: user.id,
          title,
          initialText: draft.plainText,
          editorStateJSON: draft.editorStateJSON,
          message: commitMessage.trim() || 'Versión inicial',
        });

        const refreshed = await loadPoemWorkspaceAction({
          userId: user.id,
          poemId: created.poem.id,
          branchName: 'main',
        });

        setWorkspace(refreshed);
        setTitle(refreshed.poem.title);
        setCommitMessage('');
        setCompareTargetCommit(null);

        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', `/editor/${created.poem.id}`);
        }

        notify('Poema creado y versión guardada en PostgreSQL');
        return;
      }

      if (titleChanged) {
        await updatePoemTitleAction({
          userId: user.id,
          poemId: workspace.poem.id,
          title,
        });
      }

      if (draft.plainText !== (headCommit?.plain_text || '')) {
        await commitPoemVersionAction({
          userId: user.id,
          poemId: workspace.poem.id,
          branchName: workspace.activeBranch,
          message: commitMessage.trim() || `Versión de ${metrics.verses} versos`,
          plainText: draft.plainText,
          editorStateJSON: draft.editorStateJSON,
        });
      }

      const refreshed = await loadPoemWorkspaceAction({
        userId: user.id,
        poemId: workspace.poem.id,
        branchName: workspace.activeBranch,
      });

      setWorkspace(refreshed);
      setTitle(refreshed.poem.title);
      setCommitMessage('');
      setCompareTargetCommit(null);
      notify('Versión guardada en PostgreSQL');
    } catch (err) {
      console.error(err);
      notify(err?.message || 'Error al guardar');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateVariant = async (e) => {
    e.preventDefault();
    if (!newVariantName.trim() || isSaving) return;

    if (!hasPoemInDb) {
      notify('Guarda primero la versión inicial en main antes de crear una variante');
      return;
    }

    setIsSaving(true);
    try {
      const createdBranch = await createPoemVariantAction({
        userId: user.id,
        poemId: workspace.poem.id,
        fromBranch: workspace.activeBranch,
        newVariantName,
      });

      const refreshed = await loadPoemWorkspaceAction({
        userId: user.id,
        poemId: workspace.poem.id,
        branchName: createdBranch,
      });

      setWorkspace(refreshed);
      setNewVariantName('');
      setShowNewVariant(false);
      setCompareTargetCommit(null);
      notify(`Variante "${createdBranch}" creada`);
    } catch (err) {
      console.error(err);
      notify(err?.message || 'No se pudo crear la variante');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSwitchVariant = async (branchName) => {
    if (!hasPoemInDb || isSaving) return;

    setIsSaving(true);
    try {
      const refreshed = await loadPoemWorkspaceAction({
        userId: user.id,
        poemId: workspace.poem.id,
        branchName,
      });
      setWorkspace(refreshed);
      setStateToLoad(refreshed.commits?.[0] || null);
      setCompareTargetCommit(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreCommit = (commit) => {
    setStateToLoad(commit);
    setDraft({
      plainText: commit.plain_text || '',
      editorStateJSON: commit.editor_state ? JSON.stringify(commit.editor_state) : null,
    });
    notify(`Cargada versión: "${commit.message}"`);
  };

  const initialConfig = {
    namespace: 'PoemLexicalEditor',
    theme: poemTheme,
    onError: (error) => console.error('Lexical Error:', error),
  };

  return (
    <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 flex flex-col gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
              <Feather className="text-amber-600 shrink-0" size={18} />
              <div className="flex-1">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-label="Título del poema"
                  className="w-full bg-transparent font-semibold text-slate-900 text-base focus:outline-none focus:bg-white focus:px-2 focus:py-0.5 focus:ring-1 focus:ring-amber-400 rounded"
                />
                <p className="text-xs text-slate-500">
                  Poeta: <span className="font-medium text-slate-700">{user?.name || user?.id}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
                <GitBranch size={14} className="text-amber-600" />
                <select
                  value={workspace.activeBranch}
                  disabled={!hasPoemInDb || isSaving}
                  onChange={(e) => handleSwitchVariant(e.target.value)}
                  className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer disabled:cursor-not-allowed"
                >
                  {workspace.branches.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowNewVariant((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 rounded-lg transition-colors"
              >
                <Plus size={14} /> Nueva variante
              </button>
            </div>
          </div>

          {showNewVariant && (
            <form
              onSubmit={handleCreateVariant}
              className="px-5 py-3 bg-amber-50/70 border-b border-amber-200 flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="Nombre de variante (ej: final-sereno)"
                value={newVariantName}
                onChange={(e) => setNewVariantName(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSaving}
                className="px-3 py-1.5 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700"
              >
                Crear
              </button>
              <button
                type="button"
                onClick={() => setShowNewVariant(false)}
                className="p-1.5 text-slate-500 hover:text-slate-800"
              >
                <X size={15} />
              </button>
            </form>
          )}

          <LexicalComposer initialConfig={initialConfig}>
            <ToolbarPlugin />

            <div className="px-5 py-2 bg-slate-50/60 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex items-center gap-4 font-medium">
                <span>
                  Versos: <strong className="text-slate-900">{metrics.verses}</strong>
                </span>
                <span>
                  Estrofas: <strong className="text-slate-900">{metrics.stanzas}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {statusNotice && (
                  <span className="text-emerald-700 font-medium">{statusNotice}</span>
                )}
                <span className={isDirty ? 'text-amber-700 font-medium' : 'text-emerald-700'}>
                  {!hasPoemInDb
                    ? 'Borrador nuevo sin guardar'
                    : isDirty
                    ? 'Borrador con cambios'
                    : 'Sincronizado'}
                </span>
              </div>
            </div>

            <div className="relative min-h-[360px] p-6">
              <RichTextPlugin
                contentEditable={
                  <ContentEditable className="min-h-[320px] outline-none text-base leading-8 text-slate-800" />
                }
                placeholder={
                  <div className="absolute top-6 left-6 text-slate-400 pointer-events-none italic">
                    Escribe aquí el primer verso...
                  </div>
                }
                ErrorBoundary={LexicalErrorBoundary}
              />
              <HistoryPlugin />
              <PoemBridgePlugin
                onTextAndStateChange={handleTextAndStateChange}
                stateToLoad={stateToLoad}
                onStateLoaded={() => setStateToLoad(null)}
              />
            </div>
          </LexicalComposer>
        </div>

        {compareTargetCommit && (
          <div className="bg-slate-900 text-slate-100 rounded-xl p-5 border border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                <GitCompare size={15} />
                <span>
                  Comparando borrador actual frente a: &ldquo;{compareTargetCommit.message}&rdquo;
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCompareTargetCommit(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="bg-slate-950 rounded-lg p-4 font-mono text-xs leading-6 whitespace-pre-wrap overflow-x-auto">
              {verseDiffParts.map((part, i) => {
                const prefix = part.added ? '+ ' : part.removed ? '- ' : '  ';
                const styleClass = part.added
                  ? 'bg-emerald-500/20 text-emerald-300 block px-2 rounded'
                  : part.removed
                  ? 'bg-rose-500/20 text-rose-300 line-through block px-2 rounded'
                  : 'text-slate-300 block px-2';

                return (
                  <span key={i} className={styleClass}>
                    {part.value
                      .split('\n')
                      .filter((line, idx, arr) => !(idx === arr.length - 1 && line === ''))
                      .map((line, lIdx) => (
                        <div key={lIdx}>{`${prefix}${line}`}</div>
                      ))}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5">
        <form
          onSubmit={handleSaveCommit}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm"
        >
          <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <GitCommit size={16} className="text-amber-600" />
            Guardar versión del poema
          </h2>
          <input
            type="text"
            placeholder="Ej: Pulido el ritmo de la segunda estrofa"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg mb-3 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={!isDirty || isSaving}
            className="w-full py-2 px-4 rounded-lg text-xs font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white flex items-center justify-center gap-1.5 transition-colors"
          >
            <Check size={14} />
            {isSaving ? 'Guardando...' : `Guardar en ${workspace.activeBranch}`}
          </button>
        </form>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex-1">
          <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <History size={16} className="text-amber-600" />
            Versiones en <span className="font-mono text-amber-700">{workspace.activeBranch}</span>
          </h2>

          {workspace.commits.length === 0 ? (
            <p className="text-xs text-slate-400">
              {hasPoemInDb
                ? 'Aún no hay versiones guardadas.'
                : 'Guarda tu primera versión para iniciar el historial.'}
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {workspace.commits.map((commit, idx) => (
                <div
                  key={commit.id}
                  className={`p-3 rounded-lg border text-xs ${
                    idx === 0
                      ? 'border-amber-200 bg-amber-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                    <span className="font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded">
                      {String(commit.id).slice(0, 7)}
                    </span>
                    <span>{commit.verse_count ?? getPoemMetrics(commit.plain_text).verses} versos</span>
                  </div>
                  <p className="font-medium text-slate-800 mb-2">{commit.message}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCompareTargetCommit(commit)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900"
                    >
                      <GitCompare size={12} /> Diff versos
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestoreCommit(commit)}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <RotateCcw size={12} /> Restaurar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}