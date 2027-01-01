import { createAsyncThunk } from '@reduxjs/toolkit';
import {patchComment} from '@/data/comments/comments';

export const updatePoemComment = createAsyncThunk(
  'comments/update',
  async ({ poemaId, comentarioId, texto, usuario }, { rejectWithValue }) => {
    try {
      const usuarioId = Number(usuario?.id ?? usuario?.userId ?? 0) || null;
      const body = JSON.stringify({
        comentario: texto,
        usuarioId,
        email: usuario?.email ?? null,
      });

      const data = await patchComment({
        poemaId,
        comentarioId,
        body,
      });

      return {
        poemaId: String(poemaId),
        comentarioId,
        texto,
        actualizado_en:
          data?.comentario?.actualizado_en ?? new Date().toISOString(),
      };
    } catch (err) {
      return rejectWithValue(
        err?.message || 'No se pudo editar el comentario.'
      );
    }
  }
);

export default updatePoemComment;