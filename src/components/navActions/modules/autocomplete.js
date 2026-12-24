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
  InputAdornment,
  IconButton,
} from "@mui/material";
import useTermIcon from "@/components/setIcon";
import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSelector, useDispatch } from "react-redux";
import { setQuery, toggleTema, setOpen, setPage, fetchPoemas } from "@/lib/store/searchSlice";
import { GraficoQuesitos } from "@/components/Poema/TarjetaPoemaEmocional";
import { obtenerColorEmocionalOrfeo } from "@/utils/poemColor";

const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === "production"
    ? "https://apipoemas.onrender.com"
    : "http://localhost:4000")
).replace(/\/+$/, "");

const DEBOUNCE_MS = 450;

function normalizeTemas(temas) {
  return [...(Array.isArray(temas) ? temas : [])]
    .map((t) => String(t).trim())
    .filter(Boolean)
    .sort();
}

function buildCriteriaKey(targetQuery, targetTemas) {
  const q = (targetQuery ?? '').trim().toLowerCase();
  const temasKey = normalizeTemas(targetTemas).join(',');
  return `${q}|${temasKey}`;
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
  const [cargando, setCargando] = useState(versoInicial === undefined && Boolean(poemaId));

  useEffect(() => {
    if (!poemaId) return;
    if (versoInicial !== undefined) {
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
  const {
    query,
    selectedTemas,
    options,
    totalCount,
    loading,
    open,
    page,
    hasMore,
    sortBy,
    appliedQuery,
    appliedTemas,
    appliedPage,
  } = useSelector((state) => state.search);
  const router = useRouter();

  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const debounceRef = useRef(null);
  const isComposingRef = useRef(false);

  // Promesas separadas: búsquedas por palabra/tema vs. paginación por scroll
  const activeSearchPromiseRef = useRef(null);
  const activePaginationPromiseRef = useRef(null);
  const inFlightSearchKeyRef = useRef(null);

  const versosCacheRef = useRef({});
  const inFlightVersosRef = useRef(new Set());
  const [, setVersosVersion] = useState(0);

  const abortQuerySearch = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (activeSearchPromiseRef.current?.abort) {
      activeSearchPromiseRef.current.abort();
      activeSearchPromiseRef.current = null;
    }
    inFlightSearchKeyRef.current = null;
  }, []);

  const closeDropdown = useCallback(() => {
    // Cancela debounce y búsqueda por palabra pendiente, pero NO aborta activePaginationPromiseRef
    abortQuerySearch();
    dispatch(setOpen(false));
  }, [abortQuerySearch, dispatch]);

  const openDropdown = useCallback(() => {
    dispatch(setOpen(true));
  }, [dispatch]);

  const scrollToTop = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const startFetch = useCallback(
    (targetPage, targetQuery, targetTemas, { isPagination = false } = {}) => {
      const normalizedQuery = (targetQuery ?? '').trim();
      const temasList = normalizeTemas(targetTemas);
      const key = `${targetPage}|${buildCriteriaKey(normalizedQuery, temasList)}`;

      if (isPagination) {
        if (activePaginationPromiseRef.current) return;
      } else {
        if (inFlightSearchKeyRef.current === key) return;
        if (activeSearchPromiseRef.current?.abort) {
          activeSearchPromiseRef.current.abort();
        }
        inFlightSearchKeyRef.current = key;
      }

      const promise = dispatch(
        fetchPoemas({ page: targetPage, query: normalizedQuery, temas: temasList })
      );

      if (isPagination) {
        activePaginationPromiseRef.current = promise;
      } else {
        activeSearchPromiseRef.current = promise;
      }

      promise.finally?.(() => {
        if (isPagination) {
          if (activePaginationPromiseRef.current === promise) {
            activePaginationPromiseRef.current = null;
          }
        } else if (activeSearchPromiseRef.current === promise) {
          activeSearchPromiseRef.current = null;
          if (inFlightSearchKeyRef.current === key) {
            inFlightSearchKeyRef.current = null;
          }
        }
      });
    },
    [dispatch]
  );

  const scheduleQuerySearch = useCallback(
    (nextQuery, nextTemas) => {
      abortQuerySearch();
      debounceRef.current = setTimeout(() => {
        if (isComposingRef.current) return;
        dispatch(setPage(1));
        scrollToTop();
        startFetch(1, nextQuery, nextTemas, { isPagination: false });
      }, DEBOUNCE_MS);
    },
    [abortQuerySearch, dispatch, scrollToTop, startFetch]
  );

  // Al desmontar, aborta búsqueda por palabra/debounce (deja intacta paginación si está en vuelo)
  useEffect(() => {
    return () => {
      abortQuerySearch();
    };
  }, [abortQuerySearch]);

  // Al abrir: solo busca si Redux no tiene ya resultados para (query, selectedTemas, page)
  useEffect(() => {
    if (!open) return;

    const currentCriteria = buildCriteriaKey(query, selectedTemas);
    const appliedCriteria = buildCriteriaKey(appliedQuery, appliedTemas);
    const hasMatchingResults =
      options.length > 0 &&
      currentCriteria === appliedCriteria &&
      appliedPage >= page;

    if (hasMatchingResults || inFlightSearchKeyRef.current || activePaginationPromiseRef.current) {
      return;
    }

    startFetch(page, query, selectedTemas, { isPagination: false });
  }, [
    open,
    page,
    query,
    selectedTemas,
    appliedQuery,
    appliedTemas,
    appliedPage,
    options.length,
    startFetch,
  ]);

  // Carga de versos aleatorios en lote sin re-disparar por `versosCache`
  useEffect(() => {
    if (!Array.isArray(options) || options.length === 0) return;

    const pendientes = options
      .map((opt) => opt?.poema_id)
      .filter(
        (id) =>
          id &&
          !Object.prototype.hasOwnProperty.call(versosCacheRef.current, id) &&
          !inFlightVersosRef.current.has(id)
      );

    if (pendientes.length === 0) return;

    pendientes.forEach((id) => inFlightVersosRef.current.add(id));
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
        } finally {
          inFlightVersosRef.current.delete(id);
        }
      })
    ).then((entradas) => {
      if (controller.signal.aborted) return;

      let changed = false;
      for (const [id, verso] of entradas) {
        if (verso !== undefined && versosCacheRef.current[id] !== verso) {
          versosCacheRef.current[id] = verso;
          changed = true;
        }
      }
      if (changed) {
        setVersosVersion((v) => v + 1);
      }
    });

    return () => {
      controller.abort();
      pendientes.forEach((id) => inFlightVersosRef.current.delete(id));
    };
  }, [options]);

  const handleChipClick = (e, el) => {
    e.stopPropagation();
    e.preventDefault();

    abortQuerySearch();

    const nuevosTemas = selectedTemas.includes(el)
      ? selectedTemas.filter((t) => t !== el)
      : [...selectedTemas, el];

    dispatch(toggleTema(el));
    dispatch(setPage(1));
    openDropdown();
    scrollToTop();

    startFetch(1, query, nuevosTemas, { isPagination: false });
  };

  const handleScroll = (e) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    const distanceToBottom = scrollHeight - (scrollTop + clientHeight);
    const threshold = 40;

    if (
      distanceToBottom > threshold ||
      !hasMore ||
      loading ||
      inFlightSearchKeyRef.current ||
      activePaginationPromiseRef.current ||
      options.length === 0
    ) {
      return;
    }

    const nextPage = page + 1;
    dispatch(setPage(nextPage));
    startFetch(nextPage, query, selectedTemas, { isPagination: true });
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

      closeDropdown();
    };

    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [closeDropdown]);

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
          openDropdown();
          scheduleQuerySearch(val, selectedTemas);
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={(e) => {
          isComposingRef.current = false;
          const val = e.target.value;
          dispatch(setQuery(val));
          openDropdown();
          scheduleQuerySearch(val, selectedTemas);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            abortQuerySearch();
            dispatch(setPage(1));
            openDropdown();
            scrollToTop();
            startFetch(1, query, selectedTemas, { isPagination: false });
          } else if (e.key === 'Escape') {
            closeDropdown();
          }
        }}
        onFocus={() => {
          openDropdown();
        }}
        fullWidth
        slotProps={{
          input: {
            className:
              "!font-sans text-onyx border-2 !border-gold rounded-full py-1 px-4 my-3 bg-white",
            endAdornment: query ? (
              <InputAdornment position="end">
                <IconButton
                  type="button"
                  size="small"
                  aria-label="Borrar búsqueda"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    abortQuerySearch();
                    dispatch(setQuery(''));
                    dispatch(setPage(1));
                    scrollToTop();

                    if (selectedTemas.length > 0) {
                      openDropdown();
                      startFetch(1, '', selectedTemas, { isPagination: false });
                    } else {
                      closeDropdown();
                    }

                    inputRef.current?.focus();
                  }}
                  sx={{ color: 'text.secondary' }}
                >
                  <span className="ph ph-x text-base" />
                </IconButton>
              </InputAdornment>
            ) : null,
          },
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
                  const tieneCache = Object.prototype.hasOwnProperty.call(
                    versosCacheRef.current,
                    option.poema_id
                  );
                  const versoCacheado = tieneCache
                    ? versosCacheRef.current[option.poema_id]
                    : option.verso_aleatorio;

                  return (
                    <Box
                      key={option.poema_id}
                      onClick={() => {
                        if (option.enlace_poema) {
                          closeDropdown();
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
                        className="hidden md:flex items-center justify-end gap-1.5 flex-wrap max-w-[46%]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {option?.temas_clave?.length
                          ? option.temas_clave.map((el, index) => (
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
  title={
    <div className="p-1">
      <GraficoQuesitos
        eco={option.eco}
        transgresion={option.transgresion}
        katarsis={option.katarsis}
        visible={true}
        size="md"
        mostrarLeyenda={true}
      />
    </div>
  }
  arrow
  enterDelay={120}
  leaveDelay={100}
  slotProps={{
    tooltip: {
      sx: {
        bgcolor: 'rgba(255, 255, 255, 0.96)',
        color: '#111827',
        border: '1px solid rgba(0, 0, 0, 0.12)',
        boxShadow: 3,
        maxWidth: 'none',
      },
    },
    arrow: {
      sx: {
        color: 'rgba(255, 255, 255, 0.96)',
      },
    },
    popper: {
      sx: { zIndex: (theme) => (theme?.zIndex?.modal ?? 1300) + 200 },
    },
  }}
>
                        <span
    className="inline-flex items-center shrink-0"
    onMouseDown={(e) => e.stopPropagation()} // evita que el Autocomplete capture el foco/cierre
  >

                            <GraficoQuesitos eco={option.eco} transgresion={option.transgresion} katarsis={option.katarsis} size={'xs'} mostrarLeyenda={false}/>

  </span>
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