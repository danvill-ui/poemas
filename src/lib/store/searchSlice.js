import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';

export const PAGE_SIZE = 5;

function normalizeText(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeTemas(temas) {
  return [...(Array.isArray(temas) ? temas : [])]
    .map((t) => String(t).trim())
    .filter(Boolean)
    .sort();
}

function buildCriteriaKey(query = '', temas = []) {
  const q = normalizeText(query);
  const t = normalizeTemas(temas).map(normalizeText).join(',');
  return `${q}|${t}`;
}

function matchesCriteria(poema, query = '', temas = []) {
  if (!poema) return false;

  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  const temasNorm = normalizeTemas(temas).map(normalizeText);

  const matchesText =
    words.length === 0 ||
    words.every((w) => {
      const titulo = normalizeText(poema.titulo_poema ?? poema.titulo);
      const autor = normalizeText(poema.autor_nombre);
      const cuerpo = normalizeText(poema.texto_busqueda);
      return titulo.includes(w) || autor.includes(w) || cuerpo.includes(w);
    });

  const rawTemas = Array.isArray(poema.temas_clave)
    ? poema.temas_clave
    : typeof poema.temas_clave === 'string'
    ? poema.temas_clave.split(',')
    : [];
  const poemaTemas = rawTemas.map(normalizeText).filter(Boolean);

  const matchesTemas =
    temasNorm.length === 0 ||
    temasNorm.every((t) => poemaTemas.some((pt) => pt.includes(t)));

  return matchesText && matchesTemas;
}

function upsertPoemas(state, items = []) {
  for (const item of items) {
    if (!item) continue;
    const id = item.poema_id ?? item.id;
    if (id == null) continue;
    const key = String(id);

    if (!state.poemasById[key]) {
      state.allIds.push(key);
    }

    state.poemasById[key] = {
      ...state.poemasById[key],
      ...item,
      poema_id: item.poema_id ?? id,
    };
  }
}

function recomputeFilteredOptions(state) {
  const hasQuery = Boolean(String(state.query || '').trim());
  const hasTemas = state.selectedTemas.length > 0;
  const key = buildCriteriaKey(state.query, state.selectedTemas);
  const meta = state.criteriaCache[key];

  if (!hasQuery && !hasTemas) {
    state.options = state.allIds.map((id) => state.poemasById[id]).filter(Boolean);

    const serverTotal =
      typeof meta?.totalItems === 'number'
        ? meta.totalItems
        : typeof state.globalTotalItems === 'number'
        ? state.globalTotalItems
        : null;

    state.totalCount =
      serverTotal !== null ? Math.max(state.options.length, serverTotal) : state.options.length;
    state.hasMore = meta ? meta.hasMore : true;
    state.needsFetchForFilter =
      state.options.length < PAGE_SIZE && state.hasMore !== false;
    return;
  }

  const filtered = [];
  for (const id of state.allIds) {
    const poema = state.poemasById[id];
    if (matchesCriteria(poema, state.query, state.selectedTemas)) {
      filtered.push(poema);
    }
  }

  state.options = filtered;

  // Conserva el total del servidor para este criterio si ya existe;
  // si aún no se ha consultado en servidor, no lo congela en filtered.length
  if (typeof meta?.totalItems === 'number') {
    state.totalCount = Math.max(filtered.length, meta.totalItems);
  } else if (typeof state.totalCount === 'number' && state.totalCount > 0 && !meta) {
    // Mantiene el último total conocido mientras llega la respuesta del criterio
    state.totalCount = state.totalCount;
  } else {
    state.totalCount = filtered.length;
  }

  state.hasMore = meta ? meta.hasMore : true;
  state.needsFetchForFilter =
    filtered.length < PAGE_SIZE && state.hasMore !== false;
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

      const rawTotal =
        typeof data.meta?.totalItems === 'number'
          ? data.meta.totalItems
          : typeof data.total === 'number'
          ? data.total
          : null;

      return {
        data: Array.isArray(data.data) ? data.data : [],
        totalItems: rawTotal,
        isNewSearch: page === 1,
        page,
        criteriaKey: buildCriteriaKey(query, temasNormalizados),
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
    // Caché global acumulada (no se borra al cambiar filtros)
    poemasById: {},
    allIds: [],
    // Total global conocido del catálogo (sin filtros)
    globalTotalItems: null,
    // Cobertura por criterio: { [key]: { pagesLoaded: number[], maxPage: number, totalItems: number|null, hasMore: boolean } }
    criteriaCache: {},
    // Vista filtrada actual (mantiene compatibilidad con tu UI)
    options: [],
    totalCount: 0,
    needsFetchForFilter: false,
    loading: false,
    error: null,
    open: false,
    activeBtn: null,
    preserveOpenOnNavigation: false,
    page: 1,
    hasMore: true,
    sortBy: null,
    currentRequestId: null,
    // Criterio exacto que produjo la última respuesta
    appliedQuery: '',
    appliedTemas: [],
    appliedPage: 0,
  },
  reducers: {
    setQuery: (state, action) => {
      state.query = action.payload;
      state.page = 1;
      state.error = null;

      recomputeFilteredOptions(state);

      if (!action.payload.trim() && state.selectedTemas.length === 0) {
        state.loading = false;
        state.appliedQuery = '';
        state.appliedTemas = [];
        state.appliedPage = 0;
      } else {
        state.loading = state.needsFetchForFilter && state.options.length === 0;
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
      state.error = null;

      recomputeFilteredOptions(state);
      state.loading = state.needsFetchForFilter && state.options.length === 0;

      if (state.selectedTemas.length > 0) {
        state.open = true;
        state.activeBtn = 'search';
      }
    },
    setSelectedTemas: (state, action) => {
      state.selectedTemas = action.payload;
      state.page = 1;
      state.error = null;

      recomputeFilteredOptions(state);
      state.loading = state.needsFetchForFilter && state.options.length === 0;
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
    },
    setSortBy: (state, action) => {
      state.sortBy = action.payload;
    },
    clearSearch: (state) => {
      state.query = '';
      state.selectedTemas = [];
      recomputeFilteredOptions(state);
      state.page = 1;
      state.hasMore = true;
      state.needsFetchForFilter = false;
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
      const btnId = action.payload;
      if (!btnId || (state.open && state.activeBtn === btnId)) {
        state.open = false;
        state.activeBtn = null;
        state.loading = false;
      } else {
        state.open = true;
        state.activeBtn = btnId;
      }
    },
    adjustTotalComments: (state, action) => {
      const { poema_id, delta } = action.payload || {};
      if (delta !== 1 && delta !== -1) return;

      const key = String(poema_id);
      const cached = state.poemasById[key];
      if (cached) {
        const current = Number(cached.total_comentarios ?? 0);
        cached.total_comentarios = Math.max(0, current + delta);
      }

      const option = state.options.find((item) => item && item.poema_id === poema_id);
      if (option) {
        const current = Number(option.total_comentarios ?? 0);
        option.total_comentarios = Math.max(0, current + delta);
      }
    },
    adjustTotalLikes: (state, action) => {
      const { poema_id, delta, likedByUser } = action.payload || {};
      if (delta !== 1 && delta !== -1) return;

      const applyLikeUpdate = (target) => {
        if (!target) return;
        const current = Number(target.total_likes ?? 0);
        const next = Math.max(0, current + delta);
        target.total_likes = next;

        if (typeof likedByUser === 'boolean') {
          target.liked_by_user = likedByUser;
        } else if (delta === 1) {
          target.liked_by_user = true;
        } else if (next === 0) {
          target.liked_by_user = false;
        }
      };

      applyLikeUpdate(state.poemasById[String(poema_id)]);
      applyLikeUpdate(state.options.find((item) => item && item.poema_id === poema_id));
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

        const { data, totalItems, page, criteriaKey } = action.payload;
        const { query = '', temas = [] } = action.meta.arg || {};

        upsertPoemas(state, data);

        const prevMeta = state.criteriaCache[criteriaKey] || {
          pagesLoaded: [],
          maxPage: 0,
          totalItems: null,
          hasMore: true,
        };
        const pagesSet = new Set(prevMeta.pagesLoaded);
        pagesSet.add(page);
        const maxPage = Math.max(prevMeta.maxPage || 0, page);

        const nextTotal =
          typeof totalItems === 'number' ? totalItems : prevMeta.totalItems;

        // Si el servidor devuelve totalItems, usamos el offset alcanzado; si no, longitud de página
        const reachedOffset = maxPage * PAGE_SIZE;
        const hasMore =
          typeof nextTotal === 'number'
            ? reachedOffset < nextTotal && data.length > 0
            : data.length === PAGE_SIZE;

        state.criteriaCache[criteriaKey] = {
          pagesLoaded: Array.from(pagesSet),
          maxPage,
          totalItems: nextTotal,
          hasMore,
        };

        if (criteriaKey === '|' && typeof nextTotal === 'number') {
          state.globalTotalItems = nextTotal;
        }

        const currentKey = buildCriteriaKey(state.query, state.selectedTemas);
        if (currentKey === criteriaKey) {
          recomputeFilteredOptions(state);
          state.appliedQuery = (query ?? '').trim().toLowerCase();
          state.appliedTemas = normalizeTemas(temas);
          state.appliedPage = Math.max(state.appliedPage, page);
        }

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
  adjustTotalLikes,
} = searchSlice.actions;

export const selectFilteredPoemas = createSelector(
  [(state) => state.search],
  ({ poemasById, allIds, query, selectedTemas }) => {
    if (!String(query || '').trim() && selectedTemas.length === 0) {
      return allIds.map((id) => poemasById[id]).filter(Boolean);
    }
    return allIds
      .map((id) => poemasById[id])
      .filter((p) => matchesCriteria(p, query, selectedTemas));
  }
);

export const selectNextFetchPageForCurrentCriteria = createSelector(
  [(state) => state.search],
  (state) => {
    const key = buildCriteriaKey(state.query, state.selectedTemas);
    const meta = state.criteriaCache[key];
    if (!meta) return 1;
    return (meta.maxPage || 0) + 1;
  }
);

export default searchSlice.reducer;