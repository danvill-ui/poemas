import { NextResponse } from 'next/server';

export async function GET(request) {
  try {
    // 1. Extraer los parámetros de la URL
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q') || '';
    const temas = searchParams.get('temas') || searchParams.get('tema') || '';
    const limit = searchParams.get('limit') || '20';
    const offset = searchParams.get('offset') || '0';

    // 2. Obtener la URL base del backend
    const orfeoApiUrl = (
      process.env.ORFEOAPI ||
      (process.env.NODE_ENV === 'production'
        ? 'https://apipoemas.onrender.com'
        : 'http://localhost:4000')
    ).replace(/\/+$/, '');

    // 3. Construir la URL hacia Express
    const backendParams = new URLSearchParams({ limit, offset });
    if (query) backendParams.set('q', query);
    if (temas) backendParams.set('temas', temas);
    const url = `${orfeoApiUrl}/poema/search?${backendParams.toString()}`;

    // 4. Hacer la petición al backend
    const response = await fetch(url, { cache: 'no-store' });
    
    if (!response.ok) {
      return NextResponse.json({ error: 'Error en el servidor backend' }, { status: response.status });
    }

    const data = await response.json();

    // 5. Retornar la respuesta al cliente
    return NextResponse.json(data, { status: 200 });

  } catch (error) {
    console.error('🔥 Error en el proxy de búsqueda de poemas:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}