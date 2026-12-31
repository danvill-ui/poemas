'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const FALLBACK_API_URL = 'https://apipoemas.onrender.com';
const SCROLL_OFFSET_PX = -800; // negativo => sube por encima del elemento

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
  const parsedProviderTotal = Number(totalComments);
  const hasProviderTotal =
    totalComments !== undefined &&
    totalComments !== null &&
    Number.isFinite(parsedProviderTotal);
  const providerTotal = hasProviderTotal ? Math.max(0, parsedProviderTotal) : 0;

  const hasExplicitCount = count !== undefined && count !== null;
  const parsedExplicit = Number(count);
  const initialCount =
    hasExplicitCount && Number.isFinite(parsedExplicit)
      ? Math.max(0, parsedExplicit)
      : 0;

  const [total, setTotal] = useState(
    hasProviderTotal ? providerTotal : initialCount
  );

  useEffect(() => {
    if (hasProviderTotal) {
      setTotal(providerTotal);
      return;
    }
    if (hasExplicitCount) {
      setTotal(initialCount);
      return;
    }
    if (!poemaId || !fetchOnMount) return;

    const apiBase = getApiBaseUrl();
    if (!apiBase) return;

    const controller = new AbortController();

    fetch(`${apiBase}/poema/${poemaId}/comentarios`, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted || !data) return;
        const rawTotal =
          data.total ??
          data.total_comentarios ??
          (Array.isArray(data.comentarios) ? data.comentarios.length : 0);
        const parsed = Number(rawTotal);
        setTotal(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error(`Error cargando comentarios para poema ${poemaId}:`, err);
        }
      });

    return () => controller.abort();
  }, [
    poemaId,
    hasProviderTotal,
    providerTotal,
    hasExplicitCount,
    initialCount,
    fetchOnMount,
  ]);

  if (!poemaId) return null;

  const displayedTotal = hasProviderTotal ? providerTotal : total;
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
          JSON.stringify({ path: targetPath, id: elementId, offset: SCROLL_OFFSET_PX })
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