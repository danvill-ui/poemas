import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { adjustTotalLikes } from '@/lib/store/searchSlice';

const FALLBACK_API_URL = 'https://apipoemas.onrender.com';

function getApiBaseUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return String(raw)
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/g, '');
}

export const togglePoemLike = createAsyncThunk(
  'likes/togglePoemLike',
  async ({ poemaId, userId }, { getState, dispatch, rejectWithValue }) => {
    const key = String(poemaId);
    const state = getState();
    const cachedSearch = state.search?.poemasById?.[key];
    const currentEntry = state.likes?.byPoemId?.[key];

    const prevLiked = Boolean(
      currentEntry?.liked ?? cachedSearch?.liked_by_user ?? false
    );
    const prevCount =
      Number(currentEntry?.totalLikes ?? cachedSearch?.total_likes ?? 0) || 0;

    const optimisticLiked = !prevLiked;
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1));

    // Actualización optimista en Redux
    dispatch(
      setOptimisticLike({
        poemaId: key,
        liked: optimisticLiked,
        totalLikes: optimisticCount,
      })
    );

    try {
      const apiBase = getApiBaseUrl();
      const res = await fetch(`${apiBase}/poema/${poemaId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId }),
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status}`);
      }

      const data = await res.json();
      const confirmedLiked =
        typeof data?.liked === 'boolean' ? data.liked : optimisticLiked;
      const confirmedCount = Number.isFinite(Number(data?.total_likes))
        ? Math.max(0, Number(data.total_likes))
        : optimisticCount;

      const delta = confirmedCount - prevCount;
      if (delta !== 0 || confirmedLiked !== prevLiked) {
        dispatch(
          adjustTotalLikes({
            poema_id: poemaId,
            delta,
            likedByUser: confirmedLiked,
          })
        );
      }

      return {
        poemaId: key,
        liked: confirmedLiked,
        totalLikes: confirmedCount,
      };
    } catch (err) {
      // Revertir en caso de fallo
      dispatch(
        rollbackLike({
          poemaId: key,
          liked: prevLiked,
          totalLikes: prevCount,
        })
      );
      return rejectWithValue(err?.message || 'Error al alternar me gusta');
    }
  }
);

const likesSlice = createSlice({
  name: 'likes',
  initialState: {
    byPoemId: {}, // { [poemaId]: { liked, totalLikes, loading, error } }
  },
  reducers: {
    hydratePoemLike(state, action) {
      const { poemaId, liked, totalLikes } = action.payload;
      const key = String(poemaId);
      const prev = state.byPoemId[key];
      if (prev?.loading) return;

      state.byPoemId[key] = {
        liked: Boolean(liked),
        totalLikes: Math.max(0, Number(totalLikes) || 0),
        loading: false,
        error: null,
      };
    },
    setOptimisticLike(state, action) {
      const { poemaId, liked, totalLikes } = action.payload;
      const key = String(poemaId);
      state.byPoemId[key] = {
        liked: Boolean(liked),
        totalLikes: Math.max(0, Number(totalLikes) || 0),
        loading: true,
        error: null,
      };
    },
    rollbackLike(state, action) {
      const { poemaId, liked, totalLikes } = action.payload;
      const key = String(poemaId);
      state.byPoemId[key] = {
        liked: Boolean(liked),
        totalLikes: Math.max(0, Number(totalLikes) || 0),
        loading: false,
        error: 'rollback',
      };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(togglePoemLike.fulfilled, (state, action) => {
        const { poemaId, liked, totalLikes } = action.payload;
        state.byPoemId[poemaId] = {
          liked,
          totalLikes,
          loading: false,
          error: null,
        };
      })
      .addCase(togglePoemLike.rejected, (state, action) => {
        const key = String(action.meta.arg.poemaId);
        if (state.byPoemId[key]) {
          state.byPoemId[key].loading = false;
          state.byPoemId[key].error = action.payload;
        }
      });
  },
});

export const { hydratePoemLike, setOptimisticLike, rollbackLike } =
  likesSlice.actions;

export default likesSlice.reducer;