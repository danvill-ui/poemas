'use client';

import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { hydrateWorkspace } from '@/lib/store/poem/poemSlice';

export function PoemProvider({
  children,
  workspace,
  poema,
  poeta,
  relacionados = [],
  color,
  puedeEditar = false,
  slug,
}) {
  const dispatch = useDispatch();
  const lastHydratedKeyRef = useRef(null);

  const effectiveWorkspace =
    workspace ??
    (poema
      ? {
          isNewDraft: false,
          commits: Array.isArray(poema?.commits) ? poema.commits : [],
          permissions: { puedeEditar },
          poem: {
            ...(poema?.poema || poema),
            id: poema?.poema?.id ?? poema?.id ?? null,
            title: poema?.poema?.titulo || 'Poema sin título',
            titulo: poema?.poema?.titulo || 'Poema sin título',
            autor_nombre: poeta?.nombre || poema?.poema?.autor_nombre || '',
            autor_id: poeta?.id ?? poema?.poema?.autor_id ?? null,
          },
        }
      : null);

  const poemId = effectiveWorkspace?.poem?.id ?? slug;
  const hydrationKey = `${poemId ?? ''}:${slug ?? ''}`;

  useEffect(() => {
    if (!effectiveWorkspace || lastHydratedKeyRef.current === hydrationKey) return;
    lastHydratedKeyRef.current = hydrationKey;

    dispatch(
      hydrateWorkspace({
        ...effectiveWorkspace,
        meta: {
          slug,
          poeta,
          relacionados,
          color,
          puedeEditar,
        },
      })
    );
  }, [
    dispatch,
    hydrationKey,
    effectiveWorkspace,
    poeta,
    relacionados,
    color,
    puedeEditar,
    slug,
  ]);

  return children;
}