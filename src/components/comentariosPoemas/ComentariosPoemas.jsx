'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MessageSquare, Reply, Pencil, Trash2, Send, X, Check } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { clearCommentsError } from '@/lib/store/comments/commentsSlice';
import createPoemComment from '@/lib/store/comments/actions/createPoemComments';
import getPoemComments from '@/lib/store/comments/actions/getPoemComments';
import updatePoemComment from '@/lib/store/comments/actions/EditPoemComments';
import deletePoemComment from '@/lib/store/comments/actions/deletePoemComment';

const EMPTY_COMMENTS = [];

const LEXICAL_THEME = {
  paragraph: 'mb-1 last:mb-0',
  text: {
    bold: 'font-semibold',
    italic: 'italic',
  },
};

function SeedInitialTextPlugin({ initialValue }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editor.update(() => {
      const root = $getRoot();
      root.clear();

      if (!initialValue) {
        const p = $createParagraphNode();
        root.append(p);
        return;
      }

      if (typeof initialValue === 'string' && initialValue.trim().startsWith('{')) {
        try {
          const parsed = editor.parseEditorState(initialValue);
          editor.setEditorState(parsed);
          return;
        } catch {
          // Si no es JSON válido de Lexical, se trata como texto plano
        }
      }

      const lines = String(initialValue).split('\n');
      for (const line of lines) {
        const p = $createParagraphNode();
        if (line) {
          p.append($createTextNode(line));
        }
        root.append(p);
      }
    });
  }, [editor, initialValue]);

  return null;
}

function EditableStatePlugin({ disabled }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  return null;
}

function EditorComentariosLexical({
  editorKey,
  initialValue = '',
  placeholder,
  disabled = false,
  minHeightClass = 'min-h-[84px]',
  maxLength = 2000,
  onChangeText,
}) {
  const initialConfig = useMemo(
    () => ({
      namespace: `ComentariosLexical-${editorKey}`,
      theme: LEXICAL_THEME,
      editable: !disabled,
      onError(err) {
        console.error('Lexical error:', err);
      },
    }),
    [editorKey, disabled]
  );

  const handleChange = useCallback(
    (editorState) => {
      editorState.read(() => {
        const text = $getRoot().getTextContent().slice(0, maxLength);
        onChangeText?.(text);
      });
    },
    [maxLength, onChangeText]
  );

  return (
    <LexicalComposer key={editorKey} initialConfig={initialConfig}>
      <div className="w-full min-w-0 rounded-lg border border-slate-300 bg-white focus-within:border-amber-500">
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              <ContentEditable
                className={`w-full ${minHeightClass} px-3 py-2 text-sm text-slate-900 focus:outline-none`}
              />
            }
            placeholder={
              <div className="pointer-events-none absolute top-2 left-3 text-sm text-slate-400">
                {placeholder}
              </div>
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
          <HistoryPlugin />
          <EditableStatePlugin disabled={disabled} />
          <SeedInitialTextPlugin initialValue={initialValue} />
          <OnChangePlugin onChange={handleChange} />
        </div>
      </div>
    </LexicalComposer>
  );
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
    const padreKey = c.padre_id != null ? String(c.padre_id) : null;
    if (padreKey) {
      const lista = respuestasPorPadre.get(padreKey) || [];
      lista.push(c);
      respuestasPorPadre.set(padreKey, lista);
    } else {
      raices.push(c);
    }
  }

  return { raices, respuestasPorPadre };
}

export default function ComentariosPoema({ poemaId, usuario, esAdmin = false }) {
  const dispatch = useDispatch();
  const poemKey = poemaId != null ? String(poemaId) : '';

  const comentarios = useSelector(
    (state) => state.comments?.byPoemId?.[poemKey] ?? EMPTY_COMMENTS
  );
  const loading = useSelector(
    (state) => state.comments?.loadingByPoemId?.[poemKey] ?? true
  );
  const enviando = useSelector((state) => state.comments?.submitting ?? false);
  const savingEditId = useSelector((state) => state.comments?.savingEditId ?? null);
  const deletingId = useSelector((state) => state.comments?.deletingId ?? null);
  const error = useSelector((state) => state.comments?.error ?? '');

  const [nuevoTexto, setNuevoTexto] = useState('');
  const [formResetKey, setFormResetKey] = useState(0);
  const [responderA, setResponderA] = useState(null);
  const [editandoId, setEditandoId] = useState(null);
  const [textoEdicion, setTextoEdicion] = useState('');
  const [valorInicialEdicion, setValorInicialEdicion] = useState('');

  const usuarioId = Number(usuario?.id ?? usuario?.userId ?? 0) || null;

  useEffect(() => {
    if (!poemaId) return;
    dispatch(getPoemComments(poemaId));
  }, [dispatch, poemaId]);

  useEffect(() => {
    setResponderA(null);
    setEditandoId(null);
    setTextoEdicion('');
    setValorInicialEdicion('');
    setNuevoTexto('');
    setFormResetKey((k) => k + 1);
  }, [poemKey]);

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
    if (!texto || !poemaId || !usuarioId) return;

    const action = await dispatch(
      createPoemComment({
        poemaId,
        texto,
        padreId: responderA?.id ?? null,
        usuario,
      })
    );

    if (createPoemComment.fulfilled.match(action)) {
      if (!action.payload?.comentario) {
        dispatch(getPoemComments(poemaId));
      }
      setNuevoTexto('');
      setResponderA(null);
      setFormResetKey((k) => k + 1);
    }
  };

  const iniciarEdicion = (comentario) => {
    dispatch(clearCommentsError());
    setEditandoId(comentario.id);
    setTextoEdicion(comentario.comentario);
    setValorInicialEdicion(comentario.comentario);
  };

  const cancelarEdicion = () => {
    setEditandoId(null);
    setTextoEdicion('');
    setValorInicialEdicion('');
  };

  const handleGuardarEdicion = async (comentarioId) => {
    const texto = textoEdicion.trim();
    if (!texto || !poemaId || !usuarioId) return;

    const action = await dispatch(
      updatePoemComment({ poemaId, comentarioId, texto, usuario })
    );

    if (updatePoemComment.fulfilled.match(action)) {
      cancelarEdicion();
    }
  };

  const handleBorrar = (comentarioId) => {
    if (!poemaId || !usuarioId) return;
    dispatch(deletePoemComment({ poemaId, comentarioId, usuario }));
  };

  const { raices, respuestasPorPadre } = useMemo(
    () => construirHilos(comentarios),
    [comentarios]
  );

  const renderItem = (c, esRespuesta = false) => {
    const enEdicion = editandoId === c.id;
    const guardandoEdicion = savingEditId === c.id;
    const borrando = deletingId === c.id;
    const gestionable = puedeGestionar(c);
    const respuestas = respuestasPorPadre.get(String(c.id)) || [];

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
                    disabled={borrando}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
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
              <EditorComentariosLexical
                editorKey={`edit-${poemKey}-${c.id}`}
                initialValue={valorInicialEdicion}
                disabled={guardandoEdicion}
                minHeightClass="min-h-[76px]"
                maxLength={2000}
                onChangeText={setTextoEdicion}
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

        <EditorComentariosLexical
          editorKey={`nuevo-${poemKey}-${formResetKey}`}
          placeholder={
            usuarioId
              ? 'Escribe un comentario sobre el poema...'
              : 'Inicia sesión para comentar este poema.'
          }
          disabled={!usuarioId || enviando}
          minHeightClass="min-h-[84px]"
          maxLength={2000}
          onChangeText={setNuevoTexto}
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