const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === 'production'
    ? 'https://apipoemas.onrender.com'
    : 'http://localhost:4000')
).replace(/\/+$/, '');

function parsePoemaId(rawId) {
  if (!rawId) return null;
  const lastSegment = String(rawId).trim().split('-').pop();
  const num = Number(lastSegment);
  return Number.isFinite(num) && num > 0 ? num : null;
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

export function crearWorkspaceVacio() {
  return {
    isNewDraft: true,
    poem: { id: null, title: 'Poema sin título', autor_id: null, usuario_id: null, contenido: '' },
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
    commits = formatearVersiones(verData?.versions || []);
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
  modoDirecto = false,
  sinVersiones = false,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  const res = await fetch(`${API_BASE}/poema/guardar-version`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      ...(email ? { email: String(email).trim().toLowerCase() } : {}),
      poemId: cleanPoemId,
      titulo,
      contenido,
      plainText: contenido,
      editorStateJSON,
      modoDirecto: Boolean(modoDirecto),
      sinVersiones: Boolean(sinVersiones),
    }),
  });

  console.log(`Guardando versión para poema ${cleanPoemId}:`, res.status, res.statusText);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Error al guardar la versión');
  }

  return {
    poemId: data.poemId,
    titulo: data.titulo,
    estado: data.estado,
    savedVersion: data.savedVersion,
    commits: formatearVersiones(data.versions || []),
  };
}

export async function publicarVersionPoemaService({
  userId = 1,
  email = null,
  poemId,
  versionId = null,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  if (!cleanPoemId) {
    throw new Error('ID de poema inválido para publicar');
  }

  const cleanVersionId =
    versionId && !String(versionId).startsWith('actual-') ? Number(versionId) : null;

  const res = await fetch(`${API_BASE}/poema/${cleanPoemId}/publicar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      ...(email ? { email: String(email).trim().toLowerCase() } : {}),
      versionId: cleanVersionId,
    }),
  });

  console.log(`Publicando versión para poema ${cleanPoemId}:`, res.status, res.statusText);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Error al publicar la versión');
  }

  return data;
}

export async function publicarPoemaDirectoService({
  userId = 1,
  email = null,
  poemId,
  titulo,
  contenido,
  editorStateJSON = null,
}) {
  const cleanPoemId = parsePoemaId(poemId);
  if (!cleanPoemId) {
    throw new Error('ID de poema inválido para publicar');
  }

  const res = await fetch(`${API_BASE}/poema/${cleanPoemId}/publicar-directo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId,
      ...(email ? { email: String(email).trim().toLowerCase() } : {}),
      titulo,
      contenido,
      plainText: contenido,
      editorStateJSON,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detalle = data?.detalle ? `: ${data.detalle}` : '';
    throw new Error(`${data?.error || 'Error al publicar el poema directamente'}${detalle}`);
  }

  return data;
}