const SITE_URL = (process.env.ORFEOURL || "http://localhost:3000").replace(/\/+$/, "");
const API_URL = (process.env.ORFEOAPI || "http://localhost:4000").replace(/\/+$/, "");

async function fetchList(path, revalidateSeconds) {
  const res = await fetch(`${API_URL}${path}`, {
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(15000),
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
      url: `${SITE_URL}/poetas`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  const [poemasResult, poetasResult] = await Promise.allSettled([
    fetchList("/sitemap/poemas", 3600),
    fetchList("/sitemap/poetas", 86400),
  ]);

  let poemasEntries = [];
  if (poemasResult.status === "fulfilled") {
    poemasEntries = poemasResult.value
      .filter((p) => p?.id != null)
      .map((p) => {
        const lastModified =
          parseValidDate(p.fecha_actualizacion) ?? parseValidDate(p.fecha_creacion);
        return {
          url: `${SITE_URL}/poema/${p.id}`,
          ...(lastModified && { lastModified }),
          changeFrequency: "monthly",
          priority: 0.8,
        };
      });
  } else {
    console.error("Error cargando poemas para sitemap:", poemasResult.reason);
  }

  let poetasEntries = [];
  if (poetasResult.status === "fulfilled") {
    poetasEntries = poetasResult.value
      .filter((a) => a?.id != null)
      .map((a) => {
        const lastModified = parseValidDate(a.fecha_actualizacion);
        return {
          url: `${SITE_URL}/poetas/${a.id}`,
          ...(lastModified && { lastModified }),
          changeFrequency: "monthly",
          priority: 0.7,
        };
      });
  } else {
    console.error("Error cargando poetas para sitemap:", poetasResult.reason);
  }

  return [...staticRoutes, ...poemasEntries, ...poetasEntries];
}