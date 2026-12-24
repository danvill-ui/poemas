"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { obtenerColorEmocionalOrfeo } from "@/components/Poema/TarjetaPoemaEmocional";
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
  const [cargandoVerso, setCargandoVerso] = useState(
    Boolean(poemaId && !poema?.verso_aleatorio)
  );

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

  console.log('poema -',poema)

  const colorPoema = obtenerColorEmocionalOrfeo(
    poema?.eco,
    poema?.transgresion,
    poema?.katarsis
  );

  console.log('colorPoema en tarjeta ',colorPoema)
  const slugTitulo = crearSlugTitulo(poema?.titulo);
  const tooltipTexto = `eco: ${poema?.eco ?? "-"} | transgresión: ${poema?.transgresion ?? "-"} | katarsis: ${poema?.katarsis ?? "-"}`;

  return (
    <li className="border border-gold/30 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-gold/5 flex flex-col items-center text-center p-3 sm:p-4 flex-shrink-0 sm:flex-shrink w-[44vw] max-w-[190px] sm:max-w-none sm:w-auto h-[220px] sm:h-auto snap-start relative overflow-hidden">
      <Link
        href={`/poema/${slugTitulo}-${poemaId}`}
        className="w-full h-full flex flex-col items-center justify-between gap-1.5 sm:gap-2"
      >
        <div className="w-full flex flex-col items-center min-h-0">
          <div
            title={tooltipTexto}
            aria-label={tooltipTexto}
            className="w-9 h-9 sm:w-12 sm:h-12 rounded-full shadow-inner my-1 sm:my-2 border border-gold/40 flex-shrink-0"
            style={{ backgroundColor: colorPoema }}
          />

          <h3 className="font-bold text-onyx font-serif text-xs sm:text-base line-clamp-2 leading-snug mt-1">
            {poema?.titulo || "Sin título"}
          </h3>

          <p className="mt-1 text-[11px] sm:text-xs text-onyx/70 italic line-clamp-2 sm:line-clamp-3 leading-tight">
            {cargandoVerso ? "Cargando verso..." : verso || ""}
          </p>
        </div>

        <div className="w-full max-h-[2.6rem] sm:max-h-none overflow-hidden flex justify-center">
          <PoemChips temas={poema?.temas_clave} />
        </div>
      </Link>
    </li>
  );
}