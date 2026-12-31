import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';

const PAGE_SIZE = 5;

function normalizeTemas(temas) {
  return [...(Array.isArray(temas) ? temas : [])]
    .map((t) => String(t).trim())
    .filter(Boolean)
    .sort();
}

export const fetchPoemas = createAsyncThunk(
  'search/fetchPoemas',
  async ({ page = 1, query = '', temas = [] }, { rejectWithValue, signal }) => {
    try {
      const offset = (page - 1) * PAGE_SIZE;
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (query && query.trim()) {
        params.set('q', query.trim());
      }

      const temasNormalizados = normalizeTemas(temas);
      if (temasNormalizados.length > 0) {
        params.set('temas', temasNormalizados.join(','));
      }

      const response = await fetch(`/api/poemas/buscar?${params.toString()}`, { signal });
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

const searchSlice = createSlice({
  name: 'search',
  initialState: {
    query: '',
    selectedTemas: [],
    options: [],
    totalCount: 0,
    loading: false,
    error: null,
    open: false,
    activeBtn: null,
    preserveOpenOnNavigation: false,
    page: 1,
    hasMore: true,
    sortBy: null,
    currentRequestId: null,
    // Criterio exacto que produjo `options` y `totalCount`
    appliedQuery: '',
    appliedTemas: [],
    appliedPage: 0,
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
        state.error = null;
        state.appliedQuery = '';
        state.appliedTemas = [];
        state.appliedPage = 0;
      } else {
        state.loading = true;
      }
    },
    toggleTema: (state, action) => {
      const tema = action.payload;
      if (state.selectedTemas.includes(tema)) {
        state.selectedTemas = state.selectedTemas.filter((t) => t !== tema);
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
        state.loading = false;
        state.preserveOpenOnNavigation = false;
      }
    },
    setPreserveOpenOnNavigation: (state, action) => {
      state.preserveOpenOnNavigation = action.payload;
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
      state.preserveOpenOnNavigation = false;
      state.loading = false;
      state.error = null;
      state.currentRequestId = null;
      state.appliedQuery = '';
      state.appliedTemas = [];
      state.appliedPage = 0;
    },
    setActivePanel: (state, action) => {
      state.preserveOpenOnNavigation = false;
      const btnId = action.payload; // 'search' | 'door' | 'list' | null
      if (!btnId || (state.open && state.activeBtn === btnId)) {
        state.open = false;
        state.activeBtn = null;
        state.loading = false;
      } else {
        state.open = true;
        state.activeBtn = btnId;
      }
    },adjustTotalComments: (state, action) => {
      const { poema_id, delta } = action.payload || {};
    
      if (delta !== 1 && delta !== -1) return;

      console.log('opotions',state.options)
      const option = state.options.find((item) => item && item.poema_id === poema_id);
      if (!option) return;

      const current = Number(option.total_comentarios ?? 0);
      option.total_comentarios = Math.max(0, current + delta);
    },adjustTotalLikes: (state, action) => {
  const { poema_id, delta, likedByUser } = action.payload || {};

  if (delta !== 1 && delta !== -1) return;

  const option = state.options.find((item) => item && item.poema_id === poema_id);
  if (!option) return;

  const current = Number(option.total_likes ?? 0);
  const next = Math.max(0, current + delta);
  option.total_likes = next;

  if (typeof likedByUser === 'boolean') {
    option.liked_by_user = likedByUser;
  } else if (delta === 1) {
    option.liked_by_user = true;
  } else if (next === 0) {
    option.liked_by_user = false;
  }
},
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPoemas.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.currentRequestId = action.meta.requestId;
      })
      .addCase(fetchPoemas.fulfilled, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return;

        const { data, totalItems, isNewSearch } = action.payload;
        const { query = '', temas = [], page = 1 } = action.meta.arg || {};

        state.options = isNewSearch ? data : [...state.options, ...data];
        state.totalCount = totalItems ?? state.options.length;
        state.hasMore =
          totalItems !== null
            ? state.options.length < totalItems
            : data.length === PAGE_SIZE;

        state.appliedQuery = (query ?? '').trim().toLowerCase();
        state.appliedTemas = normalizeTemas(temas);
        state.appliedPage = page;

        state.loading = false;
        state.currentRequestId = null;
      })
      .addCase(fetchPoemas.rejected, (state, action) => {
        if (state.currentRequestId !== action.meta.requestId) return;

        state.loading = false;
        state.currentRequestId = null;

        if (!action.payload?.aborted && !action.meta.aborted) {
          state.error = action.payload || action.error?.message;
        }
      });
  },
});

export const {
  setQuery,
  toggleTema,
  setSelectedTemas,
  setOpen,
  setPreserveOpenOnNavigation,
  setActiveButton,
  setPage,
  setSortBy,
  clearSearch,
  setActivePanel,
  adjustTotalComments,
  adjustTotalLikes
} = searchSlice.actions;

export default searchSlice.reducer;