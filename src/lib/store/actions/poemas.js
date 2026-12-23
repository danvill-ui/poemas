export const fetchPoemas = createAsyncThunk(
  'search/fetchPoemas',
  async ({ page, query, temas }, { rejectWithValue, signal }) => {
    try {
      const offset = (page - 1) * 20;
      const host = await fetch('/api/getURL', { signal });
      if (!host.ok) {
        return rejectWithValue(`Error al obtener la URL de la API (${host.status})`);
      }

      const { orfeoApiUrl } = await host.json();
      if (signal.aborted) {
        return rejectWithValue({ aborted: true });
      }

      let url = `${orfeoApiUrl}/poema/search?limit=20&offset=${offset}`;
      if (query) url += `&q=${encodeURIComponent(query)}`;
      if (temas && temas.length > 0) {
        const temasString = Array.isArray(temas) ? temas.join(',') : temas;
        url += `&temas=${encodeURIComponent(temasString)}`;
      }

      const response = await fetch(url, { signal });
      if (!response.ok) {
        return rejectWithValue(`Error en búsqueda de poemas (${response.status})`);
      }

      const data = await response.json();
      if (signal.aborted) {
        return rejectWithValue({ aborted: true });
      }

      return {
        data: Array.isArray(data.data) ? data.data : [],
        totalItems: data.meta?.totalItems ?? null,
        isNewSearch: page === 1,
      };
    } catch (error) {
      if (error?.name === 'AbortError' || signal.aborted) {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue(error.message || 'Error desconocido');
    }
  }
);