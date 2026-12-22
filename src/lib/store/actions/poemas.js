
export const fetchPoemas = createAsyncThunk(
  'search/fetchPoemas',
  async ({ page, query, temas }, { rejectWithValue, signal }) => {
    try {
      const offset = (page - 1) * 20;
      const host = await fetch('/api/getURL', { signal });
      const { orfeoApiUrl } = await host.json();
      let url = `${orfeoApiUrl}/poema/search?limit=20&offset=${offset}`;
      
      if (query) url += `&q=${encodeURIComponent(query)}`;
      
      if (temas && temas.length > 0) {
        const temasString = Array.isArray(temas) ? temas.join(',') : temas;
        url += `&temas=${encodeURIComponent(temasString)}`;
      }

      // 💡 Pasamos la señal del thunk al fetch para cancelar peticiones pendientes automáticamente
      const response = await fetch(url, { signal });
      const data = await response.json();

      console.log
      
      return {
        data: Array.isArray(data.data) ? data.data : [],
        totalItems: data.meta?.totalItems ?? null,
        isNewSearch: page === 1
      };
    } catch (error) {
      // Si la petición fue abortada por escribir rápido, la ignoramos de forma limpia
      if (error.name === 'AbortError') {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue(error.message);
    }
  }
);