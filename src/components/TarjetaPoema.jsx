"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import obtenerColorEmocionalPersonalizado from "@/components/functions/poemColor";
import PoemChips from "@/components/PoemChips";

const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === "production"
    ? "https://apipoemas.onrender.com"
    : "http://localhost:4000")
).replace(/\/+$/, "");

function crearSlugTitulo(titulo) {
  const limpio = (titulo || "poema").trim().replace(/\s+/g, "-");
  return limpio || "poema";
}

export default function TarjetaPoema({ poema, nocache = false }) {
  const poemaId = poema?.id;
  const [verso, setVerso] = useState(poema?.verso_aleatorio ?? null);
  const [cargandoVerso, setCargandoVerso] = useState(Boolean(poemaId && !poema?.verso_aleatorio));


  console.log('poema', poema)
  useEffect(() => {
    if (!poemaId) return;

    const controller = new AbortController();
    const query = nocache ? "?nocache=1" : "";

    setCargandoVerso(true);

    fetch(`${API_BASE}/poema/${poemaId}/verso-aleatorio${query}`, {
      method: "GET",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.verso === "string") {
          setVerso(data.verso);
        }
      })
      .catch((err) => {
     
        if (err?.name !== "AbortError") {
          console.error(`Error cargando verso para poema ${poemaId}:`, err);
        }
      })
      .finally(() => {
      
        if (!controller.signal.aborted) {
          setCargandoVerso(false);
        }
      });

    return () => controller.abort();
  }, [poemaId, nocache]);

  const colorPoema = obtenerColorEmocionalPersonalizado(
    poema?.eco,
    poema?.transgresion,
    poema?.katarsis
  );
  const slugTitulo = crearSlugTitulo(poema?.titulo);
  const tooltipTexto = `eco: ${poema?.eco ?? "-"} | transgresión: ${poema?.transgresion ?? "-"} | katarsis: ${poema?.katarsis ?? "-"}`;

  return (
    <li className="border border-gold/30 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-gold/5 flex flex-col items-center text-center p-4 flex-shrink-0 sm:flex-shrink w-[40vw] sm:w-auto snap-start relative">
      <Link
        href={`/poema/${slugTitulo}-${poemaId}`}
        className="w-full flex flex-col items-center"
      >
        <div
          title={tooltipTexto}
          aria-label={tooltipTexto}
          className="w-12 h-12 rounded-full shadow-inner my-2 border border-gold/40 flex-shrink-0"
          style={{ backgroundColor: colorPoema }}
        />

        <h3 className="font-bold text-onyx font-serif text-sm sm:text-base line-clamp-2 my-2">
          {poema?.titulo || "Sin título"}
        </h3>

        <p className="my-2 text-xs text-onyx/70 mb-2 italic min-h-[2.5rem] flex items-center justify-center">
          {cargandoVerso ? "Cargando verso..." : verso || ""}
        </p>

        <PoemChips temas={poema?.temas_clave} />
      </Link>
    </li>
  );
}