'use client';

import React, { useEffect, useState } from 'react';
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
  const dispatch=useDispatch();

  const effectiveUserId = userId ?? session?.user?.id ?? null;

  useEffect(() => {
    setLiked(Boolean(initialLiked));
    setCount(Number(initialCount) || 0);
  }, [poemaId, initialLiked, initialCount]);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!poemaId || loading) return;

    const numericUserId = Number(effectiveUserId);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
      onRequireAuth?.();
      return;
    }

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
        body: JSON.stringify({ userId: numericUserId }),
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status}`);
      }

      const data = await res.json();
      const confirmedLiked = Boolean(data?.liked);
      const confirmedCount =
        typeof data?.total_likes === 'number' ? data.total_likes : nextCount;

      setLiked(confirmedLiked);
      setCount(confirmedCount);
      onChange?.({ liked: confirmedLiked, total_likes: confirmedCount });
      const delta = confirmedCount - prevCount;
      if (delta === 1 || delta === -1) {
        dispatch(
          adjustTotalLikes({
            poema_id: poemaId,
            delta,
            likedByUser: confirmedLiked,
          })
        );
      }
    } catch (err) {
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
      }}
      className={`inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition select-none whitespace-nowrap shrink-0 ${
        liked
          ? 'border-gold bg-gold/15 text-onyx'
          : 'border-black/10 text-onyx hover:bg-black/5'
      } ${className}`}
    >
      <i
        className={`${liked ? 'ph-fill' : 'ph'} ph-thumbs-up text-base shrink-0 ${
          liked ? 'text-gold' : ''
        }`}
      />
      {showLabel && <span>Me gusta</span>}
      <span className="tabular-nums font-semibold shrink-0">{count}</span>
    </Button>
  );
}