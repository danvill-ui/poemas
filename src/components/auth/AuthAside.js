"use client";

import { useSession } from "next-auth/react";
import { Drawer, useMediaQuery, useTheme } from "@mui/material";
import Link from "next/link";
import { useEffect, useState } from "react";

const FALLBACK_API_URL = "https://apipoemas.onrender.com";

function normalizeApiUrl(raw) {
  if (!raw || typeof raw !== "string") return FALLBACK_API_URL;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().replace(/\/+$/, "");
    }
  } catch {
    // Si el entorno inyecta algo no parseable o enmascarado en build, usar fallback
  }
  return FALLBACK_API_URL;
}

function getApiUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return normalizeApiUrl(raw);
}

const DRAWER_WIDTH = 288; // w-72
const PEEK_PX = 10;
const MOBILE_PEEK_PX = 44;

function getAutorId(autor) {
  if (!autor) return null;
  if (typeof autor === "string" || typeof autor === "number") return autor;
  return autor.id ?? autor.autor_id ?? autor.id_autor ?? null;
}

export default function AuthAside() {
  const { data: session } = useSession();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [open, setOpen] = useState(false);
  const [poeta, setPoeta] = useState(null);
  const [listPoemas, setListPoemas] = useState([]);
  const [loadingPoemas, setLoadingPoemas] = useState(false);
  const [errorPoemas, setErrorPoemas] = useState(null);
  const [imgError, setImgError] = useState(false);

  const autor = session?.user?.autor;
  const autorId = getAutorId(autor);

  useEffect(() => {
    if (!open || !autorId) return;

    const controller = new AbortController();
    const apiUrl = getApiUrl();

    async function fetchDatosAutor() {
      setLoadingPoemas(true);
      setErrorPoemas(null);

      const urlPoeta = `${apiUrl}/poeta/${autorId}`;
      const urlPoemas = `${apiUrl}/poeta/${autorId}/poemas`;

      try {
        const [resPoeta, resPoemas] = await Promise.all([
          fetch(urlPoeta, { method: "GET", signal: controller.signal }),
          fetch(urlPoemas, { method: "GET", signal: controller.signal }),
        ]);

        if (!resPoeta.ok) {
          throw new Error(`HTTP poeta ${resPoeta.status}`);
        }

        const dataPoeta = await resPoeta.json();
        setPoeta(dataPoeta || null);
        setImgError(false);

        if (resPoemas.status === 404) {
          setListPoemas([]);
        } else if (!resPoemas.ok) {
          throw new Error(`HTTP poemas ${resPoemas.status}`);
        } else {
          const dataPoemas = await resPoemas.json();
          setListPoemas(Array.isArray(dataPoemas) ? dataPoemas : []);
        }
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Error cargando datos del autor:", err);
          setErrorPoemas("No se pudieron cargar tus datos o poemas.");
        }
      } finally {
        setLoadingPoemas(false);
      }
    }

    fetchDatosAutor();
    return () => controller.abort();
  }, [open, autorId]);

  if (!autorId) {
    return null;
  }

  const nombreAutor = poeta?.nombre || session?.user?.name || "Autor";
  const imagenAutor = !imgError ? poeta?.imagen_url || session?.user?.image || null : null;

  const mobilePaperSx = {
    position: "fixed",
    left: 0,
    right: 0,
    top: "auto",
    bottom: 0,
    width: "100%",
    maxWidth: "100vw",
    height: "auto",
    maxHeight: "82dvh",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    border: "1px solid rgba(212, 175, 55, 0.35)",
    borderBottom: "none",
    overflow: "visible",
    zIndex: 1300,
    transform: open
      ? "translate3d(0, 0, 0)"
      : `translate3d(0, calc(100% - ${MOBILE_PEEK_PX}px), 0)`,
    boxShadow: open
      ? "0 -12px 32px rgba(0, 0, 0, 0.24)"
      : "0 -4px 16px rgba(0, 0, 0, 0.22)",
    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease",
  };

  const desktopPaperSx = {
    position: "fixed",
    left: 0,
    right: "auto",
    bottom: "auto",
    top: "50%",
    width: DRAWER_WIDTH,
    height: "auto",
    maxHeight: "85dvh",
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
    border: "1px solid rgba(212, 175, 55, 0.35)",
    borderLeft: "none",
    overflow: "visible",
    zIndex: 1300,
    transform: open
      ? "translate3d(0, -50%, 0)"
      : `translate3d(calc(-100% + ${PEEK_PX}px), -50%, 0)`,
    boxShadow: open
      ? "8px 12px 32px rgba(0, 0, 0, 0.22)"
      : "4px 0 18px rgba(0, 0, 0, 0.28)",
    transition: "transform 260ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease",
    "&:hover": !open
      ? {
          transform: `translate3d(calc(-100% + ${PEEK_PX + 6}px), -50%, 0)`,
          boxShadow: "6px 0 22px rgba(0, 0, 0, 0.34)",
        }
      : undefined,
  };

  return (
    <Drawer
      variant="persistent"
      anchor={isMobile ? "bottom" : "left"}
      open={true}
      PaperProps={{
        sx: isMobile ? mobilePaperSx : desktopPaperSx,
      }}
    >
      {/* Pestaña superior en móvil (sube al clicar) */}
      {!open && isMobile && (
        <button
          type="button"
          aria-label="Abrir panel de Orfeo"
          onClick={() => setOpen(true)}
          style={{
            position: "absolute",
            top: "-32px",
            left: "50%",
            transform: "translateX(-50%)",
            width: "88px",
            height: "32px",
            borderTopLeftRadius: "10px",
            borderTopRightRadius: "10px",
            backgroundColor: "var(--color-gold)",
            color: "#111",
            boxShadow: "0 -4px 14px rgba(0, 0, 0, 0.22)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            border: "none",
          }}
        >
          <i className="ph ph-bold ph-arrow-up text-sm" />
        </button>
      )}

      {/* Pestaña lateral en desktop/tablet (abre desde la izquierda) */}
      {!open && !isMobile && (
        <button
          type="button"
          aria-label="Abrir panel de Orfeo"
          onClick={() => setOpen(true)}
          style={{
            position: "absolute",
            top: "50%",
            right: "-28px",
            transform: "translateY(-50%)",
            width: "28px",
            height: "76px",
            borderTopRightRadius: "10px",
            borderBottomRightRadius: "10px",
            backgroundColor: "var(--color-gold)",
            color: "#111",
            boxShadow: "4px 2px 14px rgba(0, 0, 0, 0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            border: "none",
          }}
        >
          <i className="ph ph-bold ph-arrow-right text-sm" />
        </button>
      )}

      <div
        className={`p-4 w-full flex flex-col gap-5 overflow-y-auto ${
          isMobile ? "max-h-[calc(82dvh-1rem)]" : "max-h-[85dvh]"
        }`}
      >
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {imagenAutor ? (
              <img
                src={imagenAutor}
                alt={nombreAutor}
                onError={() => setImgError(true)}
                className="w-10 h-10 rounded-full object-cover border border-gold/50 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gold/20 text-onyx font-serif font-semibold flex items-center justify-center shrink-0">
                {nombreAutor.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="font-serif font-semibold text-sm truncate">
                {nombreAutor}
              </p>
              <Link
                href={`/poetas/${autorId}`}
                onClick={() => setOpen(false)}
                className="text-[11px] text-gray-500 hover:underline"
              >
                Ver perfil público
              </Link>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cerrar panel de Orfeo"
            className="ph ph-bold ph-x-circle text-sm cursor-pointer text-gray-500 hover:text-onyx transition-colors p-1 shrink-0 bg-transparent border-0"
            onClick={() => setOpen(false)}
          />
        </div>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
              Mis poemas
            </h3>
            <Link
              href="/editor"
              onClick={() => setOpen(false)}
              className="text-xs font-medium underline underline-offset-2 hover:opacity-80"
            >
              + Crear poema
            </Link>
          </div>

          {loadingPoemas && (
            <p className="text-xs text-gray-500">Cargando poemas...</p>
          )}

          {errorPoemas && (
            <p className="text-xs text-red-600">{errorPoemas}</p>
          )}

          {!loadingPoemas && !errorPoemas && listPoemas.length === 0 && (
            <div className="rounded border border-dashed p-3 text-center text-xs text-gray-600">
              <p className="mb-2">Aún no tienes poemas guardados.</p>
              <Link
                href="/editor"
                onClick={() => setOpen(false)}
                className="inline-block rounded bg-black px-3 py-1.5 text-white"
              >
                Ir al editor
              </Link>
            </div>
          )}

          {!loadingPoemas && listPoemas.length > 0 && (
            <ul className="flex flex-col gap-1 max-h-64 overflow-y-auto pr-1">
              {listPoemas.map((poema) => (
                <li key={poema.id}>
                  <Link
                    href={`/editor/${poema.id}`}
                    onClick={() => setOpen(false)}
                    className="block rounded px-2.5 py-2 text-sm hover:bg-gray-100 transition-colors truncate"
                    title={poema.titulo}
                  >
                    {poema.titulo || `Poema #${poema.id}`}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Drawer>
  );
}