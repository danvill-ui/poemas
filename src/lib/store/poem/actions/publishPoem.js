import { createAsyncThunk } from '@reduxjs/toolkit';
import {
  publicarPoemaDirectoService,
  publicarVersionPoemaService,
} from '@/app/editor/_lib/poemEditorService';
import { upsertPoemaEnLista } from '@/lib/store/userSlice';

const publishPoem = createAsyncThunk(
  'poem/publish',
  async ({ mode = 'version', payload }, { dispatch, rejectWithValue }) => {
    try {
      const res =
        mode === 'direct'
          ? await publicarPoemaDirectoService(payload)
          : await publicarVersionPoemaService(payload);

      if (res?.poemId) {
        dispatch(
          upsertPoemaEnLista({
            poema_id: res.poemId,
            titulo: res.titulo,
            estado: res.estado || 'publicado',
          })
        );
      }
      return res;
    } catch (err) {
      return rejectWithValue(err?.message || 'Error al publicar el poema');
    }
  }
);

export default publishPoem;