'use client';

import {
  TextField,
  Box,
  Avatar,
  Typography,
  CircularProgress,
  Chip,
  Skeleton,
  Tooltip,
  LinearProgress,
} from "@mui/material";
import useTermIcon from "@/components/setIcon";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector, useDispatch } from "react-redux";
import { setQuery, toggleTema, setOpen, setPage, fetchPoemas } from "@/lib/store/searchSlice";
import { obtenerColorEmocionalOrfeo } from "@/components/Poema/TarjetaPoemaEmocional";

const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === "production"
    ? "https://apipoemas.onrender.com"
    : "http://localhost:4000")
).replace(/\/+$/, "");

const DEBOUNCE_MS = 450;

function buildSearchKey(targetPage, targetQuery, targetTemas) {
  return `${targetPage}|${targetQuery}|${(targetTemas || []).join(',')}`;
}

function hasCachedVerso(id, cache) {
  return Object.prototype.hasOwnProperty.call(cache, id);
}

function TemaChip({ tema, index, isSelected, onToggle }) {
  const iconClass = useTermIcon(tema);

  return (
    <Chip
      onMouseDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      onClick={(e) => onToggle(e, tema)}
      icon={index === 0 ? <span className={`${iconClass} text-lg !text-white`} /> : undefined}
      onDelete={isSelected ? (e) => onToggle(e, tema) : undefined}
      deleteIcon={
        <span
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          className={`ph ph-x text-sm ${isSelected ? 'text-white' : ''}`}
        />
      }
      className={`cursor-pointer ${
        isSelected
          ? '!bg-gold !text-white font-bold border border-gold'
          : index === 0 ? '!bg-aegean !text-white' : 'bg-gray-100 text-onyx'
      }`}
      label={tema}
    />
  );
}

function VersoAleatorioFila({ poemaId, versoInicial }) {
  const [verso, setVerso] = useState(versoInicial ?? null);
  const [cargando, setCargando] = useState(!versoInicial && Boolean(poemaId));

  useEffect(() => {
    if (!poemaId) return;
    if (versoInicial) {
      setVerso(versoInicial);
      setCargando(false);
      return;
    }

    const controller = new AbortController();
    setCargando(true);

    fetch(`${API_BASE}/poema/${poemaId}/verso-aleatorio`, {
      method: "GET",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.verso === "string") {
          setVerso(data.verso);
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error(`Error cargando verso para poema ${poemaId}:`, err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      });

    return () => controller.abort();
  }, [poemaId, versoInicial]);

  if (cargando) {
    return (
      <Typography variant="caption" className="text-gray-400 italic truncate block mt-0.5">
        Cargando verso...
      </Typography>
    );
  }

  if (!verso) return null;

  return (
    <Typography variant="caption" className="text-onyx/75 italic truncate block mt-0.5">
      «{verso}»
    </Typography>
  );
}

export default function CustomSearchDropdown() {
  const dispatch = useDispatch();
  const { query, selectedTemas, options, totalCount, loading, open, page, hasMore, sortBy } = useSelector(
    (state) => state.search
  );
  const router = useRouter();
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const debounceRef = useRef(null);
  const isFetchingPageRef = useRef(false);
  const isComposingRef = useRef(false);
  const lastFetchedKeyRef = useRef(null);
  const lastDispatchedSearchKeyRef = useRef(null);
  const [versosCache, setVersosCache] = useState({});

  const scrollToTop = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const triggerSearch = (targetPage, targetQuery, targetTemas) => {
    const normalizedQuery = targetQuery ?? '';
    const temasList = targetTemas || [];
    const key = buildSearchKey(targetPage, normalizedQuery, temasList);

    lastFetchedKeyRef.current = key;
    if (targetPage === 1) {
      lastDispatchedSearchKeyRef.current = key;
    }

    dispatch(fetchPoemas({ page: targetPage, query: normalizedQuery, temas: temasList }));
  };

  // Carga al abrir el desplegable o al paginar (NO se dispara en cada tecla de `query`)
  useEffect(() => {
    if (!open) {
      lastFetchedKeyRef.current = null;
      return;
    }

    const normalizedQuery = query ?? '';
    const key = buildSearchKey(page, normalizedQuery, selectedTemas);
    if (lastFetchedKeyRef.current === key) return;

    if (page === 1 && lastDispatchedSearchKeyRef.current === key) {
      lastFetchedKeyRef.current = key;
      return;
    }

    lastFetchedKeyRef.current = key;
    dispatch(fetchPoemas({ page, query: normalizedQuery, temas: selectedTemas || [] }));
  }, [open, page, selectedTemas, dispatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Búsqueda debounced: se ejecuta solo cuando el usuario deja de escribir
  useEffect(() => {
    if (!open) return;

    const normalizedQuery = query ?? '';
    const key = buildSearchKey(1, normalizedQuery, selectedTemas);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      if (isComposingRef.current) return;
      if (lastDispatchedSearchKeyRef.current === key) return;

      lastDispatchedSearchKeyRef.current = key;
      lastFetchedKeyRef.current = key;
      dispatch(setPage(1));
      scrollToTop();
      dispatch(fetchPoemas({ page: 1, query: normalizedQuery, temas: selectedTemas || [] }));
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [query, open, selectedTemas, dispatch]);

  // Al cargar nuevos resultados, pide el verso aleatorio de cada poema que aún no esté en caché
  useEffect(() => {
    if (!open || !Array.isArray(options) || options.length === 0) return;

    const pendientes = options
      .map((opt) => opt?.poema_id)
      .filter((id) => id && !hasCachedVerso(id, versosCache));

    if (pendientes.length === 0) return;

    const controller = new AbortController();

    Promise.all(
      pendientes.map(async (id) => {
        try {
          const res = await fetch(`${API_BASE}/poema/${id}/verso-aleatorio`, {
            method: "GET",
            signal: controller.signal,
          });
          if (!res.ok) return [id, null];
          const data = await res.json();
          return [id, typeof data?.verso === "string" ? data.verso : null];
        } catch (err) {
          if (err?.name === "AbortError") return [id, undefined];
          return [id, null];
        }
      })
    ).then((entradas) => {
      if (controller.signal.aborted) return;
      setVersosCache((prev) => {
        const next = { ...prev };
        for (const [id, verso] of entradas) {
          if (verso !== undefined) {
            next[id] = verso;
          }
        }
        return next;
      });
    });

    return () => controller.abort();
  }, [open, options, versosCache]);

  const handleChipClick = (e, el) => {
    e.stopPropagation();
    e.preventDefault();

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    const nuevosTemas = selectedTemas.includes(el)
      ? selectedTemas.filter((t) => t !== el)
      : [...selectedTemas, el];

    dispatch(toggleTema(el));
    dispatch(setPage(1));
    dispatch(setOpen(true));
    scrollToTop();

    triggerSearch(1, query || '', nuevosTemas);
  };

  useEffect(() => {
    if (!loading) {
      isFetchingPageRef.current = false;
    }
  }, [loading, page, query, selectedTemas]);

  const handleScroll = (e) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    const distanceToBottom = scrollHeight - (scrollTop + clientHeight);
    const threshold = 40;

    if (
      distanceToBottom > threshold ||
      !hasMore ||
      loading ||
      isFetchingPageRef.current ||
      options.length === 0
    ) {
      return;
    }

    isFetchingPageRef.current = true;
    dispatch(setPage(page + 1));
  };

  const sortedOptions = [...options].sort((a, b) => {
    if (!sortBy) return 0;
    return (b[sortBy] || 0) - (a[sortBy] || 0);
  });

  useEffect(() => {
    const handlePointerDownOutside = (event) => {
      const container = containerRef.current;
      if (!container) return;

      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (path.includes(container) || container.contains(event.target)) {
        return;
      }

      const target = event.target;
      if (
        target?.closest?.('.MuiChip-root') ||
        target?.closest?.('.MuiTooltip-popper') ||
        target?.closest?.('.MuiPopper-root')
      ) {
        return;
      }

      dispatch(setOpen(false));
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [dispatch]);

  const isRefreshingFirstPage = loading && page === 1 && sortedOptions.length > 0;
  const isInitialLoadingFirstPage = loading && page === 1 && sortedOptions.length === 0;

  return (
    <div className="container w-full relative" ref={containerRef}>
      {selectedTemas.length > 0 && (
        <Box sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="caption" className="text-gray-500 font-medium">
            Temas activos:
          </Typography>
          {selectedTemas.map((tema) => (
            <Chip
              key={tema}
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onClick={(e) => handleChipClick(e, tema)}
              onDelete={(e) => handleChipClick(e, tema)}
              deleteIcon={
                <span
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  className="ph ph-x text-white text-sm"
                />
              }
              className="!bg-gold !text-white font-bold cursor-pointer shadow-sm"
              label={tema}
            />
          ))}
        </Box>
      )}

      <TextField
        inputRef={inputRef}
        variant="outlined"
        placeholder="Encuentra poesía"
        value={query}
        onChange={(e) => {
          const val = e.target.value;
          dispatch(setQuery(val));
          dispatch(setOpen(true));
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          dispatch(setQuery(e.target.value));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (debounceRef.current) {
              clearTimeout(debounceRef.current);
            }
            dispatch(setPage(1));
            dispatch(setOpen(true));
            scrollToTop();
            triggerSearch(1, query || '', selectedTemas);
          } else if (e.key === 'Escape') {
            dispatch(setOpen(false));
          }
        }}
        onFocus={() => {
          dispatch(setOpen(true));
        }}
        fullWidth
        InputProps={{
          className: "!font-sans text-onyx border-2 !border-gold rounded-full py-1 px-4 my-3 bg-white"
        }}
      />

      {open && (
        <Box
          onMouseDown={(e) => e.stopPropagation()}
          sx={{
            position: 'absolute',
            left: 0,
            right: 0,
            zIndex: 1300,
            borderRadius: '12px',
            overflow: 'hidden',
            boxShadow: 3,
            backgroundColor: '#ffffff',
            mt: 0.5,
          }}
        >
          <Box
            sx={{
              px: 2,
              py: 1.5,
              backgroundColor: '#f8f9fa',
              borderBottom: '1px solid #e0e0e0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              position: 'sticky',
              top: 0,
              zIndex: 2,
            }}
          >
            <Typography
              variant="caption"
              className="font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-2"
            >
              Poemas {selectedTemas.length > 0 && `(${selectedTemas.length} tema${selectedTemas.length > 1 ? 's' : ''})`}
            </Typography>
            <Typography
              component="span"
              variant="caption"
              className="inline-flex items-center gap-1 font-bold text-gold bg-gold/10 px-2.5 py-1 rounded-full"
            >
              {loading ? <CircularProgress size={12} color="inherit" /> : options.length}
              {' / '}
              {totalCount ? totalCount : <CircularProgress size={12} color="inherit" />}
            </Typography>
          </Box>

          {loading && (
            <LinearProgress
              sx={{
                height: 2,
                backgroundColor: 'rgba(212, 175, 55, 0.15)',
                '& .MuiLinearProgress-bar': { backgroundColor: '#D4AF37' },
              }}
            />
          )}

          <Box
            ref={scrollContainerRef}
            onScroll={handleScroll}
            sx={{
              maxHeight: '320px',
              overflowY: 'auto',
              position: 'relative',
            }}
          >
            {isInitialLoadingFirstPage ? (
              <Box sx={{ p: 0 }}>
                {[1, 2, 3, 4, 5].map((item) => (
                  <Box
                    key={`skeleton-part-${item}`}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                      padding: '12px 16px',
                      borderBottom: '1px solid #e0e0e0',
                      backgroundColor: '#ffffff',
                      pointerEvents: 'none',
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexGrow: 1, minWidth: 0 }}>
                      <Skeleton variant="circular" width={40} height={40} sx={{ flexShrink: 0 }} />
                      <Box sx={{ minWidth: 0, width: '100%' }}>
                        <Skeleton variant="text" width="80%" height={24} />
                        <Skeleton variant="text" width="40%" height={16} />
                      </Box>
                    </Box>
                  </Box>
                ))}
              </Box>
            ) : sortedOptions.length === 0 && !loading ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body2" className="text-gray-500">
                  No se encontraron versos...
                </Typography>
              </Box>
            ) : (
              <Box
                sx={{
                  opacity: isRefreshingFirstPage ? 0.55 : 1,
                  transition: 'opacity 160ms ease',
                  pointerEvents: isRefreshingFirstPage ? 'none' : 'auto',
                }}
              >
                {sortedOptions.map((option) => {
                  const colorEmocional = obtenerColorEmocionalOrfeo(
                    option.eco,
                    option.transgresion,
                    option.katarsis
                  );
                  const versoCacheado = hasCachedVerso(option.poema_id, versosCache)
                    ? versosCache[option.poema_id]
                    : option.verso_aleatorio;

                  return (
                    <Box
                      key={option.poema_id}
                      onClick={() => {
                        if (option.enlace_poema) {
                          dispatch(setOpen(false));
                          router.push(option.enlace_poema);
                        }
                      }}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                        padding: '12px 16px',
                        borderBottom: '1px solid #e0e0e0',
                        cursor: 'pointer',
                        transition: 'background-color 140ms ease',
                        '&:hover': { backgroundColor: '#f8f6f0' },
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 2,
                          flex: '1 1 auto',
                          minWidth: 0,
                        }}
                      >
                        <Avatar
                          src={option.autor_imagen}
                          alt={option.autor_nombre}
                          sx={{ width: 40, height: 40, flexShrink: 0 }}
                        />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body1" className="font-serif truncate font-medium">
                            {option.titulo_poema}
                          </Typography>
                          <Typography variant="caption" className="text-gray-500 truncate block">
                            {option.autor_nombre}
                          </Typography>
                          <VersoAleatorioFila
                            poemaId={option.poema_id}
                            versoInicial={versoCacheado}
                          />
                        </Box>
                      </Box>

                      <Box
                        className="hidden md:flex items-center justify-end gap-1.5 flex-wrap max-w-[42%]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {option?.temas_clave?.length
                          ? option.temas_clave.slice(0, 3).map((el, index) => (
                              <TemaChip
                                key={`${option.poema_id}-${el}-${index}`}
                                tema={el}
                                index={index}
                                isSelected={selectedTemas.includes(el)}
                                onToggle={handleChipClick}
                              />
                            ))
                          : null}
                      </Box>

                      <Tooltip
                        title={`Eco: ${option.eco ?? '-'} | Transgresión: ${option.transgresion ?? '-'} | Katarsis: ${option.katarsis ?? '-'}`}
                        arrow
                      >
                        <Box
                          aria-label="Firma emocional del poema"
                          sx={{
                            display: { xs: 'none', md: 'flex' },
                            width: 34,
                            height: 34,
                            borderRadius: '10px',
                            flexShrink: 0,
                            backgroundColor: colorEmocional,
                            border: '1px solid rgba(0, 0, 0, 0.12)',
                            boxShadow: `0 0 0 2px #fff, 0 2px 8px ${colorEmocional}55`,
                          }}
                        />
                      </Tooltip>
                    </Box>
                  );
                })}

                {loading && page > 1 && (
                  <Box sx={{ p: 2, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1.5 }}>
                    <CircularProgress size={20} sx={{ color: '#D4AF37' }} />
                    <Typography variant="caption" className="text-gray-500 font-medium">
                      Cargando más poemas...
                    </Typography>
                  </Box>
                )}
              </Box>
            )}
          </Box>
        </Box>
      )}
    </div>
  );
}