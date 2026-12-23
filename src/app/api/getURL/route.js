export async function GET() {
  // El servidor de Next.js lee la variable de servidor sin problema
  const apiUrl = process.env.ORFEOAPI;

  // Devolvemos un objeto claro
  return Response.json({ 
    orfeoApiUrl: apiUrl || "NO_CONFIGURADO",
    debug_env: process.env.ORFEOAPI ? "Encontrada" : "No encontrada"
  });
}