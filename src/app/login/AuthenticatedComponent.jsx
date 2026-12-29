'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { signOut, useSession } from 'next-auth/react';
import Image from 'next/image';

function normalizeApiUrl(raw) {
  const fallback = 'http://localhost:4000';
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
  return cleaned || fallback;
}

const API_URL = normalizeApiUrl(process.env.NEXT_PUBLIC_ORFEOAPI_URL);
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

const EMPTY_FORM = {
  nombre: '',
  imagen_url: '',
  biografia: '',
  biografia_resumen: '',
  biografia_completa: '',
  fecha_nacimiento: '',
  fecha_fallecimiento: '',
  nacionalidad_id: '',
  wikidata_id: '',
};

function toDateInputValue(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function getAutorId(autor) {
  if (!autor) return null;
  if (typeof autor === 'string' || typeof autor === 'number') {
    const normalized = String(autor).trim();
    return normalized || null;
  }
  if (typeof autor === 'object') {
    const rawId = autor.id ?? autor.autor_id ?? autor.id_autor ?? null;
    return rawId !== null && rawId !== undefined && String(rawId).trim() !== ''
      ? String(rawId)
      : null;
  }
  return null;
}

function getAutorObject(autor) {
  return autor && typeof autor === 'object' ? autor : null;
}

function mapAutorToForm(autor, fallbackName = '') {
  const autorObj = getAutorObject(autor);
  if (!autorObj) {
    return {
      ...EMPTY_FORM,
      nombre: fallbackName || '',
    };
  }

  return {
    nombre: autorObj.nombre ?? fallbackName ?? '',
    imagen_url: autorObj.imagen_url ?? '',
    biografia: autorObj.biografia ?? '',
    biografia_resumen: autorObj.biografia_resumen ?? '',
    biografia_completa: autorObj.biografia_completa ?? '',
    fecha_nacimiento: toDateInputValue(autorObj.fecha_nacimiento),
    fecha_fallecimiento: toDateInputValue(autorObj.fecha_fallecimiento),
    nacionalidad_id: autorObj.nacionalidad_id ?? '',
    wikidata_id: autorObj.wikidata_id ?? '',
  };
}

function getAccessToken(session) {
  return session?.accessToken || session?.token || session?.user?.accessToken || null;
}

function buildAuthHeaders(token, { isMultipart = false } = {}) {
  const headers = {};
  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export default function AuthenticatedComponent({
  user: userProp,
  session: sessionProp,
  callbackUrl = '/',
}) {
  const { data: sessionData, status, update: updateSession } = useSession();
  const activeSession = sessionProp || sessionData;
  const user = userProp || activeSession?.user;
  const userId = user?.id;
  const userName = user?.name || '';
  const userEmail = user?.email || '';
  const userImage = user?.image || '';
  const accessToken = useMemo(() => getAccessToken(activeSession), [activeSession]);

  const initialAutorId = getAutorId(user?.autor);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState(() => mapAutorToForm(user?.autor, userName));
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [hasAutorRecord, setHasAutorRecord] = useState(Boolean(initialAutorId));
  const [showExtraFields, setShowExtraFields] = useState(true);
  const [isLoadingAutor, setIsLoadingAutor] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  useEffect(() => {
    if (status === 'loading' && !userId) return;
    if (status === 'unauthenticated' && !userId) return;

    let cancelled = false;

    async function loadAutorProfile() {
      setIsLoadingAutor(true);
      setErrorMsg('');

      try {
        const url = `${API_URL}/users/me/autor`;

        const res = await fetch(url, {
          method: 'GET',
          headers: buildAuthHeaders(accessToken),
          credentials: 'include',
          cache: 'no-store',
        });

        if (res.status === 404) {
          if (!cancelled) {
            setHasAutorRecord(false);
            setForm((prev) => ({
              ...EMPTY_FORM,
              nombre: prev.nombre || userName || '',
            }));
          }
          return;
        }

        if (res.status === 401 || res.status === 403) {
          throw new Error('Sesión no válida o caducada');
        }

        if (!res.ok) {
          throw new Error('No se pudo cargar el perfil de autor');
        }

        const data = await res.json();
        const autorPayload = data?.autor ?? data;
        const autorId = getAutorId(autorPayload);

        if (!cancelled) {
          setHasAutorRecord(Boolean(autorId));
          setForm(mapAutorToForm(autorPayload, userName));
        }
      } catch (err) {
        console.error('Error cargando autor:', err);
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error && err.message === 'Sesión no válida o caducada'
              ? 'Tu sesión ha caducado. Vuelve a iniciar sesión.'
              : 'No se pudieron cargar los datos del autor.'
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoadingAutor(false);
        }
      }
    }

    void loadAutorProfile();

    return () => {
      cancelled = true;
    };
  }, [status, userId, accessToken, userName]);

  const handleChange = (field) => (e) => {
    const value = e.target.value;
    setStatusMsg('');
    setErrorMsg('');
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    setStatusMsg('');
    setErrorMsg('');

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Selecciona un archivo de imagen válido (PNG, JPG, WEBP, SVG...).');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      setErrorMsg('La imagen de avatar no puede superar los 2 MB.');
      e.target.value = '';
      return;
    }

    if (avatarPreview && avatarPreview.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }

    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleClearAvatar = () => {
    if (avatarPreview && avatarPreview.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setAvatarFile(null);
    setAvatarPreview('');
    setForm((prev) => ({ ...prev, imagen_url: '' }));
    setStatusMsg('');
    setErrorMsg('');
  };

  const uploadSelectedAvatar = async () => {
    if (!avatarFile) {
      return form.imagen_url.trim() || null;
    }

    if (!userId) {
      throw new Error('No se ha encontrado el ID de usuario para asociar el avatar.');
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', avatarFile);
      formData.append('usuario_id', String(userId));

      const res = await fetch(`${API_URL}/users/me/avatar`, {
        method: 'POST',
        headers: buildAuthHeaders(accessToken, { isMultipart: true }),
        credentials: 'include',
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo subir la imagen de avatar.');
      }

      const uploadedUrl = data.imagen_url || data.autor?.imagen_url || '';
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setAvatarFile(null);
      setAvatarPreview('');
      setForm((prev) => ({ ...prev, imagen_url: uploadedUrl }));
      return uploadedUrl || null;
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving || isUploadingAvatar) return;

    const cleanNombre = form.nombre.trim();
    if (!cleanNombre) {
      setErrorMsg('El nombre de autor es obligatorio.');
      return;
    }

    setIsSaving(true);
    setStatusMsg('');
    setErrorMsg('');

    try {
      const finalImagenUrl = await uploadSelectedAvatar();

      const payload = {
        ...(userId ? { usuario_id: userId } : {}),
        nombre: cleanNombre,
        imagen_url: finalImagenUrl,
        biografia: form.biografia.trim() || null,
        biografia_resumen: form.biografia_resumen.trim() || null,
        biografia_completa: form.biografia_completa.trim() || null,
        fecha_nacimiento: form.fecha_nacimiento || null,
        fecha_fallecimiento: form.fecha_fallecimiento || null,
        nacionalidad_id: form.nacionalidad_id.trim() || null,
        wikidata_id: form.wikidata_id.trim() || null,
      };

      const res = await fetch(`${API_URL}/users/me/autor`, {
        method: 'PUT',
        headers: buildAuthHeaders(accessToken),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudieron guardar los datos del autor.');
        return;
      }

      const savedAutor = data?.autor ?? data;
      const savedAutorId = getAutorId(savedAutor);

      setHasAutorRecord(Boolean(savedAutorId));
      setForm(mapAutorToForm(savedAutor, cleanNombre));
      setStatusMsg('Ficha de autor guardada correctamente.');

      if (typeof updateSession === 'function') {
        await updateSession({
          autor: savedAutorId ?? savedAutor,
        });
      }
    } catch (err) {
      console.error('Error guardando autor:', err);
      setErrorMsg(err.message || 'Error de conexión al guardar la ficha de autor.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await signOut({ callbackUrl });
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
      setIsLoggingOut(false);
    }
  };

  const displayAvatarUrl = avatarPreview || form.imagen_url || userImage || '';
  const isBusy = isSaving || isUploadingAvatar;
  const isSyncingAutor =
    isLoadingAutor && !(status === 'unauthenticated' && !userId);

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          {displayAvatarUrl ? (
            <Image
            width={60}
            height={60}
              src={displayAvatarUrl}
              alt={form.nombre || userName || 'Avatar de autor'}
              className="w-14 h-14 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-base font-semibold shrink-0">
              {(form.nombre || userName || userEmail || 'A')
                .charAt(0)
                .toUpperCase()}
            </div>
          )}

          <div>
            <p className="text-sm font-semibold text-slate-900">
              {userName || form.nombre || 'Usuario autenticado'}
            </p>
            <p className="text-xs text-slate-500">{userEmail}</p>
            <span className="inline-block mt-1 text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
              {hasAutorRecord ? 'Perfil de autor vinculado' : 'Sin ficha de autor aún'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition-colors"
        >
          {isLoggingOut ? 'Saliendo...' : 'Cerrar sesión'}
        </button>
      </div>

      <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50/50 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="avatar-upload-input"
            className="block text-xs font-semibold text-slate-800"
          >
            Subir imagen de avatar (máx. 2 MB)
          </label>
          {(displayAvatarUrl || avatarFile) && (
            <button
              type="button"
              onClick={handleClearAvatar}
              className="text-xs font-medium text-red-600 hover:text-red-700"
            >
              Quitar imagen
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          id="avatar-upload-input"
          type="file"
          accept="image/*"
          onChange={handleAvatarFileChange}
          className="block w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-amber-600 file:text-white hover:file:bg-amber-700 cursor-pointer"
        />

        {avatarFile ? (
          <p className="text-[11px] text-slate-700">
            Archivo listo para subir: <strong>{avatarFile.name}</strong>
          </p>
        ) : (
          <p className="text-[11px] text-slate-500">
            Selecciona una imagen y pulsa &ldquo;Guardar datos de autor&rdquo; para subirla al servidor.
          </p>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre de autor *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.nombre}
              onChange={handleChange('nombre')}
              placeholder="Ej. Federico García Lorca"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              URL de imagen
            </label>
            <input
              type="text"
              value={form.imagen_url}
              onChange={handleChange('imagen_url')}
              placeholder="https://... o /uploads/avatar/..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Biografía
          </label>
          <textarea
            rows={4}
            value={form.biografia}
            onChange={handleChange('biografia')}
            placeholder="Escribe una biografía o nota sobre el autor..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fecha de nacimiento
            </label>
            <input
              type="date"
              value={form.fecha_nacimiento}
              onChange={handleChange('fecha_nacimiento')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nacionalidad (ID / código)
            </label>
            <input
              type="text"
              maxLength={50}
              value={form.nacionalidad_id}
              onChange={handleChange('nacionalidad_id')}
              placeholder="Ej. española o ID"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowExtraFields((prev) => !prev)}
            className="text-xs font-medium text-amber-700 hover:text-amber-800"
          >
            {showExtraFields
              ? 'Ocultar campos adicionales'
              : '+ Mostrar más campos (biografías extendidas, fallecimiento, Wikidata)'}
          </button>
        </div>

        {showExtraFields && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fecha de fallecimiento
                </label>
                <input
                  type="date"
                  value={form.fecha_fallecimiento}
                  onChange={handleChange('fecha_fallecimiento')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Wikidata ID
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.wikidata_id}
                  onChange={handleChange('wikidata_id')}
                  placeholder="Ej. Q40548"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Biografía resumen
              </label>
              <textarea
                rows={2}
                value={form.biografia_resumen}
                onChange={handleChange('biografia_resumen')}
                placeholder="Resumen breve..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Biografía completa
              </label>
              <textarea
                rows={5}
                value={form.biografia_completa}
                onChange={handleChange('biografia_completa')}
                placeholder="Biografía extensa o detallada..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
        )}

        {isSyncingAutor && (
          <p className="text-xs text-slate-500">Sincronizando datos del autor...</p>
        )}

        {errorMsg && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        {statusMsg && (
          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {statusMsg}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isBusy}
            className="py-2 px-4 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white transition-colors"
          >
            {isUploadingAvatar
              ? 'Subiendo avatar...'
              : isSaving
                ? 'Guardando...'
                : 'Guardar datos de autor'}
          </button>
        </div>
      </form>
    </div>
  );
}