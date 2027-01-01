'use client';

import React, { useEffect, useRef } from 'react';
import { Button } from '@mui/material';
import { useSession } from 'next-auth/react';
import { useDispatch, useSelector } from 'react-redux';
import { hydratePoemLike, togglePoemLike } from '@/lib/store/like/likeSlice';

const BASE_CLASSES =
  'h-8 px-3 py-0 leading-none rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition select-none';

export default function LikeButton({
  poemaId,
  userId = null,
  initialLiked = false,
  initialCount = 0,
  showLabel = false,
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

  const hydratedRef = useRef(new Set());

  const effectiveUserId = userId ?? session?.user?.id ?? null;
  const numericUserId = Number(effectiveUserId);
  const hasValidUser = Number.isInteger(numericUserId) && numericUserId > 0;

  const sourceLiked =
    cachedSearch?.liked_by_user !== undefined
      ? Boolean(cachedSearch.liked_by_user)
      : Boolean(initialLiked);

  const sourceCount =
    cachedSearch?.total_likes !== undefined
      ? Number(cachedSearch.total_likes) || 0
      : Number(initialCount) || 0;

  useEffect(() => {
    if (!poemKey) return;
    if (entry !== undefined) return;
    if (hydratedRef.current.has(poemKey)) return;

    hydratedRef.current.add(poemKey);
    dispatch(
      hydratePoemLike({
        poemaId: poemKey,
        liked: sourceLiked,
        totalLikes: sourceCount,
      })
    );
  }, [dispatch, poemKey, entry, sourceLiked, sourceCount]);

  const liked = entry?.liked ?? sourceLiked;
  const count = entry?.totalLikes ?? sourceCount;
  const loading = Boolean(entry?.loading);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (!poemKey || loading) return;

    if (!hasValidUser) {
      onRequireAuth?.();
      return;
    }

    const action = await dispatch(
      togglePoemLike({ poemaId: poemKey, userId: numericUserId })
    );

    if (togglePoemLike.fulfilled.match(action)) {
      const nextLiked = Boolean(action.payload?.liked);
      const nextTotal =
        typeof action.payload?.totalLikes === 'number'
          ? action.payload.totalLikes
          : count;

      onChange?.({
        liked: nextLiked,
        total_likes: nextTotal,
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
        height: 32,
        px: 1.5,
        py: 0,
        lineHeight: 1,
        borderRadius: '8px',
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
      className={`${BASE_CLASSES} ${className}`}
    >
      <i
        className={`${liked ? 'ph-fill ph-heart' : 'ph ph-heart'} text-sm shrink-0`}
        style={{ color: liked ? 'var(--color-gold, #c59b27)' : 'currentColor' }}
        aria-hidden="true"
      />
      {showLabel && <span>Me gusta</span>}
      <span className="tabular-nums font-semibold shrink-0">{count}</span>
    </Button>
  );
}