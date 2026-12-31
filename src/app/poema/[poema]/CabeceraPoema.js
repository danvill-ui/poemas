'use client';
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import Tooltip from "@mui/material/Tooltip";
import Link from "next/link";
import { GraficoQuesitos } from "@/components/Poema/TarjetaPoemaEmocional";
import LikeButton from "@/components/Btn/BtnLike/BtnLike";
import BtnComment from "@/components/Btn/BtnComment/BtnComment";
import { usePoemOptional } from "./PoemProvider";

export default function CabeceraPoema({
  poema,
  color,
  puedeEditar,
  userId = null,
  onRequireAuth,
  onLikeChange,
}) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const [openMenu, setOpenMenu] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const poemCtx = usePoemOptional();
  const poemaEfectivo = poemCtx?.poema ?? poema;
  const poemaData = poemaEfectivo?.poema ?? {};
  const poemaId = poemaData?.id;
  const total =poemCtx?.totalComentarios

  console.log('titak',poemCtx )
  const fallbackComments =
    poemaData?.total_comentarios ??
    poemaData?.comentarios_count ??
    poemaEfectivo?.totalComments ??
    0;
  const totalComentarios = poemCtx?.totalComentarios ?? fallbackComments;

  const initialLiked = Boolean(poemaData?.liked_by_user);
  const initialCount = Number(poemaData?.total_likes) || 0;

  const [likesCount, setLikesCount] = useState(initialCount);

  useEffect(() => {
    setLikesCount(initialCount);
    setOpenMenu(false);
    setCopiado(false);
  }, [poemaId, initialCount]);

  const effectiveUserId = userId ?? session?.user?.id ?? null;
  const isAuthenticated =
    status === "authenticated" ||
    (Number.isInteger(Number(effectiveUserId)) && Number(effectiveUserId) > 0);

  const getShareUrl = () => {
    if (typeof window === "undefined") {
      return poemaId ? `/poema/${poemaId}` : "";
    }
    const currentPath =
      pathname ||
      window.location.pathname ||
      (poemaId ? `/poema/${poemaId}` : "");
    return `${window.location.origin}${currentPath}`;
  };

  const url = getShareUrl();
  const titulo = poemaData?.titulo || "Poema en Orfeo";
  const textoCompartir = `${titulo} — Orfeo`;

  const autorNombre =
    poemaData?.autor?.nombre ??
    poemaData?.autor_nombre ??
    poemaEfectivo?.autor_nombre ??
    null;
  const autorImagen =
    poemaData?.autor?.imagen_url ??
    poemaData?.autor_imagen ??
    poemaEfectivo?.autor_imagen ??
    null;

  const compartirNativo = async () => {
    const shareUrl = getShareUrl();
    if (navigator.share) {
      try {
        await navigator.share({
          title: titulo,
          text: textoCompartir,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    setOpenMenu((prev) => !prev);
  };

  const copiarEnlace = async () => {
    const shareUrl = getShareUrl();
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      setOpenMenu(true);
    }
  };

  const redes = [
    {
      nombre: "X / Twitter",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(textoCompartir)}&url=${encodeURIComponent(url)}`,
    },
    {
      nombre: "WhatsApp",
      href: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${textoCompartir} ${url}`)}`,
    },
    {
      nombre: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(textoCompartir)}`,
    },
    {
      nombre: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    },
    {
      nombre: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    },
  ];

  const handleLikeChange = ({ liked, total_likes }) => {
    if (typeof total_likes === "number") {
      setLikesCount(total_likes);
    }
    onLikeChange?.({ liked, total_likes });
  };



  return (
    <div
      className="relative container mx-auto flex flex-col items-center justify-center gap-2 md:gap-2.5 min-w-0 mb-2 md:mb-3 pb-2.5 md:pb-2 shadow-[0_6px_12px_-8px_rgba(0,0,0,0.22)] md:shadow-none"
      style={color ? { borderBottomColor: color } : undefined}
    >
      {/* Primera línea en móvil y desktop: autor */}
      {autorNombre && (
        <div className="flex items-center justify-center gap-2 min-w-0">
          {autorImagen && (
            <img
              src={autorImagen}
              alt={autorNombre}
              className="w-6 h-6 rounded-full object-cover shrink-0"
            />
          )}
          <span className="text-xs sm:text-sm font-medium text-onyx truncate">
            {autorNombre}
          </span>
        </div>
      )}

      {/* Segunda línea: métrica (arriba centrada en móvil) + botones en fila en desktop */}
      <div className="w-full flex flex-col md:flex-row items-center justify-center gap-1.5 md:gap-3 min-w-0 md:flex-nowrap">
        {/* Círculo + métrica */}
        <div className="flex items-center justify-center gap-1.5 md:gap-2 min-w-0">
          <Tooltip
            title={`Eco: ${poemaData.eco ?? 0} | Transgresion: ${poemaData.transgresion ?? 0} | Katarsis: ${poemaData.katarsis ?? 0}`}
            arrow
          >
            <span>
              <GraficoQuesitos
                eco={poemaData.eco}
                transgresion={poemaData.transgresion}
                katarsis={poemaData.katarsis}
                size="sm"
                mostrarLeyenda={false}
              />
            </span>
          </Tooltip>
          <b className="text-[11px] leading-tight sm:text-sm text-onyx/70 text-center truncate">
            {poemaData?.forma_metrica?.nombre}
          </b>
        </div>

        {/* Total de likes (siempre) + botón interactivo (si hay sesión) + comentarios + compartir + edición */}
        <div className="relative flex items-center justify-center gap-1 sm:gap-1.5 flex-shrink-0">
          {poemaId &&
            (isAuthenticated ? (
              <LikeButton
                poemaId={poemaId}
                userId={effectiveUserId}
                initialLiked={initialLiked}
                initialCount={likesCount}
                showLabel={false}
                onChange={handleLikeChange}
                onRequireAuth={onRequireAuth}
              />
            ) : (
              <Tooltip
                title={likesCount === 1 ? "1 me gusta" : `${likesCount} me gusta`}
                arrow
              >
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/10 text-xs font-medium text-onyx/80 select-none">
                  <i
                    className={`${likesCount > 0 ? "ph-fill text-gold" : "ph"} ph-thumbs-up text-base`}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums font-semibold">{likesCount}</span>
                </span>
              </Tooltip>
            ))}

          {poemaId && (
            <BtnComment
              poemaId={poemaId}
              count={poemaData?.total_comentarios ?? poemaData?.comentarios_count}
              fetchOnMount={
                poemaData?.total_comentarios === undefined &&
                poemaData?.comentarios_count === undefined &&
                poemCtx?.totalComentarios === undefined
              }
              totalComments={totalComentarios}
              showLabel={false}
              className="px-2.5 py-1.5"
            />
          )}

          <button
            type="button"
            onClick={compartirNativo}
            aria-label="Compartir poema"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-black/10 text-xs font-medium hover:bg-black/5 transition"
          >
            <span>Compartir</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu((prev) => !prev)}
            aria-label="Más opciones para compartir"
            className="p-1.5 rounded-lg border border-black/10 text-xs hover:bg-black/5 transition"
          >
            ▾
          </button>

          {openMenu && (
            <div className="absolute right-0 top-full mt-2 z-30 w-48 rounded-xl border border-black/10 bg-white shadow-lg p-1.5 text-xs text-onyx">
              <button
                type="button"
                onClick={copiarEnlace}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-black/5 font-medium"
              >
                {copiado ? "¡Enlace copiado!" : "Copiar enlace"}
              </button>
              <div className="my-1 border-t border-black/10" />
              {redes.map((red) => (
                <a
                  key={red.nombre}
                  href={red.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpenMenu(false)}
                  className="block px-3 py-2 rounded-lg hover:bg-black/5"
                >
                  {red.nombre}
                </a>
              ))}
            </div>
          )}

          {puedeEditar && poemaId && (
            <Link
              href={`/editor/${poemaId}`}
              className="text-center text-underline poeta flex mx-auto"
            >
              <i className="ph ph-pencil ms-2 text-lg" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}