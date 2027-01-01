import { createSlice } from '@reduxjs/toolkit';
import publishPoem from '@/lib/store/poem/actions/publishPoem';
import fetchPoemEditor from '@/lib/store/poem/actions/fetchPoemEditor';
import savePoemVersion from '@/lib/store/poem/actions/savePoemVersion';

const MAX_TAGS = 10;

export function normalizeTags(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return Array.from(
    new Set(
      list
        .map((t) => String(t || '').trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, MAX_TAGS);
}

function getVersionText(version) {
  if (!version) return '';
  return version.contenido ?? version.texto ?? version.plainText ?? '';
}

function buildInitialStateFromWorkspace(workspace = {}) {
  const commits = workspace.commits || workspace.versions || [];
  const selectedVersion = commits[0] || null;
  const poem = workspace.poem || {};
  const title = poem.title || poem.titulo || 'Poema sin título';
  const tags = normalizeTags(poem.temas_clave ?? poem.temas ?? []);
  const plainText =
    poem.contenido ?? poem.texto ?? getVersionText(selectedVersion) ?? '';
  const editorStateJSON = selectedVersion?.editor_state
    ? typeof selectedVersion.editor_state === 'string'
      ? selectedVersion.editor_state
      : JSON.stringify(selectedVersion.editor_state)
    : null;

  return {
    isNewDraft: Boolean(workspace.isNewDraft ?? !poem.id),
    poem: {
      ...poem,
      id: poem.id ?? null,
      title,
      titulo: title,
      estado: poem.estado || 'borrador',
      temas_clave: tags,
    },
    commits,
    selectedVersion,
    versionToLoad: selectedVersion,
    compareTargetCommit: null,
    draft: {
      plainText,
      editorStateJSON,
    },
    baseSnapshot: {
      title,
      tags,
      plainText,
    },
    status: 'idle', // 'idle' | 'loading' | 'saving' | 'publishing' | 'succeeded' | 'failed'
    error: null,
    statusNotice: '',
    lastSavedAt: null,
    wordModal: {
      isOpen: false,
      palabra: '',
      rae: null,
      source: null,
      loading: false,
      error: null,
    },
  };
}


const initialState = buildInitialStateFromWorkspace();

const poemSlice = createSlice({
  name: 'poem',
  initialState,
  reducers: {
    hydrateWorkspace(state, action) {
      const next = buildInitialStateFromWorkspace(action.payload || {});
      Object.assign(state, next, { status: 'succeeded', error: null });
    },
    setPoemTitle(state, action) {
      const title = action.payload ?? 'Poema sin título';
      state.poem.title = title;
      state.poem.titulo = title;
    },
    addPoemTags(state, action) {
      const candidates = normalizeTags(action.payload);
      if (!candidates.length) return;
      const merged = normalizeTags([...(state.poem.temas_clave || []), ...candidates]);
      state.poem.temas_clave = merged;
    },
    removePoemTag(state, action) {
      const target = action.payload;
      state.poem.temas_clave = (state.poem.temas_clave || []).filter((t) => t !== target);
    },
    setDraft(state, action) {
      const nextDraft = action.payload || {};
      state.draft.plainText = nextDraft.plainText ?? state.draft.plainText;
      if ('editorStateJSON' in nextDraft) {
        state.draft.editorStateJSON = nextDraft.editorStateJSON;
      }
    },
    selectVersionToLoad(state, action) {
      const version = action.payload || null;
      state.versionToLoad = version;
      state.selectedVersion = version;
      if (version) {
        state.draft.plainText = getVersionText(version);
        state.draft.editorStateJSON = version.editor_state
          ? typeof version.editor_state === 'string'
            ? version.editor_state
            : JSON.stringify(version.editor_state)
          : null;
      }
    },
    setCompareTargetCommit(state, action) {
      state.compareTargetCommit = action.payload || null;
    },
    setStatusNotice(state, action) {
      state.statusNotice = action.payload || '';
    },
    openWordModal(state, action) {
      state.wordModal = {
        isOpen: true,
        palabra: action.payload || '',
        rae: null,
        source: null,
        loading: true,
        error: null,
      };
    },
    setWordModalResult(state, action) {
      state.wordModal = {
        ...state.wordModal,
        ...action.payload,
        loading: false,
      };
    },
    closeWordModal(state) {
      state.wordModal.isOpen = false;
    },
    resetPoemEditor() {
      return buildInitialStateFromWorkspace();
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPoemEditor.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchPoemEditor.fulfilled, (state, action) => {
        const next = buildInitialStateFromWorkspace(action.payload);
        Object.assign(state, next, { status: 'succeeded', error: null });
      })
      .addCase(fetchPoemEditor.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload;
      })
      .addCase(savePoemVersion.pending, (state) => {
        state.status = 'saving';
        state.error = null;
      })
      .addCase(savePoemVersion.fulfilled, (state, action) => {
        const res = action.payload || {};
        state.status = 'succeeded';
        state.isNewDraft = false;
        state.lastSavedAt = Date.now();
        state.statusNotice = 'Cambios guardados';
        if (res.poemId) state.poem.id = res.poemId;
        if (res.titulo) {
          state.poem.title = res.titulo;
          state.poem.titulo = res.titulo;
        }
        if (Array.isArray(res.commits)) {
          state.commits = res.commits;
          state.selectedVersion = res.commits[0] || state.selectedVersion;
        }
        state.baseSnapshot = {
          title: state.poem.title,
          tags: [...(state.poem.temas_clave || [])],
          plainText: state.draft.plainText,
        };
      })
      .addCase(savePoemVersion.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload;
      })
      .addCase(publishPoem.pending, (state) => {
        state.status = 'publishing';
        state.error = null;
      })
      .addCase(publishPoem.fulfilled, (state, action) => {
        const res = action.payload || {};
        state.status = 'succeeded';
        state.isNewDraft = false;
        state.poem.estado = res.estado || 'publicado';
        state.statusNotice = 'Poema publicado';
        if (Array.isArray(res.commits)) {
          state.commits = res.commits;
          state.selectedVersion = res.commits[0] || state.selectedVersion;
        }
      })
      .addCase(publishPoem.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload;
      });
  },
});

export const {
  hydrateWorkspace,
  setPoemTitle,
  addPoemTags,
  removePoemTag,
  setDraft,
  selectVersionToLoad,
  setCompareTargetCommit,
  setStatusNotice,
  openWordModal,
  setWordModalResult,
  closeWordModal,
  resetPoemEditor,
} = poemSlice.actions;

export default poemSlice.reducer;