"use client";

import { createContext, useContext, useMemo, useState } from "react";

const PoemContext = createContext(null);

export function PoemProvider({
  children,
  poema,
  poeta,
  relacionados,
  color,
  puedeEditar,
  usuario,
  slug,
}) {
  const [totalComentarios, setTotalComentarios] = useState(
    Number(poema?.poema?.total_comentarios ?? poema?.total_comentarios ?? 0)
  );

  console.log('poema primero',poema)

  const value = useMemo(
    () => ({
      poema,
      poeta,
      relacionados,
      color,
      puedeEditar,
      usuario,
      slug,
      totalComentarios,
      setTotalComentarios,
      adjustTotalComentarios: (delta) =>
        setTotalComentarios((prev) => Math.max(0, prev + delta)),
    }),
    [poema, poeta, relacionados, color, puedeEditar, usuario, slug, totalComentarios]
  );

  return <PoemContext.Provider value={value}>{children}</PoemContext.Provider>;
}

export function usePoem() {
  const ctx = useContext(PoemContext);
  if (!ctx) {
    throw new Error("usePoem debe usarse dentro de <PoemProvider>");
  }
  return ctx;
}

export function usePoemOptional() {
  return useContext(PoemContext);
}