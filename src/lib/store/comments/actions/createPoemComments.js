import { createAsyncThunk } from '@reduxjs/toolkit';
import { postPoemComment } from '@/data/comments/comments';
import { adjustTotalComments } from '@/lib/store/searchSlice';

export const createPoemComment = createAsyncThunk(
  'comments/create',
  async (
    { poemaId, texto, padreId = null, usuario },
    { dispatch, rejectWithValue }
  ) => {
    const usuarioId = Number(usuario?.id ?? usuario?.userId ?? 0) || null;

    try {
      const body = JSON.stringify({
        comentario: texto,
        padre_id: padreId,
        usuarioId,
        email: usuario?.email ?? null,
      });

      const data = await postPoemComment({ poemaId, body });

      const creado = data?.comentario
        ? {
            ...data.comentario,
            autor_nombre:
              data.comentario.autor_nombre ||
              usuario?.nombre ||
              usuario?.name ||
              'Tú',
          }
        : null;

      if (creado) {
        dispatch(adjustTotalComments({ poema_id: poemaId, delta: 1 }));
      }

      return { poemaId: String(poemaId), comentario: creado };
    } catch (err) {
      return rejectWithValue(
        err?.message || 'No se pudo guardar el comentario.'
      );
    }
  }
);

export default createPoemComment;