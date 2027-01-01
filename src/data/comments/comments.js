'use server';

import {getApiBaseUrl,getAuthHeaders,parseResponse} from '@/utils/api';


export async function fetchPoemComments(poemaId) {
  if (!poemaId) {
    throw new Error('poemaId es obligatorio');
  }

  const apiBase = getApiBaseUrl();
  const res = await fetch(`${apiBase}/poema/${poemaId}/comentarios`, {
    cache: 'no-store',
  });

  return parseResponse(res);
}

export async function postPoemComment({ poemaId, body }) {
  if (!poemaId) {
    throw new Error('poemaId es obligatorio');
  }

  const apiBase = getApiBaseUrl();
  const payload = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  const headers = await getAuthHeaders();

  const res = await fetch(`${apiBase}/poema/${poemaId}/comentarios`, {
    method: 'POST',
    headers,
    body: payload,
    cache: 'no-store',
  });

  return parseResponse(res);
}

export async function patchComment({ poemaId, comentarioId, body }) {
  if (!poemaId || !comentarioId) {
    throw new Error('poemaId y comentarioId son obligatorios');
  }

  const apiBase = getApiBaseUrl();
  const payload = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  const headers = await getAuthHeaders();

  const res = await fetch(
    `${apiBase}/poema/${poemaId}/comentarios/${comentarioId}`,
    {
      method: 'PATCH',
      headers,
      body: payload,
      cache: 'no-store',
    }
  );

  return parseResponse(res);
}

export async function deletePoemComment({ poemaId, comentarioId, body }) {
  if (!poemaId || !comentarioId) {
    throw new Error('poemaId y comentarioId son obligatorios');
  }

  const apiBase = getApiBaseUrl();
  const payload = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  const headers = await getAuthHeaders();

  const res = await fetch(
    `${apiBase}/poema/${poemaId}/comentarios/${comentarioId}`,
    {
      method: 'DELETE',
      headers,
      body: payload,
      cache: 'no-store',
    }
  );

  return parseResponse(res);
}