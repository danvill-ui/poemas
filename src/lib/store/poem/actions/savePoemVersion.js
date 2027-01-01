import { createAsyncThunk } from '@reduxjs/toolkit';
import { guardarVersionPoemaService } from '@/app/editor/_lib/poemEditorService';
import { upsertPoemaEnLista } from '@/lib/store/userSlice';
const savePoemVersion = createAsyncThunk(
  'poem/saveVersion',
  async (payload, { dispatch, rejectWithValue }) => {
    try {
      const res = await guardarVersionPoemaService(payload);
      if (res?.poemId) {
        dispatch(
          upsertPoemaEnLista({
            poema_id: res.poemId,
            titulo: res.titulo,
            estado: res.estado,
          })
        );
      }
      return res;
    } catch (err) {
      return rejectWithValue(err?.message || 'Error al guardar la versión');
    }
  }
);
export default savePoemVersion;
