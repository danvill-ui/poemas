'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@mui/material';
import { useSession } from 'next-auth/react';
import { useDispatch } from 'react-redux';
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
    .replace(/\/+$/, '');
}

export default function LikeButton({
  poemaId,
  userId = null,
  initialLiked = false,
  initialCount = 0,
  showLabel = true,
  className = '',
  onChange,
  onRequireAuth,
}) {
  const { data: session } = useSession();
  const [liked, setLiked] = useState(Boolean(initialLiked));
  const [count, setCount] = useState(Number(initialCount) || 0);
  const [loading, setLoading] = useState(false);
  const dispatch = useDispatch();

  const effectiveUserId = userId ?? session?.user?.id ?? null;
  const numericUserId = Number(effectiveUserId);
  const hasValidUser = Number.isInteger(numericUserId) && numericUserId > 0;

  // Evita que un fetch viejo o una prop inicial pisen un toggle reciente
  const lastFetchedKeyRef = useRef('');
  const userToggledKeyRef = useRef('');

  // Sincroniza contador al cambiar de poema o prop inicial
  useEffect(() => {
    setCount(Number(initialCount) || 0);
  }, [poemaId, initialCount]);

  // Estado inicial de `liked`: una sola sincronización por (poemaId, userId)
  useEffect(() => {
    const key = `${poemaId ?? ''}:${hasValidUser ? numericUserId : 'anon'}`;

    if (!poemaId || !hasValidUser) {
      setLiked(false);
      lastFetchedKeyRef.current = '';
      return;
    }

    // Si el usuario ya hizo toggle en esta clave y el padre no cambió initialLiked, no pisar
    if (userToggledKeyRef.current !== key) {
      setLiked(Boolean(initialLiked));
    }

    if (lastFetchedKeyRef.current === key) return;
    lastFetchedKeyRef.current = key;

    let cancelled = false;
    const apiBase = getApiBaseUrl();

    fetch(`${apiBase}/poema/${poemaId}/like?userId=${numericUserId}`, {
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const serverLiked =
          typeof data.liked === 'boolean'
            ? data.liked
            : typeof data.liked_by_user === 'boolean'
              ? data.liked_by_user
              : null;

        if (serverLiked !== null && userToggledKeyRef.current !== key) {
          setLiked(serverLiked);
        }
        if (typeof data.total_likes === 'number') {
          setCount(data.total_likes);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [poemaId, numericUserId, hasValidUser, initialLiked]);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!poemaId || loading) return;

    if (!hasValidUser) {
      onRequireAuth?.();
      return;
    }

    const key = `${poemaId}:${numericUserId}`;
    userToggledKeyRef.current = key;

    const prevLiked = liked;
    const prevCount = count;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setLiked(nextLiked);
    setCount(nextCount);
    setLoading(true);

    try {
      const apiBase = getApiBaseUrl();
      const url = `${apiBase}/poema/${poemaId}/like`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId: numericUserId }),
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status}`);
      }

      const data = await res.json();
      const confirmedLiked =
        typeof data?.liked === 'boolean' ? data.liked : nextLiked;
      const confirmedCount =
        typeof data?.total_likes === 'number'
          ? data.total_likes
          : Number.isFinite(Number(data?.total_likes))
            ? Number(data.total_likes)
            : nextCount;

      setLiked(confirmedLiked);
      setCount(confirmedCount);
      onChange?.({ liked: confirmedLiked, total_likes: confirmedCount });

      const delta = confirmedCount - prevCount;
      if (delta !== 0) {
        dispatch(
          adjustTotalLikes({
            poema_id: poemaId,
            delta,
            likedByUser: confirmedLiked,
          })
        );
      }
    } catch (err) {
      userToggledKeyRef.current = '';
      setLiked(prevLiked);
      setCount(prevCount);
      console.error('Error al alternar me gusta:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      disableElevation
      onClick={handleClick}
      disabled={loading}
      aria-pressed={liked}
      aria-label={liked ? 'Quitar me gusta' : 'Me gusta'}
      sx={{
        textTransform: 'none',
        minWidth: 'auto',
        px: 1.5,
        py: 0.75,
        borderRadius: '8px',
        gap: 0.75,
        whiteSpace: 'nowrap',
        border: '1px solid',
        borderColor: liked ? 'var(--color-gold, #c59b27)' : 'rgba(0,0,0,0.12)',
        backgroundColor: liked ? 'rgba(197, 155, 39, 0.16)' : 'transparent',
        color: 'var(--color-onyx, #111)',
        '&:hover': {
          backgroundColor: liked
            ? 'rgba(197, 155, 39, 0.24)'
            : 'rgba(0,0,0,0.05)',
        },
      }}
      className={`inline-flex items-center gap-1.5 text-xs font-medium transition select-none shrink-0 ${className}`}
    >
      <i
        className={`${liked ? 'ph-fill' : 'ph'} ph-thumbs-up text-base shrink-0`}
        style={{ color: liked ? 'var(--color-gold, #c59b27)' : 'currentColor' }}
      />
      {showLabel && <span>Me gusta</span>}
      <span className="tabular-nums font-semibold shrink-0">{count}</span>
    </Button>
  );
}