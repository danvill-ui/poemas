const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
const API_URL = (process.env.ORFEOAPI || "http://localhost:4000").replace(/\/+$/, "");

async function fetchList(path, revalidateSeconds) {
  const res = await fetch(`${API_URL}${path}`, {
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Error al consultar ${path}: ${res.status}`);
  }

  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

function parseValidDate(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap() {
  const staticRoutes = [
    {
      url: `${SITE_URL}/`,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/poemas`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/poeta`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  try {
    const [poemas, poetas] = await Promise.all([
      fetchList("/sitemap/poemas", 3600),
      fetchList("/sitemap/poetas", 86400),
    ]);

    const poemasEntries = poemas
      .filter((p) => p?.id != null)
      .map((p) => {
        const lastModified = parseValidDate(p.fecha_creacion);
        return {
          url: `${SITE_URL}/poema/${p.id}`,
          ...(lastModified && { lastModified }),
          changeFrequency: "monthly",
          priority: 0.8,
        };
      });

    const poetasEntries = poetas
      .filter((a) => a?.id != null)
      .map((a) => ({
        url: `${SITE_URL}/poetas/${a.id}`,
        changeFrequency: "monthly",
        priority: 0.7,
      }));

    return [...staticRoutes, ...poemasEntries, ...poetasEntries];
  } catch (error) {
    console.error("Error generando sitemap:", error);
    return staticRoutes;
  }
}