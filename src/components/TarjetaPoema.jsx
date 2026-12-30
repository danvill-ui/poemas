"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PoemChips from "@/components/PoemChips";
import { GraficoQuesitos } from "@/components/Poema/TarjetaPoemaEmocional";
import { Tooltip, Button } from "@mui/material";
import LikeButton from "./Btn/BtnLike/BtnLike";
import { useSession } from "next-auth/react";

function getApiBaseUrl() {
  const raw = process.env.NEXT_PUBLIC_ORFEOAPI_URL;
  if (!raw) return "";
  return String(raw).trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
}

function crearSlugTitulo(titulo) {
  const limpio = (titulo || "poema").trim().replace(/\s+/g, "-");
  return limpio || "poema";
}

export default function TarjetaPoema({ poema, nocache = false }) {
  const { data: session } = useSession();

  const userId = session?.user?.id ?? null;
  const poemaId = poema?.id || poema?.poema_id;
  const versoInicial = poema?.verso_aleatorio ?? null;

  const [versoState, setVersoState] = useState({
    poemaId: versoInicial ? poemaId : null,
    texto: versoInicial,
  });
  const [loadingState, setLoadingState] = useState({
    poemaId: null,
    active: false,
  });

  useEffect(() => {
    if (!poemaId) return;

    const apiBase = getApiBaseUrl();
    if (!apiBase) return;

    const controller = new AbortController();
    const query = nocache ? "?nocache=1" : "";

    const timerId = window.setTimeout(() => {
      if (!controller.signal.aborted) {
        setLoadingState({ poemaId, active: true });
      }
    }, 0);

    fetch(`${apiBase}/poema/${poemaId}/verso-aleatorio${query}`, {
      method: "GET",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data && typeof data.verso === "string") {
          setVersoState({ poemaId, texto: data.verso });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error(`Error cargando verso para poema ${poemaId}:`, err);
        }
      })
      .finally(() => {
        window.clearTimeout(timerId);
        if (!controller.signal.aborted) {
          setLoadingState((prev) =>
            prev.poemaId === poemaId ? { poemaId, active: false } : prev
          );
        }
      });

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [poemaId, nocache]);

  const slugTitulo = crearSlugTitulo(poema?.titulo);
  const versoVisible =
    versoState.poemaId === poemaId ? versoState.texto : versoInicial;
  const cargandoVerso =
    Boolean(poemaId) &&
    loadingState.poemaId === poemaId &&
    loadingState.active;

  return (
    <li className="border border-gold/30 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-gold/5 flex flex-col items-center text-center w-full sm:w-auto sm:max-w-none min-h-[220px] h-auto snap-start relative overflow-hidden">
      <Link
        href={`/poema/${poemaId}`}
        className="w-full flex-1 flex flex-col items-center justify-between gap-2 p-3 sm:p-4"
      >
        <div className="w-full flex flex-col items-center min-h-0">
          <Tooltip
            title={
              <div className="p-1">
                <GraficoQuesitos
                  eco={poema?.eco}
                  transgresion={poema?.transgresion}
                  katarsis={poema?.katarsis}
                  visible={true}
                  size="md"
                  mostrarLeyenda={true}
                />
              </div>
            }
            arrow
            enterDelay={120}
            leaveDelay={100}
            slotProps={{
              tooltip: {
                sx: {
                  bgcolor: "rgba(255, 255, 255, 0.96)",
                  color: "#111827",
                  border: "1px solid rgba(0, 0, 0, 0.12)",
                  boxShadow: 3,
                  maxWidth: "none",
                },
              },
              arrow: {
                sx: {
                  color: "rgba(255, 255, 255, 0.96)",
                },
              },
              popper: {
                sx: { zIndex: (theme) => (theme?.zIndex?.modal ?? 1300) + 200 },
              },
            }}
          >
            <span>
              <GraficoQuesitos
                eco={poema?.eco}
                transgresion={poema?.transgresion}
                katarsis={poema?.katarsis}
                size="sm"
                mostrarLeyenda={false}
              />
            </span>
          </Tooltip>

          <h3 className="font-bold text-onyx font-serif text-sm sm:text-base line-clamp-2 leading-snug mt-1">
            {poema?.titulo || poema?.titulo_poema || "Sin título"}
          </h3>
          {poema?.autor_nombre ? (
            <p className="text-xs sm:text-sm text-onyx/75">{poema?.autor_nombre}</p>
          ) : null}

          <p className="mt-1 text-xs text-onyx/70 italic line-clamp-2 sm:line-clamp-3 leading-tight">
            {cargandoVerso ? "Cargando verso..." : versoVisible || ""}
          </p>
        </div>

        <div className="w-full flex flex-wrap justify-center gap-1 pt-1">
          <PoemChips temas={poema?.temas_clave} />
        </div>
      </Link>

      <footer className="w-full bg-white px-3 py-2.5 border-t border-black/5 flex items-center justify-between">
        <LikeButton
          poemaId={poemaId}
          userId={userId}
          initialLiked={Boolean(poema?.liked_by_user)}
          initialCount={Number(poema?.total_likes) || 0}
          showLabel={false}
        />
        <Button size="small" sx={{ minWidth: "auto" }}>
          <i className="ph ph-chat-circle text-lg" />
        </Button>
      </footer>
    </li>
  );
}