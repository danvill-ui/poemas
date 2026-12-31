'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquare, Reply, Pencil, Trash2, Send, X, Check } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { adjustTotalComments } from '@/lib/store/searchSlice';
import { usePoem } from '@/app/poema/[poema]/PoemProvider';
import { usePoemOptional } from '@/app/poema/[poema]/PoemProvider';

const FALLBACK_API_URL = 'https://apipoemas.onrender.com';

function getApiBaseUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return String(raw)
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/g, '');
}

async function fetchJsonSafe(url, options = {}) {
  try {
    const res = await fetch(url, options);
    const rawText = await res.text();
    let data = null;
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { rawText };
      }
    }
    return { ok: res.ok, status: res.status, data, error: null };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err?.message || 'Error de red',
    };
  }
}

function formatFecha(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function construirHilos(comentarios) {
  const raices = [];
  const respuestasPorPadre = new Map();

  for (const c of comentarios) {
    if (c.padre_id) {
      const lista = respuestasPorPadre.get(c.padre_id) || [];
      lista.push(c);
      respuestasPorPadre.set(c.padre_id, lista);
    } else {
      raices.push(c);
    }
  }

  return { raices, respuestasPorPadre };
}

export default function ComentariosPoema({ poemaId, usuario, esAdmin = false }) {
  const [comentarios, setComentarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [nuevoTexto, setNuevoTexto] = useState('');
  const [responderA, setResponderA] = useState(null); // { id, autor_nombre }
  const [enviando, setEnviando] = useState(false);

  const [editandoId, setEditandoId] = useState(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const dispatch = useDispatch()
  const poemCtx = usePoemOptional();
  const adjustPoemComments = poemCtx?.adjustTotalComentarios;

  const apiBase = useMemo(() => getApiBaseUrl(), []);
  const usuarioId = Number(usuario?.id ?? usuario?.userId ?? 0) || null;

  const cargarComentarios = useCallback(async () => {
    if (!poemaId) return;
    setLoading(true);
    setError('');

    const res = await fetchJsonSafe(`${apiBase}/poema/${poemaId}/comentarios`, {
      cache: 'no-store',
    });

    if (!res.ok) {
      setError(res.data?.error || res.error || 'No se pudieron cargar los comentarios.');
      setComentarios([]);
    } else {
      setComentarios(Array.isArray(res.data?.comentarios) ? res.data.comentarios : []);
    }
    setLoading(false);
  }, [apiBase, poemaId]);

  useEffect(() => {
    cargarComentarios();
  }, [cargarComentarios]);

  const puedeGestionar = useCallback(
    (comentario) => {
      if (!usuarioId) return false;
      return esAdmin || Number(comentario.usuario_id) === usuarioId;
    },
    [esAdmin, usuarioId]
  );

  const handleCrear = async (e) => {
    e.preventDefault();
    const texto = nuevoTexto.trim();
    if (!texto || !poemaId) return;

    if (!usuarioId) {
      setError('Inicia sesión para publicar un comentario.');
      return;
    }

    setEnviando(true);
    setError('');

    const body = {
      comentario: texto,
      padre_id: responderA?.id ?? null,
      usuarioId,
      email: usuario?.email ?? null,
    };

    const res = await fetchJsonSafe(`${apiBase}/poema/${poemaId}/comentarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });

    setEnviando(false);

    if (!res.ok) {
      setError(res.data?.error || res.error || 'No se pudo guardar el comentario.');
      return;
    }

    const creado = res.data?.comentario;
    console.log('creado =',creado)
    if (creado) {
      setComentarios((prev) => [
        ...prev,
        {
          ...creado,
          autor_nombre: creado.autor_nombre || usuario?.nombre || usuario?.name || 'Tú',
        },
      ]);
      dispatch(adjustTotalComments({ poema_id: poemaId, delta: 1 }))
      adjustPoemComments?.(1);
    } else {
      await cargarComentarios();
    }

    setNuevoTexto('');
    setResponderA(null);
  };

  const iniciarEdicion = (comentario) => {
    setEditandoId(comentario.id);
    setTextoEdicion(comentario.comentario);
    setError('');
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    setTextoEdicion('');
  };

  const handleGuardarEdicion = async (comentarioId) => {
    const texto = textoEdicion.trim();
    if (!texto || !poemaId || !usuarioId) return;

    setGuardandoEdicion(true);
    setError('');

    const res = await fetchJsonSafe(
      `${apiBase}/poema/${poemaId}/comentarios/${comentarioId}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          comentario: texto,
          usuarioId,
          email: usuario?.email ?? null,
        }),
      }
    );

    setGuardandoEdicion(false);

    if (!res.ok) {
      setError(res.data?.error || res.error || 'No se pudo editar el comentario.');
      return;
    }

    const actualizado = res.data?.comentario;
    setComentarios((prev) =>
      prev.map((c) =>
        c.id === comentarioId
          ? {
              ...c,
              comentario: actualizado?.comentario ?? texto,
              actualizado_en: actualizado?.actualizado_en ?? new Date().toISOString(),
            }
          : c
      )
    );
    cancelarEdicion();
  };

  const handleBorrar = async (comentarioId) => {
    if (!poemaId || !usuarioId) return;
    setError('');

    const res = await fetchJsonSafe(
      `${apiBase}/poema/${poemaId}/comentarios/${comentarioId}`,
      {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          usuarioId,
          email: usuario?.email ?? null,
        }),
      }
    );

    if (!res.ok) {
      setError(res.data?.error || res.error || 'No se pudo borrar el comentario.');
      return;
    }

    const borradosCount = comentarios.filter(
      (c) => c.id === comentarioId || c.padre_id === comentarioId
    ).length;

    setComentarios((prev) =>
      prev.filter((c) => c.id !== comentarioId && c.padre_id !== comentarioId)
    );

    if (borradosCount > 0) {
      const idNum = Number(poemaId) || poemaId;
      for (let i = 0; i < borradosCount; i += 1) {
        dispatch(adjustTotalComments({ poema_id: idNum, delta: -1 }));
      }
      adjustPoemComments?.(-borradosCount);
    }
    setComentarios((prev) =>
      prev.filter((c) => c.id !== comentarioId && c.padre_id !== comentarioId)
    );
  };

  const { raices, respuestasPorPadre } = useMemo(
    () => construirHilos(comentarios),
    [comentarios]
  );

  const renderItem = (c, esRespuesta = false) => {
    const enEdicion = editandoId === c.id;
    const gestionable = puedeGestionar(c);
    const respuestas = respuestasPorPadre.get(c.id) || [];

    return (
      <div
        key={c.id}
        className={esRespuesta ? 'ml-6 sm:ml-10 mt-2 pl-3 border-l-2 border-amber-200' : ''}
      >
        <article className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold text-slate-800 truncate">
                {c.autor_nombre || `Usuario #${c.usuario_id}`}
              </span>
              <span>·</span>
              <time dateTime={c.creado_en}>{formatFecha(c.creado_en)}</time>
              {c.actualizado_en && <span className="italic">(editado)</span>}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!esRespuesta && usuarioId && (
                <button
                  type="button"
                  onClick={() => setResponderA({ id: c.id, autor_nombre: c.autor_nombre })}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-slate-600 hover:bg-slate-100"
                  title="Responder"
                >
                  <Reply size={14} />
                  <span className="hidden sm:inline">Responder</span>
                </button>
              )}

              {gestionable && !enEdicion && (
                <>
                  <button
                    type="button"
                    onClick={() => iniciarEdicion(c)}
                    className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    title="Editar"
                    aria-label="Editar comentario"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBorrar(c.id)}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    title="Borrar"
                    aria-label="Borrar comentario"
                  >
                    <Trash2 size={14} />
                  </button>
                </>
              )}
            </div>
          </div>

          {enEdicion ? (
            <div className="mt-2 flex flex-col gap-2">
              <textarea
                rows={3}
                value={textoEdicion}
                onChange={(e) => setTextoEdicion(e.target.value)}
                maxLength={2000}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelarEdicion}
                  disabled={guardandoEdicion}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <X size={13} />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => handleGuardarEdicion(c.id)}
                  disabled={guardandoEdicion || !textoEdicion.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  <Check size={13} />
                  Guardar
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">
              {c.comentario}
            </p>
          )}
        </article>

        {respuestas.map((r) => renderItem(r, true))}
      </div>
    );
  };

  return (
    <section className="w-full max-w-full min-w-0 flex flex-col gap-4">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <MessageSquare className="text-amber-600" size={18} />
        <h3 className="text-base font-semibold text-slate-900">
          Comentarios ({comentarios.length})
        </h3>
      </div>

      {error && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Cargando comentarios...</p>
      ) : raices.length === 0 ? (
        <p className="text-sm text-slate-500">Aún no hay comentarios en este poema.</p>
      ) : (
        <div className="flex flex-col gap-3">{raices.map((c) => renderItem(c, false))}</div>
      )}

      <form onSubmit={handleCrear} className="flex flex-col gap-2 pt-2 border-t border-slate-100">
        {responderA && (
          <div className="flex items-center justify-between rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            <span>
              Respondiendo a <strong>{responderA.autor_nombre || `#${responderA.id}`}</strong>
            </span>
            <button
              type="button"
              onClick={() => setResponderA(null)}
              className="inline-flex items-center gap-1 hover:underline"
            >
              <X size={13} />
              Cancelar
            </button>
          </div>
        )}

        <textarea
          rows={3}
          value={nuevoTexto}
          onChange={(e) => setNuevoTexto(e.target.value)}
          placeholder={
            usuarioId
              ? 'Escribe un comentario sobre el poema...'
              : 'Inicia sesión para comentar este poema.'
          }
          disabled={!usuarioId || enviando}
          maxLength={2000}
          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none disabled:bg-slate-50"
        />

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{nuevoTexto.trim().length}/2000</span>
          <button
            type="submit"
            disabled={!usuarioId || enviando || !nuevoTexto.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Send size={14} />
            {enviando ? 'Publicando...' : 'Publicar'}
          </button>
        </div>
      </form>
    </section>
  );
}