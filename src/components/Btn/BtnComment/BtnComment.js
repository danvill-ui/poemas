'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import getPoemComments from '@/lib/store/comments/actions/getPoemComments';

const SCROLL_OFFSET_PX = -800; // negativo => sube por encima del elemento

const BASE_CLASSES =
  'h-8 px-3 py-0 leading-none rounded-lg border border-black/10 text-xs font-medium text-onyx inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-black/5 transition select-none';

function scrollToElementWithOffset(elementId, offsetPx = SCROLL_OFFSET_PX) {
  const el = document.getElementById(elementId);
  if (!el) return false;

  const targetY = el.getBoundingClientRect().top + window.scrollY + offsetPx;

  window.scrollTo({
    top: Math.max(0, targetY),
    behavior: 'smooth',
  });
  return true;
}

function toNonNegativeInt(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.trunc(num)) : null;
}

export default function BotonComentarios({
  poemaId,
  count = undefined,
  href = undefined,
  fetchOnMount = true,
  showLabel = false,
  className = '',
  totalComments = null,
  onNavigate,
}) {
  const dispatch = useDispatch();
  const poemKey = poemaId != null ? String(poemaId) : '';

  const reduxComments = useSelector(
    (state) => state.comments?.byPoemId?.[poemKey]
  );
  const reduxLoading = useSelector(
    (state) => state.comments?.loadingByPoemId?.[poemKey] ?? false
  );
  const searchTotal = useSelector(
    (state) => state.search?.poemasById?.[poemKey]?.total_comentarios
  );

  const explicitTotal =
    toNonNegativeInt(totalComments) ?? toNonNegativeInt(count);

  useEffect(() => {
    if (!poemKey || !fetchOnMount) return;
    if (Array.isArray(reduxComments) || reduxLoading) return;
    if (toNonNegativeInt(searchTotal) !== null || explicitTotal !== null) return;

    dispatch(getPoemComments(poemKey));
  }, [
    dispatch,
    poemKey,
    fetchOnMount,
    reduxComments,
    reduxLoading,
    searchTotal,
    explicitTotal,
  ]);

  if (!poemKey) return null;

  const displayedTotal = Array.isArray(reduxComments)
    ? reduxComments.length
    : (toNonNegativeInt(searchTotal) ?? explicitTotal ?? 0);

  const targetHref = href || `/poema/${poemKey}#comentarios`;

  const handleClick = (e) => {
    e.stopPropagation();
    onNavigate?.(e);

    if (typeof window === 'undefined' || e.defaultPrevented) return;

    const [targetPath, hashPart] = targetHref.split('#');
    const elementId = hashPart || 'comentarios';

    if (targetPath && window.location.pathname === targetPath) {
      if (scrollToElementWithOffset(elementId, SCROLL_OFFSET_PX)) {
        e.preventDefault();
        window.history.replaceState(null, '', `${targetPath}#${elementId}`);
      }
      return;
    }

    try {
      window.sessionStorage.setItem(
        'orfeo_scroll_offset',
        JSON.stringify({
          path: targetPath,
          id: elementId,
          offset: SCROLL_OFFSET_PX,
        })
      );
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  };

  return (
    <Link
      href={targetHref}
      onClick={handleClick}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
      aria-label={`Comentarios (${displayedTotal})`}
      className={`${BASE_CLASSES} ${className}`}
    >
      <i className="ph ph-chat-circle text-sm shrink-0" aria-hidden="true" />
      {showLabel && <span>Comentarios</span>}
      <span className="tabular-nums font-semibold shrink-0">
        {displayedTotal}
      </span>
    </Link>
  );
}