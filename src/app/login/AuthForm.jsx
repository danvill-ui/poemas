'use client';

import React, { useEffect, useState } from 'react';
import { signIn, useSession, signOut } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

const API_URL = process.env.NEXT_PUBLIC_ORFEOAPI_URL || 'http://localhost:4000';
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

const EMPTY_AUTOR_FORM = {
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

function mapAutorToForm(autor, fallbackName = '') {
  if (!autor) {
    return {
      ...EMPTY_AUTOR_FORM,
      nombre: fallbackName || '',
    };
  }

  const resolvedBiografia =
    autor.biografia ??
    autor.biografia_resumen ??
    autor.biografia_completa ??
    '';

  return {
    nombre: autor.nombre ?? fallbackName ?? '',
    imagen_url: autor.imagen_url ?? '',
    biografia: resolvedBiografia,
    biografia_resumen: autor.biografia_resumen ?? '',
    biografia_completa: autor.biografia_completa ?? '',
    fecha_nacimiento: toDateInputValue(autor.fecha_nacimiento),
    fecha_fallecimiento: toDateInputValue(autor.fecha_fallecimiento),
    nacionalidad_id: autor.nacionalidad_id ?? '',
    wikidata_id: autor.wikidata_id ?? '',
  };
}

function buildAuthHeaders(session, { isMultipart = false } = {}) {
  const headers = {};
  if (!isMultipart) {
    headers['Content-Type'] = 'application/json';
  }
  const token = session?.accessToken || session?.token || session?.user?.accessToken;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function AuthenticatedComponent({ user: userProp, session: sessionProp, callbackUrl = '/' }) {
  const { data: sessionData, update: updateSession } = useSession();
  const activeSession = sessionProp || sessionData;
  const user = userProp || activeSession?.user;
  const userId = user?.id;
  const fallbackUserName = user?.name || '';

  const [form, setForm] = useState(() =>
    mapAutorToForm(user?.autor, fallbackUserName)
  );
  const [savedAutorData, setSavedAutorData] = useState(() => user?.autor || null);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [hasAutorRecord, setHasAutorRecord] = useState(Boolean(user?.autor?.id));
  const [showExtraFields, setShowExtraFields] = useState(false);
  const [isLoadingAutor, setIsLoadingAutor] = useState(Boolean(userId));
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
    if (!userId) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    async function loadAutorProfile() {
      setIsLoadingAutor(true);
      setErrorMsg('');

      try {
        const res = await fetch(
          `${API_URL}/users/me/autor?usuarioId=${encodeURIComponent(userId)}`,
          {
            method: 'GET',
            credentials: 'include',
            signal: controller.signal,
          }
        );

        if (controller.signal.aborted || cancelled) return;

        if (res.status === 404) {
          setHasAutorRecord(false);
          setSavedAutorData(null);
          setForm(mapAutorToForm(null, fallbackUserName));
          return;
        }

        if (!res.ok) {
          throw new Error('No se pudo cargar el perfil de autor');
        }

        const data = await res.json();
        if (controller.signal.aborted || cancelled) return;

        const autorData = data.autor ?? data;
        setHasAutorRecord(Boolean(autorData?.id || autorData?.usuario_id));
        setSavedAutorData(autorData || null);
        setForm(mapAutorToForm(autorData, fallbackUserName));
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted || cancelled) {
          return;
        }
        console.error('Error cargando autor:', err);
        setErrorMsg('No se pudieron cargar los datos del autor.');
      } finally {
        if (!controller.signal.aborted && !cancelled) {
          setIsLoadingAutor(false);
        }
      }
    }

    void loadAutorProfile();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [userId, fallbackUserName]);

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
        headers: buildAuthHeaders(activeSession, { isMultipart: true }),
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

    if (!userId) {
      setErrorMsg('No se ha encontrado el ID de usuario en la sesión.');
      return;
    }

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
        usuario_id: userId,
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
        headers: buildAuthHeaders(activeSession),
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudieron guardar los datos del autor.');
        return;
      }

      const savedAutor = data.autor ?? data;
      setHasAutorRecord(Boolean(savedAutor?.id || savedAutor?.usuario_id));
      setSavedAutorData(savedAutor || payload);
      setForm(mapAutorToForm(savedAutor || payload, cleanNombre));
      setStatusMsg('Ficha de autor guardada correctamente.');

      if (typeof updateSession === 'function') {
        await updateSession({
          autor: savedAutor,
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

  const displayAvatarUrl = avatarPreview || form.imagen_url || user?.image || '';
  const visibleBiografia =
    form.biografia ||
    savedAutorData?.biografia ||
    savedAutorData?.biografia_resumen ||
    savedAutorData?.biografia_completa ||
    '';
  const isBusy = isSaving || isUploadingAvatar;
  const showAutorLoader = Boolean(userId) && isLoadingAutor;

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-6 pb-24 sm:pb-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          {displayAvatarUrl ? (
            <Image
              src={displayAvatarUrl}
              alt={form.nombre || user?.name || 'Avatar de autor'}
              width={60}
              height={60}
              className="w-12 h-12 rounded-full object-cover border border-slate-200 bg-slate-100"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-sm font-semibold">
              {(form.nombre || user?.name || user?.email || 'A')
                .charAt(0)
                .toUpperCase()}
            </div>
          )}

          <div>
            <p className="text-sm font-semibold text-slate-900">
              {user?.name || form.nombre || 'Usuario autenticado'}
            </p>
            <p className="text-xs text-slate-500">{user?.email}</p>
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

      {showAutorLoader ? (
        <p className="text-sm text-slate-500 py-4">Cargando ficha de autor...</p>
      ) : (
        <>
          <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {savedAutorData?.nombre || form.nombre || 'Ficha del autor'}
              </h3>
              {(savedAutorData?.nacionalidad_id || form.nacionalidad_id) && (
                <span className="text-xs text-slate-600">
                  {savedAutorData?.nacionalidad_id || form.nacionalidad_id}
                </span>
              )}
            </div>

            <div className="text-xs font-medium uppercase tracking-wide text-amber-800">
              Biografía
            </div>
            <p className="text-sm text-slate-700 whitespace-pre-line">
              {visibleBiografia || 'Todavía no hay una biografía registrada.'}
            </p>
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

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="avatar-file-input" className="block text-xs font-medium text-slate-700">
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

              <div className="flex items-center gap-4">
                {displayAvatarUrl ? (
                  <Image
                    src={displayAvatarUrl}
                    width={60}
                    height={60}
                    alt="Vista previa del avatar"
                    className="w-16 h-16 rounded-full object-cover border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center text-base font-semibold shrink-0">
                    {(form.nombre || user?.name || user?.email || 'A')
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1">
                  <input
                    id="avatar-file-input"
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-amber-100 file:text-amber-900 hover:file:bg-amber-200 cursor-pointer"
                  />
                  {avatarFile ? (
                    <p className="text-[11px] text-slate-600 truncate">
                      Seleccionado: {avatarFile.name}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Se subirá al servidor al pulsar &ldquo;Guardar datos de autor&rdquo;.
                    </p>
                  )}
                </div>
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
                className="scroll-mb-24 py-2 px-4 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white transition-colors"
              >
                {isUploadingAvatar
                  ? 'Subiendo avatar...'
                  : isSaving
                    ? 'Guardando...'
                    : 'Guardar datos de autor'}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

function AuthLoginRegisterForm({ redirectTo = null }) {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetMessages = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMsg('');
    setIsSubmitting(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanNombre = nombre.trim() || cleanEmail.split('@')[0];
    const targetUrl = redirectTo || '/';

    try {
      if (mode === 'register') {
        const res = await fetch(`${API_URL}/users/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre: cleanNombre,
            email: cleanEmail,
            password,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMsg(data.error || 'No se pudo completar el registro.');
          return;
        }
      }

      const loginResult = await signIn('credentials', {
        email: cleanEmail,
        username: cleanEmail,
        password,
        redirect: false,
        callbackUrl: targetUrl,
      });

      if (!loginResult || loginResult.error) {
        setErrorMsg(
          mode === 'register'
            ? 'La cuenta se creó, pero no se pudo iniciar sesión automáticamente. Revisa tu provider credentials.'
            : 'Correo o contraseña incorrectos.'
        );
        return;
      }

      router.replace(targetUrl);
      router.refresh();
    } catch (err) {
      console.error('Error en autenticación:', err);
      setErrorMsg('Error de conexión con el servidor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      await signIn('google', { callbackUrl: redirectTo || '/' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-6 pb-24 sm:pb-6">
      <Image width={60} height={60} src="/img/orpheo.svg" alt="Logo" className="mx-auto h-16 w-16 py-2" />
      <div className="flex gap-2 mb-6 bg-slate-100 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => resetMessages('login')}
          className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
            mode === 'login'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Iniciar sesión
        </button>
        <button
          type="button"
          onClick={() => resetMessages('register')}
          className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
            mode === 'register'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Crear cuenta
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Nombre (opcional)
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Tu nombre o alias"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Correo electrónico
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Contraseña
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {errorMsg && (
          <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="scroll-mb-24 w-full py-2.5 px-4 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white transition-colors"
        >
          {isSubmitting
            ? mode === 'login'
              ? 'Entrando...'
              : 'Creando cuenta...'
            : mode === 'login'
              ? 'Entrar'
              : 'Registrarse'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px bg-slate-200 flex-1" />
        <span className="text-xs text-slate-400">o</span>
        <div className="h-px bg-slate-200 flex-1" />
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={isSubmitting}
        className="w-full py-2.5 px-4 rounded-lg text-sm font-medium border border-slate-300 hover:bg-slate-50 text-slate-800 transition-colors"
      >
        Continuar con Google
      </button>
    </div>
  );
}

export default function AuthForm({
  redirectTo = null,
  logoutCallbackUrl = '/',
  loadingFallback = null,
}) {
  const { data: session, status } = useSession();

  if (status === 'loading') {
    return (
      loadingFallback ?? (
        <div className="max-w-md mx-auto py-8 text-center text-sm text-slate-500">
          Comprobando sesión...
        </div>
      )
    );
  }

  if (status === 'authenticated') {
    return (
      <AuthenticatedComponent
        user={session?.user}
        session={session}
        callbackUrl={logoutCallbackUrl}
      />
    );
  }

  return <AuthLoginRegisterForm redirectTo={redirectTo} />;
}