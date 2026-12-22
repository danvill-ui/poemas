import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

const FALLBACK_API_URL = "https://apipoemas.onrender.com";

function normalizeApiUrl(raw) {
  if (!raw || typeof raw !== "string") return FALLBACK_API_URL;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    // Fallback si el entorno inyecta un valor no parseable
  }
  return FALLBACK_API_URL;
}

function getApiUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return normalizeApiUrl(raw);
}

export function extractAutorId(autor) {
  if (!autor) return null;
  if (typeof autor === "string" || typeof autor === "number") return autor;
  return autor.id ?? autor.autor_id ?? autor.id_autor ?? null;
}

export const fetchDatosAutor = createAsyncThunk(
  "user/fetchDatosAutor",
  async (autorId, { signal, rejectWithValue }) => {
    const apiUrl = getApiUrl();
    const urlPoeta = `${apiUrl}/poeta/${autorId}`;
    const urlPoemas = `${apiUrl}/poeta/${autorId}/poemas`;

    try {
      const [resPoeta, resPoemas] = await Promise.all([
        fetch(urlPoeta, { method: "GET", signal }),
        fetch(urlPoemas, { method: "GET", signal }),
      ]);

      if (!resPoeta.ok) {
        return rejectWithValue(`HTTP poeta ${resPoeta.status}`);
      }

      const poeta = await resPoeta.json();

      let poemas = [];
      if (resPoemas.status === 404) {
        poemas = [];
      } else if (!resPoemas.ok) {
        return rejectWithValue(`HTTP poemas ${resPoemas.status}`);
      } else {
        const dataPoemas = await resPoemas.json();
        poemas = Array.isArray(dataPoemas) ? dataPoemas : [];
      }

      return { poeta: poeta || null, poemas };
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      return rejectWithValue("No se pudieron cargar tus datos o poemas.");
    }
  }
);

const initialState = {
  sessionUser: null, // { id, name, email, image }
  autorId: null,
  poeta: null,
  poemas: [],
  loading: false,
  error: null,
  lastFetchedAutorId: null,
};

const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    setSessionUser(state, action) {
      const nextUser = action.payload || null;
      const nextAutorId = extractAutorId(nextUser?.autor);

      state.sessionUser = nextUser
        ? {
            id: nextUser.id ?? null,
            name: nextUser.name ?? null,
            email: nextUser.email ?? null,
            image: nextUser.image ?? null,
          }
        : null;
      state.autorId = nextAutorId;

      if (!nextAutorId) {
        state.poeta = null;
        state.poemas = [];
        state.error = null;
        state.lastFetchedAutorId = null;
      } else if (state.lastFetchedAutorId && String(state.lastFetchedAutorId) !== String(nextAutorId)) {
        state.poeta = null;
        state.poemas = [];
        state.error = null;
      }
    },
    clearUserState() {
      return initialState;
    },
    upsertPoemaEnLista(state, action) {
      const payload = action.payload;
      if (!payload) return;

      const rawId = payload.id ?? payload.poema_id ?? payload.poemId;
      if (rawId === null || rawId === undefined || rawId === "") return;

      const targetKey = String(rawId);
      const normalizedPoem = {
        ...payload,
        id: rawId,
        titulo: payload.titulo ?? payload.title ?? `Poema #${rawId}`,
      };

      // Conserva el primero que coincida y elimina posibles duplicados previos del mismo id
      const existing = state.poemas.find(
        (p) => String(p?.id ?? p?.poema_id ?? p?.poemId) === targetKey
      );
      const filtered = state.poemas.filter(
        (p) => String(p?.id ?? p?.poema_id ?? p?.poemId) !== targetKey
      );

      if (existing) {
        // Actualiza en su sitio manteniendo el orden de la lista
        const idx = state.poemas.findIndex(
          (p) => String(p?.id ?? p?.poema_id ?? p?.poemId) === targetKey
        );
        const merged = { ...existing, ...normalizedPoem };
        const nextList = [...filtered];
        nextList.splice(idx, 0, merged);
        state.poemas = nextList;
      } else {
        // Poema nuevo: lo coloca al principio
        state.poemas = [normalizedPoem, ...filtered];
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDatosAutor.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDatosAutor.fulfilled, (state, action) => {
        state.loading = false;
        state.error = null;
        state.poeta = action.payload.poeta;
        state.poemas = action.payload.poemas;
        state.lastFetchedAutorId = state.autorId;
      })
      .addCase(fetchDatosAutor.rejected, (state, action) => {
        state.loading = false;
        if (!action.meta.aborted) {
          state.error =
            typeof action.payload === "string"
              ? action.payload
              : "No se pudieron cargar tus datos o poemas.";
        }
      });
  },
});

export const { setSessionUser, clearUserState,upsertPoemaEnLista } = userSlice.actions;
export default userSlice.reducer;