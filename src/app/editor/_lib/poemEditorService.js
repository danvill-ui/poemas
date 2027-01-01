const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === 'production'
    ? 'https://apipoemas.onrender.com'
    : 'http://localhost:4000')
).replace(/\/+$/, '');

export const HITOS_VITALES = [
  'nacimiento',
  'matrimonio',
  'duelo',
  'muerte',
  'amor',
  'amistad',
  'guerra',
  'naturaleza',
  'viaje',
  'religión',
];

const MAX_TAGS = 10;

function parsePoemaId(rawId) {
  if (!rawId) return null;
  const lastSegment = String(rawId).trim().split('-').pop();
  const num = Number(lastSegment);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function normalizeHitoVital(value) {
  if (value === null || value === undefined) return '';
  const clean = String(value).trim().toLowerCase();
  if (!clean) return '';
  const normalized = clean === 'religion' ? 'religión' : clean;
  return HITOS_VITALES.includes(normalized) ? normalized : '';
}

function normalizeRawList(input) {
  let rawList = [];
  if (Array.isArray(input)) {
    rawList = input;
  } else if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        rawList = Array.isArray(parsed) ? parsed : trimmed.split(',');
      } catch (_) {
        rawList = trimmed.split(',');
      }
    } else {
      rawList = trimmed.split(',');
    }
  }

  return Array.from(
    new Set(
      rawList
        .map((t) => (typeof t === 'string' ? t : t?.nombre ?? t?.tema ?? t?.tag ?? ''))
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

/**
 * Extrae el hito vital (si está en la posición 0) y el resto de tags desde temas_clave.
 */
export function splitTemasClave(input, maxTags = MAX_TAGS) {
  const cleanList = normalizeRawList(input);
  const firstAsHito = normalizeHitoVital(cleanList[0]);

  if (firstAsHito) {
    return {
      hitoVital: firstAsHito,
      tags: cleanList.slice(1, 1 + maxTags),
    };
  }

  return {
    hitoVital: '',
    tags: cleanList.slice(0, maxTags),
  };
}

/**
 * Compone el array JSONB temas_clave colocando hito_vital siempre en la posición 0.
 */
export function composeTemasClave(hitoVital, tags = [], maxTags = MAX_TAGS) {
  const hito = normalizeHitoVital(hitoVital);
  const rest = normalizeRawList(tags)
    .filter((t) => t !== hito)
    .slice(0, maxTags);

  return hito ? [hito, ...rest] : rest;
}

function estrofasATextoPlano(estrofas = []) {
  if (!Array.isArray(estrofas) || estrofas.length === 0) return '';
  return estrofas
    .map((estrofa) =>
      (estrofa.versos || [])
        .map((verso) => verso.contenido ?? '')
        .join('\n')
    )
    .join('\n\n');
}

function formatearVersiones(versions = []) {
  return versions.map((v, idx) => {
    const fecha = v.fecha_version
      ? new Date(v.fecha_version).toLocaleString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

    return {
      id: v.id,
      message: fecha
        ? `Versión ${versions.length - idx} (${fecha})`
        : `Versión ${versions.length - idx}`,
      plain_text: v.contenido ?? '',
      editor_state: null,
    };
  });
}

function buildAuthBody(userId, email) {
  const normalizedEmail = email ? String(email).trim().toLowerCase() : null;
  return {
    userId,
    ...(normalizedEmail ? { email: normalizedEmail } : {}),
  };
}

function resolveTemasPayload(hito_vital, temas, temas_clave) {
  const rawTemas = temas_clave !== undefined ? temas_clave : temas;
  if (hito_vital === undefined && rawTemas === undefined) {
    return undefined;
  }

  // Si no pasaron hito_vital explícito, respetamos el que pudiera venir en rawTemas[0]
  if (hito_vital === undefined) {
    const { hitoVital: hitoInList, tags: tagsInList } = splitTemasClave(rawTemas);
    return composeTemasClave(hitoInList, tagsInList);
  }

  return composeTemasClave(hito_vital, rawTemas ?? []);
}

export function crearWorkspaceVacio() {
  return {
    isNewDraft: true,
    poem: {
      id: null,
      title: 'Poema sin título',
      autor_id: null,
      usuario_id: null,
      contenido: '',
      hito_vital: null,
      temas_clave: [],
    },
    commits: [],
  };
}

export async function cargarPoemaEditorService(rawPoemaId, userId = 1, email = null) {
  const poemaId = parsePoemaId(rawPoemaId);
  console.log('Cargando poema editor para ID:', poemaId, 'Usuario:', userId);
  if (!poemaId) {
    return crearWorkspaceVacio();
  }

  const poemaRes = await fetch(`${API_BASE}/poema/${poemaId}`, {
    method: 'GET',
    cache: 'no-store',
  });

  if (poemaRes.status === 404) {
    return null;
  }

  const poemaData = await poemaRes.json();
  if (!poemaRes.ok) {
    throw new Error(poemaData?.error || 'Error al cargar el poema');
  }

  const poemaRow = poemaData?.poema || {};
  const titulo = poemaRow?.titulo || 'Poema sin título';
  const textoActual = estrofasATextoPlano(poemaData?.estrofas);

  const { hitoVital, tags } = splitTemasClave(
    poemaRow?.temas_clave ?? poemaRow?.temas ?? []
  );
  const temasNormalizados = composeTemasClave(hitoVital, tags);

  const effectiveUserId = userId ?? 1;
  const queryParams = { userId: String(effectiveUserId) };
  if (email) queryParams.email = String(email).trim().toLowerCase();
  const query = new URLSearchParams(queryParams);

  const verRes = await fetch(`${API_BASE}/poema/${poemaId}/versiones?${query.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });

  let commits = [];
  if (verRes.ok) {
    const verData = await verRes.json();
    const rawVersions = verData?.versions || verData?.versiones || [];
    commits = formatearVersiones(rawVersions);
  } else {
    console.warn('Error al obtener versiones:', verRes.status, await verRes.text());
  }

  if (commits.length === 0 && textoActual) {
    commits.push({
      id: `actual-${poemaId}`,
      message: 'Versión actual',
      plain_text: textoActual,
      editor_state: null,
    });
  }

  return {
    isNewDraft: false,
    poem: {
      id: poemaRow?.id ?? poemaId,
      title: titulo,
      titulo,
      estado: poemaRow?.estado ?? 'borrador',
      autor_id: poemaRow?.autor_id ?? null,
      usuario_id: poemaRow?.usuario_id ?? null,
      contenido: textoActual,
      hito_vital: hitoVital || null,
      temas_clave: temasNormalizados,
    },
    commits,
  };
}

export async function guardarVersionPoemaService({
  userId = 1,
  email = null,
  poemId = null,
  titulo,
  contenido,
  editorStateJSON = null,
  hito_vital = undefined,
  temas = undefined,
  temas_clave = undefined,
  modoDirecto = false,
  sinVersiones = false,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  const temasFinales = resolveTemasPayload(hito_vital, temas, temas_clave);

  const res = await fetch(`${API_BASE}/poema/guardar-version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...buildAuthBody(userId, email),
      poemId: cleanPoemId,
      titulo,
      contenido,
      plainText: contenido,
      editorStateJSON,
      ...(temasFinales !== undefined
        ? { temas: temasFinales, temas_clave: temasFinales }
        : {}),
      modoDirecto: Boolean(modoDirecto),
      sinVersiones: Boolean(sinVersiones),
    }),
  });

  console.log(`Guardando versión para poema ${cleanPoemId}:`, res.status, res.statusText);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Error al guardar la versión');
  }

  const savedTemasSource = data.temas_clave ?? data.temas ?? temasFinales ?? [];
  const { hitoVital: savedHito, tags: savedTags } = splitTemasClave(savedTemasSource);

  const rawVersions = data.versions || data.versiones || [];

  return {
    poemId: data.poemId ?? data.poemaId ?? data.id ?? cleanPoemId,
    titulo: data.titulo ?? titulo,
    estado: data.estado,
    hito_vital: savedHito || null,
    temas_clave: composeTemasClave(savedHito, savedTags),
    savedVersion: data.savedVersion ?? data.version ?? null,
    commits: formatearVersiones(rawVersions),
  };
}

export async function publicarVersionPoemaService({
  userId = 1,
  email = null,
  poemId,
  versionId = null,
  hito_vital = undefined,
  temas = undefined,
  temas_clave = undefined,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  if (!cleanPoemId) {
    throw new Error('ID de poema inválido para publicar');
  }

  const cleanVersionId =
    versionId && !String(versionId).startsWith('actual-') ? Number(versionId) : null;
  const temasFinales = resolveTemasPayload(hito_vital, temas, temas_clave);

  const res = await fetch(`${API_BASE}/poema/${cleanPoemId}/publicar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...buildAuthBody(userId, email),
      versionId: cleanVersionId,
      ...(temasFinales !== undefined
        ? { temas: temasFinales, temas_clave: temasFinales }
        : {}),
    }),
  });

  console.log(`Publicando versión para poema ${cleanPoemId}:`, res.status, res.statusText);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Error al publicar la versión');
  }

  const savedTemasSource = data.temas_clave ?? data.temas ?? temasFinales ?? [];
  const { hitoVital: savedHito, tags: savedTags } = splitTemasClave(savedTemasSource);

  return {
    ...data,
    hito_vital: savedHito || null,
    temas_clave: composeTemasClave(savedHito, savedTags),
  };
}

export async function publicarPoemaDirectoService({
  userId = 1,
  email = null,
  poemId,
  titulo,
  contenido,
  editorStateJSON = null,
  hito_vital = undefined,
  temas = undefined,
  temas_clave = undefined,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  if (!cleanPoemId) {
    throw new Error('ID de poema inválido para publicar');
  }

  const temasFinales = resolveTemasPayload(hito_vital, temas, temas_clave);

  const res = await fetch(`${API_BASE}/poema/${cleanPoemId}/publicar-directo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...buildAuthBody(userId, email),
      titulo,
      contenido,
      plainText: contenido,
      editorStateJSON,
      ...(temasFinales !== undefined
        ? { temas: temasFinales, temas_clave: temasFinales }
        : {}),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detalle = data?.detalle ? `: ${data.detalle}` : '';
    throw new Error(`${data?.error || 'Error al publicar el poema directamente'}${detalle}`);
  }

  const savedTemasSource = data.temas_clave ?? data.temas ?? temasFinales ?? [];
  const { hitoVital: savedHito, tags: savedTags } = splitTemasClave(savedTemasSource);

  return {
    ...data,
    hito_vital: savedHito || null,
    temas_clave: composeTemasClave(savedHito, savedTags),
  };
}

export async function crearYPublicarPoemaService({
  userId = 1,
  email = null,
  poemId = null,
  versionId = null,
  titulo,
  contenido,
  editorStateJSON = null,
  hito_vital = undefined,
  temas = undefined,
  temas_clave = undefined,
  modoDirecto = false,
  sinVersiones = false,
}) {
  let targetPoemId = parsePoemaId(poemId);
  let targetVersionId = versionId;

  if (!targetPoemId) {
    const saved = await guardarVersionPoemaService({
      userId,
      email,
      poemId: null,
      titulo,
      contenido,
      editorStateJSON,
      hito_vital,
      temas,
      temas_clave,
      modoDirecto,
      sinVersiones,
    });

    targetPoemId = parsePoemaId(saved?.poemId);
    if (!targetPoemId) {
      throw new Error('No se pudo obtener el ID del poema recién creado');
    }

    targetVersionId =
      saved?.savedVersion?.id ??
      saved?.commits?.[0]?.id ??
      null;
  }

  if (modoDirecto) {
    const published = await publicarPoemaDirectoService({
      userId,
      email,
      poemId: targetPoemId,
      titulo,
      contenido,
      editorStateJSON,
      hito_vital,
      temas,
      temas_clave,
    });
    return {
      ...published,
      poemId: published?.poemId ?? published?.poemaId ?? targetPoemId,
    };
  }

  const published = await publicarVersionPoemaService({
    userId,
    email,
    poemId: targetPoemId,
    versionId: targetVersionId,
    hito_vital,
    temas,
    temas_clave,
  });

  return {
    ...published,
    poemId: published?.poemId ?? published?.poemaId ?? targetPoemId,
  };
}