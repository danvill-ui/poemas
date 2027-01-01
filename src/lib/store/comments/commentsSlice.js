import { createSlice } from '@reduxjs/toolkit';;
import getPoemComments from './actions/getPoemComments';
import createPoemComment from './actions/createPoemComments';
import updatePoemComment from './actions/EditPoemComments';
import deletePoemComment from './actions/deletePoemComment';




const initialState = {
  byPoemId: {}, // { [poemaId]: Comentario[] }
  loadingByPoemId: {}, // { [poemaId]: boolean }
  submitting: false,
  savingEditId: null,
  error: '',
};

const commentsSlice = createSlice({
  name: 'comments',
  initialState,
  reducers: {
    clearCommentsError(state) {
      state.error = '';
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(getPoemComments.pending, (state, action) => {
        const key = String(action.meta.arg);
        state.loadingByPoemId[key] = true;
        state.error = '';
      })
      .addCase(getPoemComments.fulfilled, (state, action) => {
        const { poemaId, comentarios } = action.payload;
        state.loadingByPoemId[poemaId] = false;
        state.byPoemId[poemaId] = comentarios;
      })
      .addCase(getPoemComments.rejected, (state, action) => {
        const key = String(action.meta.arg);
        state.loadingByPoemId[key] = false;
        state.error = action.payload;
      })
      .addCase(createPoemComment.pending, (state) => {
        state.submitting = true;
        state.error = '';
      })
      .addCase(createPoemComment.fulfilled, (state, action) => {
        state.submitting = false;
        const { poemaId, comentario } = action.payload;
        if (!comentario) return;
        const prev = state.byPoemId[poemaId] || [];
        state.byPoemId[poemaId] = [...prev, comentario];
      })
      .addCase(createPoemComment.rejected, (state, action) => {
        state.submitting = false;
        state.error = action.payload;
      })
      .addCase(updatePoemComment.pending, (state, action) => {
        state.savingEditId = action.meta.arg.comentarioId;
        state.error = '';
      })
      .addCase(updatePoemComment.fulfilled, (state, action) => {
        state.savingEditId = null;
        const { poemaId, comentarioId, texto, actualizado_en } = action.payload;
        const prev = state.byPoemId[poemaId] || [];
        state.byPoemId[poemaId] = prev.map((c) =>
          c.id === comentarioId ? { ...c, comentario: texto, actualizado_en } : c
        );
      })
      .addCase(updatePoemComment.rejected, (state, action) => {
        state.savingEditId = null;
        state.error = action.payload;
      })
      .addCase(deletePoemComment.fulfilled, (state, action) => {
        const { poemaId, idsBorrados } = action.payload;
        const borradosSet = new Set(idsBorrados);
        const prev = state.byPoemId[poemaId] || [];
        state.byPoemId[poemaId] = prev.filter((c) => !borradosSet.has(c.id));
      })
      .addCase(deletePoemComment.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { clearCommentsError } = commentsSlice.actions;
export default commentsSlice.reducer;