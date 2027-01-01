import { createAsyncThunk } from '@reduxjs/toolkit';
import { deletePoemComment as deletePoemCommentService} from '@/data/comments/comments';
import { adjustTotalComments } from '@/lib/store/searchSlice';

export const deletePoemComment = createAsyncThunk(
  'comments/delete',
  async ({ poemaId, comentarioId, usuario }, { dispatch, getState, rejectWithValue }) => {
    try {
     // const apiBase = getApiBaseUrl();
      const usuarioId = Number(usuario?.id ?? usuario?.userId ?? 0) || null;
      const body = JSON.stringify({
        usuarioId,
        email: usuario?.email ?? null,
      });

    await deletePoemCommentService({ poemaId, comentarioId, body });

     /* await fetchJsonSafe(
        `${apiBase}/poema/${poemaId}/comentarios/${comentarioId}`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            usuarioId,
            email: usuario?.email ?? null,
          }),
        }
      );*/

      const listaActual = getState().comments?.byPoemId?.[String(poemaId)] ?? [];
      const idsBorrados = listaActual
        .filter((c) => c.id === comentarioId || c.padre_id === comentarioId)
        .map((c) => c.id);

      if (idsBorrados.length > 0) {
        dispatch(
          adjustTotalComments({ poema_id: poemaId, delta: -idsBorrados.length })
        );
      }

      return { poemaId: String(poemaId), idsBorrados };
    } catch (err) {
      return rejectWithValue(err?.message || 'No se pudo borrar el comentario.');
    }
  }
);

export default deletePoemComment;