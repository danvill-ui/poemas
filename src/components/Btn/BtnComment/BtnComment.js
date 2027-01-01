'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import getPoemComments from '@/lib/store/comments/actions/getPoemComments';

const SCROLL_OFFSET_PX = -800; // negativo => sube por encima del elemento

function scrollToElementWithOffset(elementId, offsetPx = SCROLL_OFFSET_PX) {
  const el = document.getElementById(elementId);
  if (!el) return false;

  const targetY =
    el.getBoundingClientRect().top + window.scrollY + offsetPx;

  window.scrollTo({
    top: Math.max(0, targetY),
    behavior: 'smooth',
  });
  return true;
}

function toNonNegativeInt(value) {
  if (value === undefined || value === null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : null;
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

  useEffect(() => {
    if (!poemaId || !fetchOnMount) return;
    if (reduxComments !== undefined || reduxLoading) return;
    if (toNonNegativeInt(searchTotal) !== null) return;
    if (toNonNegativeInt(totalComments) !== null) return;
    if (toNonNegativeInt(count) !== null) return;

    dispatch(getPoemComments(poemaId));
  }, [
    dispatch,
    poemaId,
    fetchOnMount,
    reduxComments,
    reduxLoading,
    searchTotal,
    totalComments,
    count,
  ]);

  if (!poemaId) return null;

  const displayedTotal =
    (Array.isArray(reduxComments) ? reduxComments.length : null) ??
    toNonNegativeInt(searchTotal) ??
    toNonNegativeInt(totalComments) ??
    toNonNegativeInt(count) ??
    0;

  const targetHref = href || `/poema/${poemaId}#comentarios`;

  const handleClick = (e) => {
    onNavigate?.(e);

    if (typeof window === 'undefined') return;
    const [targetPath, hashPart] = targetHref.split('#');
    const elementId = hashPart || 'comentarios';

    if (targetPath && window.location.pathname === targetPath) {
      if (scrollToElementWithOffset(elementId, SCROLL_OFFSET_PX)) {
        e.preventDefault();
        window.history.replaceState(null, '', `${targetPath}#${elementId}`);
      }
    } else {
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
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black/10 text-xs font-medium text-onyx hover:bg-black/5 transition ${className}`}
    >
      <i className="ph ph-chat-circle text-base" aria-hidden="true" />
      {showLabel && <span>Comentarios</span>}
      <span className="tabular-nums font-semibold">{displayedTotal}</span>
    </Link>
  );
}