import { createAsyncThunk } from '@reduxjs/toolkit';
import {fetchPoemComments} from '@/data/comments/comments';

export const getPoemComments = createAsyncThunk(
  'comments/fetchByPoem',
  async (poemaId, { rejectWithValue }) => {
    try {
    
      const data = await fetchPoemComments(poemaId);

      return {
        poemaId: String(poemaId),
        comentarios: Array.isArray(data?.comentarios) ? data.comentarios : [],
      };

    } catch (err) {
      return rejectWithValue(err?.message || 'No se pudieron cargar los comentarios.');
    }
  }
);

export default getPoemComments;
