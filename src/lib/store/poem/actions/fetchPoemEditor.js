import { createAsyncThunk } from '@reduxjs/toolkit';
import { cargarPoemaEditorService } from '@/app/editor/_lib/poemEditorService';

const fetchPoemEditor = createAsyncThunk(
  'poem/fetchEditor',
  async ({ rawPoemId, userId = 1, email = null }, { rejectWithValue }) => {
    try {
      const data = await cargarPoemaEditorService(rawPoemId, userId, email);
      if (!data) return rejectWithValue('Poema no encontrado');
      return data;
    } catch (err) {
      return rejectWithValue(err?.message || 'Error al cargar el poema');
    }
  }
);

export default fetchPoemEditor;