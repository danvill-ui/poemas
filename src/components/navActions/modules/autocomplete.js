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
} from '@mui/material';
import useTermIcon from '@/components/setIcon';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useSelector, useDispatch } from 'react-redux';
import {
  PAGE_SIZE,
  setQuery,
  toggleTema,
  setOpen,
  setPage,
  setPreserveOpenOnNavigation,
  fetchPoemas,
} from '@/lib/store/searchSlice';
import { GraficoQuesitos } from '@/components/Poema/TarjetaPoemaEmocional';
import BtnComment from '@/components/Btn/BtnComment/BtnComment';

const API_BASE = process.env.NEXT_PUBLIC_ORFEOAPI_URL;
const DEBOUNCE_MS = 450;

function normalizeTexto(valor = '') {
  return String(valor)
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

function normalizeTemaKey(tema) {
  return String(tema ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function hasTemaSelected(selectedTemas, tema) {
  const target = normalizeTemaKey(tema);
  if (!target) return false;
  return (Array.isArray(selectedTemas) ? selectedTemas : []).some(
    (t) => normalizeTemaKey(t) === target
  );
}

function buildCriteriaKey(targetQuery, targetTemas) {
  const q = normalizeTexto(targetQuery);
  const temasKey = normalizeTemas(targetTemas)
    .map(normalizeTemaKey)
    .filter(Boolean)
    .join(',');
  return `${q}|${temasKey}`;
}

function poemaCumpleCriterios(poema, targetQuery, targetTemas) {
  if (!poema) return false;

  const palabras = normalizeTexto(targetQuery).split(/\s+/).filter(Boolean);
  const cumpleTexto =
    palabras.length === 0 ||
    palabras.every((palabra) => {
      const titulo = normalizeTexto(poema.titulo_poema ?? poema.titulo);
      const autor = normalizeTexto(poema.autor_nombre);
      const cuerpo = normalizeTexto(poema.texto_busqueda);
      return (
        titulo.includes(palabra) ||
        autor.includes(palabra) ||
        cuerpo.includes(palabra)
      );
    });

  const temasRequeridos = normalizeTemas(targetTemas)
    .map(normalizeTemaKey)
    .filter(Boolean);

  const rawTemas = Array.isArray(poema.temas_clave)
    ? poema.temas_clave
    : typeof poema.temas_clave === 'string'
      ? poema.temas_clave.split(',')
      : [];
  const temasPoema = rawTemas.map(normalizeTemaKey).filter(Boolean);

  const cumpleTemas =
    temasRequeridos.length === 0 ||
    temasRequeridos.every((tema) => temasPoema.some((t) => t.includes(tema)));

  return cumpleTexto && cumpleTemas;
}

function TemaChip({ tema, index, isSelected, onToggle, onArmSkip }) {
  const iconClass = useTermIcon(tema);

  return (
    <Chip
      data-keep-search-open="true"
      onPointerDown={(e) => {
        e.stopPropagation();
        onArmSkip?.();
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
      }}
      onClick={(e) => onToggle(e, tema)}
      icon={
        index === 0 ? (
          <span className={`${iconClass} text-lg !text-white`} />
        ) : undefined
      }
      onDelete={isSelected ? (e) => onToggle(e, tema) : undefined}
      deleteIcon={
        <span
          data-keep-search-open="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            onArmSkip?.();
          }}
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
          : index === 0
            ? '!bg-aegean !text-white'
            : 'bg-gray-100 text-onyx'
      }`}
      label={tema}
    />
  );
}

function VersoAleatorioFila({ poemaId, versoInicial }) {
  const [resultado, setResultado] = useState(() => ({
    poemaId,
    verso: versoInicial ?? null,
    cargando: versoInicial === undefined && Boolean(poemaId),
  }));

  useEffect(() => {
    if (!poemaId || versoInicial !== undefined || !API_BASE) return;

    const controller = new AbortController();

    fetch(`${API_BASE}/poema/${poemaId}/verso-aleatorio`, {
      method: 'GET',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) {
          setResultado({
            poemaId,
            verso: typeof data?.verso === 'string' ? data.verso : null,
            cargando: false,
          });
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && err?.name !== 'AbortError') {
          console.error(`Error cargando verso para poema ${poemaId}:`, err);
          setResultado({ poemaId, verso: null, cargando: false });
        }
      });

    return () => controller.abort();
  }, [poemaId, versoInicial]);

  const resultadoActual = resultado.poemaId === poemaId;
  const verso =
    versoInicial !== undefined
      ? versoInicial
      : resultadoActual
        ? resultado.verso
        : null;
  const cargando =
    versoInicial === undefined &&
    Boolean(poemaId) &&
    (!resultadoActual || resultado.cargando);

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
    poemasById,
    allIds,
    criteriaCache,
    globalTotalItems,
    totalCount,
    needsFetchForFilter,
    loading,
    error,
    open,
    preserveOpenOnNavigation,
    page,
    hasMore,
    sortBy,
    appliedQuery,
    appliedTemas,
    appliedPage,
  } = useSelector((state) => state.search);

  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const debounceRef = useRef(null);
  const isComposingRef = useRef(false);

  const keepOpenOnChipToggleRef = useRef(false);
  const ignoreOutsideCloseUntilRef = useRef(0);
  const skipNextOutsideCloseRef = useRef(false);
  const skipOutsideTimerRef = useRef(null);

  const poemaParam =
    params?.poema ?? params?.slug ?? params?.id ?? params?.poemaId ?? null;
  const poemaId = Array.isArray(poemaParam) ? poemaParam[0] : poemaParam;
  const routeKey = `${pathname || ''}::${poemaId || ''}`;
  const prevRouteKeyRef = useRef(routeKey);

  const activeSearchPromiseRef = useRef(null);
  const activePaginationPromiseRef = useRef(null);
  const inFlightSearchKeyRef = useRef(null);

  const armSkipOutsideClose = useCallback(() => {
    skipNextOutsideCloseRef.current = true;
    ignoreOutsideCloseUntilRef.current = Date.now() + 400;
    if (skipOutsideTimerRef.current) {
      clearTimeout(skipOutsideTimerRef.current);
    }
    skipOutsideTimerRef.current = setTimeout(() => {
      skipNextOutsideCloseRef.current = false;
      skipOutsideTimerRef.current = null;
    }, 400);
  }, []);

  useEffect(() => {
    return () => {
      if (skipOutsideTimerRef.current) {
        clearTimeout(skipOutsideTimerRef.current);
      }
    };
  }, []);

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

  const getNextPageForCriteria = useCallback(
    (targetQuery, targetTemas) => {
      const key = buildCriteriaKey(targetQuery, targetTemas);
      const meta = criteriaCache?.[key];
      if (!meta) return 1;
      return (meta.maxPage || 0) + 1;
    },
    [criteriaCache]
  );

    const cachedPoemas = useMemo(() => {
    if (Array.isArray(allIds) && allIds.length > 0 && poemasById) {
      return allIds.map((id) => poemasById[id]).filter(Boolean);
    }
    return Array.isArray(options) ? options : [];
  }, [allIds, poemasById, options]);

  const scheduleQuerySearch = useCallback(
    (nextQuery, nextTemas) => {
      abortQuerySearch();
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        if (isComposingRef.current) return;
        dispatch(setPage(1));
        scrollToTop();

        const matches = cachedPoemas.filter((p) =>
          poemaCumpleCriterios(p, nextQuery, nextTemas)
        );
        const key = buildCriteriaKey(nextQuery, nextTemas);
        const meta = criteriaCache?.[key];
        const canFetchMore = meta ? meta.hasMore !== false : true;

        if (matches.length < PAGE_SIZE && canFetchMore) {
          const nextPage = getNextPageForCriteria(nextQuery, nextTemas);
          startFetch(nextPage, nextQuery, nextTemas, { isPagination: nextPage > 1 });
        }
      }, DEBOUNCE_MS);
    },
    [
      abortQuerySearch,
      dispatch,
      scrollToTop,
      cachedPoemas,
      criteriaCache,
      getNextPageForCriteria,
      startFetch,
    ]
  );



  // Cierra al cambiar de ruta o entrar en un poema
useEffect(() => {
  if (prevRouteKeyRef.current !== routeKey) {
    prevRouteKeyRef.current = routeKey;
    if (!preserveOpenOnNavigation) {
      closeDropdown();
      inputRef.current?.blur();
    }
    dispatch(setPreserveOpenOnNavigation(false));
  }
}, [routeKey, preserveOpenOnNavigation, closeDropdown, dispatch]);


  useEffect(() => {
    return () => {
      abortQuerySearch();
    };
  }, [abortQuerySearch]);

  // Al abrir: no hacer fetch si ya hay poemas cargados para el criterio o si ya se cubrió
  useEffect(() => {
    if (!open || debounceRef.current || isComposingRef.current) return;
    if (inFlightSearchKeyRef.current || activePaginationPromiseRef.current) return;

    const currentCriteria = buildCriteriaKey(query, selectedTemas);
    const appliedCriteria = buildCriteriaKey(appliedQuery, appliedTemas);
    const cachedMeta = criteriaCache?.[currentCriteria];

    const pageAlreadyInCache = Array.isArray(cachedMeta?.pagesLoaded)
      ? cachedMeta.pagesLoaded.includes(page)
      : false;

    const sameCriteriaAlreadyApplied =
      currentCriteria === appliedCriteria && appliedPage >= page;

    const matchingCached = cachedPoemas.filter((p) =>
      poemaCumpleCriterios(p, query, selectedTemas)
    );

    const hasFilter = Boolean(query.trim()) || selectedTemas.length > 0;
    const canFetchMore = cachedMeta ? cachedMeta.hasMore !== false : true;

    // Si ya tenemos al menos PAGE_SIZE coincidencias (o no hay filtro y ya hay opciones), no pedir al abrir
    if (
      matchingCached.length >= PAGE_SIZE ||
      (!hasFilter && options.length > 0) ||
      pageAlreadyInCache ||
      sameCriteriaAlreadyApplied ||
      !canFetchMore
    ) {
      return;
    }

    // Si hay filtro y tenemos < PAGE_SIZE (incluyendo 0), pedir la siguiente página disponible
    if (matchingCached.length < PAGE_SIZE && canFetchMore) {
      const nextPage = getNextPageForCriteria(query, selectedTemas);
      startFetch(nextPage, query, selectedTemas, { isPagination: nextPage > 1 });
    }
  }, [
    open,
    page,
    query,
    selectedTemas,
    appliedQuery,
    appliedTemas,
    appliedPage,
    criteriaCache,
    cachedPoemas,
    options.length,
    getNextPageForCriteria,
    startFetch,
  ]);

  const handleChipClick = (e, el) => {
    e.stopPropagation();
    e.preventDefault();

    armSkipOutsideClose();
    keepOpenOnChipToggleRef.current = true;
    abortQuerySearch();

    const targetKey = normalizeTemaKey(el);
    const alreadySelected = hasTemaSelected(selectedTemas, el);
    const nuevosTemas = alreadySelected
      ? selectedTemas.filter((t) => normalizeTemaKey(t) !== targetKey)
      : [...selectedTemas, el];

    dispatch(toggleTema(el));
    dispatch(setPage(1));
    dispatch(setOpen(true));
    scrollToTop();

    const matches = cachedPoemas.filter((poema) =>
      poemaCumpleCriterios(poema, query, nuevosTemas)
    );
    const key = buildCriteriaKey(query, nuevosTemas);
    const meta = criteriaCache?.[key];
    const canFetchMore = meta ? meta.hasMore !== false : true;

    // Solo hace fetch si tras filtrar tenemos menos de PAGE_SIZE y el criterio no está agotado
    if (matches.length < PAGE_SIZE && canFetchMore) {
      const nextPage = getNextPageForCriteria(query, nuevosTemas);
      startFetch(nextPage, query, nuevosTemas, { isPagination: nextPage > 1 });
    }

    requestAnimationFrame(() => {
      keepOpenOnChipToggleRef.current = false;
    });
  };

  const handleScroll = (e) => {
    const { scrollTop, clientHeight, scrollHeight } = e.currentTarget;
    const distanceToBottom = scrollHeight - (scrollTop + clientHeight);
    const threshold = 40;

    if (
      distanceToBottom > threshold ||
      !hasMore ||
      loading ||
      error ||
      inFlightSearchKeyRef.current ||
      activePaginationPromiseRef.current ||
      options.length === 0
    ) {
      return;
    }

    const nextPage = getNextPageForCriteria(query, selectedTemas);
    dispatch(setPage(nextPage));
    startFetch(nextPage, query, selectedTemas, { isPagination: true });
  };

  const sortedOptions = useMemo(() => {
    const list = [...options];
    if (!sortBy) return list;
    return list.sort((a, b) => (b[sortBy] || 0) - (a[sortBy] || 0));
  }, [options, sortBy]);

  useEffect(() => {
    const handlePointerDownOutside = (event) => {
      if (
        keepOpenOnChipToggleRef.current ||
        skipNextOutsideCloseRef.current ||
        Date.now() < ignoreOutsideCloseUntilRef.current
      ) {
        return;
      }

      const container = containerRef.current;
      if (!container) return;

      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      const target = event.target;

      const isInsideContainer =
        path.includes(container) ||
        (target instanceof Node && container.contains(target));

      if (isInsideContainer) return;

      const isChipOrPopper =
        target?.closest?.('.MuiChip-root') ||
        target?.closest?.('.MuiChip-deleteIcon') ||
        target?.closest?.('[data-keep-search-open="true"]') ||
        target?.closest?.('.MuiTooltip-popper') ||
        target?.closest?.('.MuiPopper-root') ||
        path.some(
          (el) =>
            el?.classList?.contains?.('MuiChip-root') ||
            el?.classList?.contains?.('MuiChip-deleteIcon') ||
            el?.dataset?.keepSearchOpen === 'true'
        );

      if (isChipOrPopper) return;

      closeDropdown();
    };

    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () =>
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
  }, [closeDropdown]);

  const displayTotal = useMemo(() => {
    const key = buildCriteriaKey(query, selectedTemas);
    const metaTotal = criteriaCache?.[key]?.totalItems;
    if (typeof metaTotal === 'number') return Math.max(options.length, metaTotal);
    if (!query.trim() && selectedTemas.length === 0 && typeof globalTotalItems === 'number') {
      return Math.max(options.length, globalTotalItems);
    }
    return totalCount;
  }, [query, selectedTemas, criteriaCache, globalTotalItems, options.length, totalCount]);

  const isRefreshingFirstPage = loading && page === 1 && sortedOptions.length > 0;
  const isInitialLoadingFirstPage = loading && page === 1 && sortedOptions.length === 0;

  return (
    <div className="container w-full relative" ref={containerRef}>
      {selectedTemas.length > 0 && (
        <Box
          data-keep-search-open="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            armSkipOutsideClose();
          }}
          onMouseDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
          }}
          sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}
        >
          <Typography variant="caption" className="text-gray-500 font-medium">
            Temas activos:
          </Typography>
          {selectedTemas.map((tema) => (
            <Chip
              key={tema}
              data-keep-search-open="true"
              onPointerDown={(e) => {
                e.stopPropagation();
                armSkipOutsideClose();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
              }}
              onClick={(e) => handleChipClick(e, tema)}
              onDelete={(e) => handleChipClick(e, tema)}
              deleteIcon={
                <span
                  data-keep-search-open="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    armSkipOutsideClose();
                  }}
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
            const nextPage = getNextPageForCriteria(query, selectedTemas);
            startFetch(nextPage, query, selectedTemas, { isPagination: nextPage > 1 });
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
              '!font-sans text-onyx border-2 !border-gold rounded-full py-1 px-4 my-3 bg-white',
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
                      const matches = cachedPoemas.filter((poema) =>
                        poemaCumpleCriterios(poema, '', selectedTemas)
                      );
                      const key = buildCriteriaKey('', selectedTemas);
                      const canFetchMore = criteriaCache?.[key]?.hasMore !== false;
                      if (matches.length < PAGE_SIZE && canFetchMore) {
                        const nextPage = getNextPageForCriteria('', selectedTemas);
                        startFetch(nextPage, '', selectedTemas, {
                          isPagination: nextPage > 1,
                        });
                      }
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
              Poemas{' '}
              {selectedTemas.length > 0 &&
                `(${selectedTemas.length} tema${selectedTemas.length > 1 ? 's' : ''})`}
            </Typography>
            <Typography
              component="span"
              variant="caption"
              className="inline-flex items-center gap-1 font-bold text-gold bg-gold/10 px-2.5 py-1 rounded-full"
            >
              {loading ? <CircularProgress size={12} color="inherit" /> : options.length}
              {' / '}
              {loading ? <CircularProgress size={12} color="inherit" /> : displayTotal}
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
            {error && (
              <Box
                role="alert"
                sx={{
                  p: 2,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                  backgroundColor: '#fff7ed',
                  borderBottom: '1px solid #fed7aa',
                }}
              >
                <Typography variant="body2" className="text-onyx">
                  No se pudo cargar la búsqueda.
                </Typography>
                <button
                  type="button"
                  className="text-sm font-semibold text-gold hover:underline"
                  onClick={() => {
                    const nextPage = getNextPageForCriteria(query, selectedTemas);
                    startFetch(nextPage, query, selectedTemas, {
                      isPagination: nextPage > 1,
                    });
                  }}
                >
                  Reintentar
                </button>
              </Box>
            )}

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
            ) : sortedOptions.length === 0 && !loading && !error ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body2" className="text-gray-500">
                  No se encontraron poemas...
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
                  const totalLikes = Number(option?.total_likes) || 0;
                  const hasLikes = totalLikes > 0;

                  return (
                    <Box
                      key={option.poema_id}
                      onClick={() => {
                        if (!option.enlace_poema) return;

                        const targetPath = new URL(
                          option.enlace_poema,
                          window.location.href
                        ).pathname;

                        dispatch(setPreserveOpenOnNavigation(false));
                        closeDropdown();
                        inputRef.current?.blur();

                        if (targetPath !== pathname) {
                          router.push(option.enlace_poema);
                        }
                      }}
                      sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', md: 'row' },
                        alignItems: { xs: 'stretch', md: 'center' },
                        justifyContent: 'space-between',
                        gap: { xs: 1.5, md: 2 },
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
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography variant="body1" className="font-serif truncate font-medium">
                            {option.titulo_poema}
                          </Typography>
                          <Typography variant="caption" className="text-gray-500 truncate block">
                            {option.autor_nombre}
                          </Typography>
                          <VersoAleatorioFila
                            poemaId={option.poema_id}
                            versoInicial={option.verso_aleatorio}
                          />
                        </Box>
                      </Box>

                      <Box
                        className="hidden md:flex items-center justify-end gap-1.5 flex-wrap max-w-[38%]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {option?.temas_clave?.length
                          ? option.temas_clave.map((el, index) => (
                              <TemaChip
                                key={`${option.poema_id}-${el}-${index}`}
                                tema={el}
                                index={index}
                                isSelected={hasTemaSelected(selectedTemas, el)}
                                onToggle={handleChipClick}
                                onArmSkip={armSkipOutsideClose}
                              />
                            ))
                          : null}
                      </Box>

                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: { xs: 'flex-end', md: 'flex-start' },
                          gap: 1.5,
                          flexShrink: 0,
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span onClick={(e) => e.stopPropagation()}>
                          <BtnComment
                            poemaId={option.poema_id}
                            count={option?.total_comentarios ?? option?.comentarios_count}
                            href={`/poema/${option.poema_id}#comentarios`}
                            className="px-2 py-0.5 rounded-full text-xs"
                            onNavigate={() => {
                              dispatch(setPreserveOpenOnNavigation(false));
                              closeDropdown();
                              inputRef.current?.blur();
                            }}
                          />
                        </span>

                        <Tooltip
                          title={totalLikes === 1 ? '1 me gusta' : `${totalLikes} me gusta`}
                          arrow
                          enterDelay={120}
                          leaveDelay={100}
                          slotProps={{
                            popper: {
                              sx: { zIndex: (theme) => (theme?.zIndex?.modal ?? 1300) + 200 },
                            },
                          }}
                        >
                          <Box
                            component="span"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium select-none shrink-0 ${
                              hasLikes
                                ? 'bg-gold/15 text-onyx border border-gold/40'
                                : 'text-gray-500 border border-black/10'
                            }`}
                          >
                            <i
                              className={`${
                                hasLikes ? 'ph-fill text-gold' : 'ph text-gray-500'
                              } ph-thumbs-up text-sm shrink-0`}
                              aria-hidden="true"
                            />
                            <span className="tabular-nums font-semibold">{totalLikes}</span>
                          </Box>
                        </Tooltip>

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
                            className="inline-flex items-center shrink-0 "
                            onMouseDown={(e) => e.stopPropagation()}
                          >
                            <GraficoQuesitos
                              eco={option.eco}
                              transgresion={option.transgresion}
                              katarsis={option.katarsis}
                              size="xs"
                              mostrarLeyenda={false}
                            />
                          </span>
                        </Tooltip>
                      </Box>
                    </Box>
                  );
                })}

                {loading && page > 1 && (
                  <Box
                    sx={{
                      p: 2,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                      gap: 1.5,
                    }}
                  >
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