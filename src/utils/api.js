import 'server-only';
import { cookies } from 'next/headers';

const FALLBACK_API_URL = 'https://apipoemas.onrender.com';

export function getApiBaseUrl() {
  const raw =
    process.env.ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
    process.env.NEXT_PUBLIC_POEMAS_API_URL ||
    FALLBACK_API_URL;

  return String(raw)
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\/+$/g, '');
}

export async function getAuthHeaders({ includeJson = true } = {}) {
  const headers = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const cookieStore = await cookies();
    const cookieHeader = cookieStore.toString();
    if (cookieHeader) {
      headers.cookie = cookieHeader;
    }
  } catch {
    // Fuera de un request scope se omite sin romper
  }

  return headers;
}

export async function parseResponse(res) {
  const rawText = await res.text();
  let data = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { rawText };
    }
  }

  if (!res.ok) {
    const err = new Error(
      data?.error || data?.message || `Error HTTP ${res.status}`
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export async function fetchJsonSafe(url, options = {}) {
  const isFormData = options.body instanceof FormData;
  const authHeaders = await getAuthHeaders({ includeJson: !isFormData });

  const res = await fetch(url, {
    ...options,
    headers: {
      ...authHeaders,
      ...(options.headers || {}),
    },
    cache: options.cache ?? 'no-store',
  });

  return parseResponse(res);
}