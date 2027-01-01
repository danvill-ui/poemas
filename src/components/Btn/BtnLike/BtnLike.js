'use client';

import React, { useEffect } from 'react';
import { Button } from '@mui/material';
import { useSession } from 'next-auth/react';
import { useDispatch, useSelector } from 'react-redux';
import { hydratePoemLike, togglePoemLike } from '@/lib/store/like/likeSlice';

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
  const dispatch = useDispatch();

  const poemKey = poemaId != null ? String(poemaId) : '';
  const entry = useSelector((state) => state.likes?.byPoemId?.[poemKey]);
  const cachedSearch = useSelector(
    (state) => state.search?.poemasById?.[poemKey]
  );

  const effectiveUserId = userId ?? session?.user?.id ?? null;
  const numericUserId = Number(effectiveUserId);
  const hasValidUser = Number.isInteger(numericUserId) && numericUserId > 0;

  useEffect(() => {
    if (!poemKey) return;
    if (entry !== undefined) return;

    dispatch(
      hydratePoemLike({
        poemaId: poemKey,
        liked: cachedSearch?.liked_by_user ?? initialLiked,
        totalLikes: cachedSearch?.total_likes ?? initialCount,
      })
    );
  }, [
    dispatch,
    poemKey,
    entry,
    cachedSearch?.liked_by_user,
    cachedSearch?.total_likes,
    initialLiked,
    initialCount,
  ]);

  const liked = entry?.liked ?? Boolean(cachedSearch?.liked_by_user ?? initialLiked);
  const count =
    entry?.totalLikes ??
    (Number(cachedSearch?.total_likes ?? initialCount) || 0);
  const loading = Boolean(entry?.loading);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!poemaId || loading) return;

    if (!hasValidUser) {
      onRequireAuth?.();
      return;
    }

    const action = await dispatch(
      togglePoemLike({ poemaId, userId: numericUserId })
    );

    if (togglePoemLike.fulfilled.match(action)) {
      onChange?.({
        liked: action.payload.liked,
        total_likes: action.payload.totalLikes,
      });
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
        className={`${liked ? 'ph-heart ph-fill' : 'ph ph-heart '} text-base shrink-0`}
        style={{ color: liked ? 'var(--color-gold, #c59b27)' : 'currentColor' }}
      />
      {showLabel && <span>Me gusta</span>}
      <span className="tabular-nums font-semibold shrink-0">{count}</span>
    </Button>
  );
}