const FALLBACK_API_URL = "https://apipoemas.onrender.com";

function getApiBaseUrl() {
  const raw =
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;
  return String(raw).trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
}

async function fetchJsonSafe(url, options) {
    debugger
  const res = await fetch(url, options);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

const handleWordClick = useCallback(async (rawWord) => {
  const palabra = String(rawWord || '').trim().toLowerCase();
  if (!palabra) return;

  const baseUrl = getApiBaseUrl(); // p.ej. http://localhost:4000
  const encoded = encodeURIComponent(palabra);

  // 1. Busca en BD; si no está, el backend consulta RAE y lo guarda en BD
  const baseRes = await fetchJsonSafe(`${baseUrl}/palabra/${encoded}`, {
    cache: 'no-store',
  });

  if (!baseRes.ok) {
    console.warn('[RAE] No se pudo obtener/hidratar la palabra:', {
      palabra,
      status: baseRes.status,
      error: baseRes.networkError || baseRes.data?.error,
    });
    return;
  }

  console.log('[RAE] Origen de datos:', baseRes.data?.source); // 'db' o 'rae'

  // 2. Ahora que ya existe en BD, consulta los endpoints de detalle en paralelo
  const [acepciones, sinonimos, antonimos, origen, personaVerbal] = await Promise.all([
  
    fetchJsonSafe(`${baseUrl}/palabra/${encoded}/sinonimos`, { cache: 'no-store' }),
    fetchJsonSafe(`${baseUrl}/palabra/${encoded}/antonimos`, { cache: 'no-store' }),
     fetchJsonSafe(`${baseUrl}/palabra/${encoded}/acepciones`, { cache: 'no-store' }),
    fetchJsonSafe(`${baseUrl}/palabra/${encoded}/origen`, { cache: 'no-store' }),
    fetchJsonSafe(`${baseUrl}/palabra/${encoded}/persona-verbal`, { cache: 'no-store' }),
  ]);

  console.log('Acepciones:', acepciones.ok ? acepciones.data?.acepciones : acepciones.status);
  console.log('Sinónimos:', sinonimos.ok ? sinonimos.data?.sinonimos : sinonimos.status);
  console.log('Antónimos:', antonimos.ok ? antonimos.data?.antonimos : antonimos.status);
  console.log('Origen:', origen.ok ? origen.data?.origen : origen.status);
  console.log(
    'Persona verbal:',
    personaVerbal.ok ? personaVerbal.data : personaVerbal.status
  );
}, []);