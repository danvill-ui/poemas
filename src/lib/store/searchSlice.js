// lib/store/searchSlice.js
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const PAGE_SIZE = 5;

export const fetchPoemas = createAsyncThunk(
  'search/fetchPoemas',
  async ({ page = 1, query = '', temas = [] }, { rejectWithValue, signal }) => {
    try {
      const offset = (page - 1) * PAGE_SIZE;
      const host = await fetch('/api/getURL', { signal });
      const { orfeoApiUrl } = await host.json();

      let url = `${orfeoApiUrl}/poema/search?limit=${PAGE_SIZE}&offset=${offset}`;

      if (query && query.trim()) {
        url += `&q=${encodeURIComponent(query.trim())}`;
      }

      if (temas && temas.length > 0) {
        const temasString = Array.isArray(temas) ? temas.join(',') : temas;
        url += `&temas=${encodeURIComponent(temasString)}`;
      }

      const response = await fetch(url, { signal });
      const data = await response.json();

      return {
        data: Array.isArray(data.data) ? data.data : [],
        totalItems: data.meta?.totalItems ?? null,
        isNewSearch: page === 1
      };
    } catch (error) {
      if (error.name === 'AbortError') {
        return rejectWithValue({ aborted: true });
      }
      return rejectWithValue(error.message);
    }
  }
);

const searchSlice = createSlice({
  name: 'search',
  initialState: {
    query: '',
    selectedTemas: [],
    options: [],
    totalCount: 0,
    loading: false,
    open: false,
    activeBtn: null,
    page: 1,
    hasMore: true,
    sortBy: null,
    currentRequestId: null,
  },
  reducers: {
    setQuery: (state, action) => {
      state.query = action.payload;
      state.page = 1;
      state.hasMore = true;

      if (!action.payload.trim() && state.selectedTemas.length === 0) {
        state.options = [];
        state.totalCount = 0;
        state.loading = false;
      } else {
        state.loading = true;
      }
    },
    toggleTema: (state, action) => {
      const tema = action.payload;
      if (state.selectedTemas.includes(tema)) {
        state.selectedTemas = state.selectedTemas.filter(t => t !== tema);
      } else {
        state.selectedTemas.push(tema);
      }
      state.page = 1;
      state.hasMore = true;
      state.loading = true;
      state.totalCount = 0;

      if (state.selectedTemas.length > 0) {
        state.open = true;
        state.activeBtn = 'search';
      }
    },
    setSelectedTemas: (state, action) => {
      state.selectedTemas = action.payload;
      state.page = 1;
      state.hasMore = true;
      state.loading = true;
      state.totalCount = 0;
    },
    setOpen: (state, action) => {
      state.open = action.payload;
      if (!action.payload) {
        state.activeBtn = null;
      }
    },
    setActiveButton: (state, action) => {
      state.activeBtn = action.payload;
    },
    setPage: (state, action) => {
      state.page = action.payload;
      state.loading = true;
    },
    setSortBy: (state, action) => {
      state.sortBy = action.payload;
    },
    clearSearch: (state) => {
      state.query = '';
      state.selectedTemas = [];
      state.options = [];
      state.totalCount = 0;
      state.page = 1;
      state.hasMore = true;
      state.open = false;
      state.activeBtn = null;
      state.loading = false;
      state.currentRequestId = null;
    },
    setActivePanel: (state, action) => {
      const btnId = action.payload; // 'search' | 'door' | 'list' | null
      if (!btnId || (state.open && state.activeBtn === btnId)) {
        state.open = false;
        state.activeBtn = null;
      } else {
        state.open = true;
        state.activeBtn = btnId;
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPoemas.pending, (state, action) => {
        state.loading = true;
        state.currentRequestId = action.meta.requestId;
      })
      .addCase(fetchPoemas.fulfilled, (state, action) => {
        if (action.meta.requestId !== state.currentRequestId) {
          return;
        }

        state.loading = false;
        const { data, totalItems, isNewSearch } = action.payload;

        if (isNewSearch) {
          state.options = data;
          state.totalCount = totalItems !== null ? totalItems : data.length;
        } else {
          // Evita duplicados por poema_id si llegan repetidos entre páginas
          const existingIds = new Set(state.options.map((item) => item.poema_id));
          const uniqueNewData = data.filter((item) => !existingIds.has(item.poema_id));
          state.options = [...state.options, ...uniqueNewData];

          if (totalItems !== null) {
            state.totalCount = totalItems;
          } else {
            state.totalCount = state.options.length;
          }
        }

        if (totalItems !== null) {
          state.hasMore = data.length > 0 && state.options.length < state.totalCount;
        } else {
          state.hasMore = data.length === PAGE_SIZE;
        }

        // Solo abrir automáticamente si es una búsqueda nueva (página 1) y el usuario ya está interactuando
        if (isNewSearch && (state.activeBtn === 'search' || state.query.trim() || state.selectedTemas.length > 0)) {
        state.open = true;
        state.activeBtn = 'search';
}
      })
      .addCase(fetchPoemas.rejected, (state, action) => {
        if (action.payload?.aborted) {
          return;
        }

        if (action.meta.requestId !== state.currentRequestId) {
          return;
        }

        state.loading = false;
        console.error("🔥 Error capturado en fetchPoemas:", action.payload || action.error);
      });
  },
});

export const { 
  setQuery, 
  toggleTema,
  setSelectedTemas, 
  setOpen, 
  setActiveButton, 
  setPage, 
  setSortBy, 
  clearSearch,
  setActivePanel 
} = searchSlice.actions;

export default searchSlice.reducer;