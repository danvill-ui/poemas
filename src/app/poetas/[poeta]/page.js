import Link from "next/link";
import { notFound } from "next/navigation";
import obtenerColorEmocionalPersonalizado from "@/components/functions/poemColor";
import PoemChips from "@/components/PoemChips";
import BiografiaPoeta from "./biografia";

const BASE_URL = "https://orfeo.io";

const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === "production"
    ? "https://apipoemas.onrender.com"
    : "http://localhost:4000")
).replace(/\/+$/, "");

function extraerAnio(valor) {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : "";
  const texto = String(valor).trim();
  const match = texto.match(/^(-?\d{1,4})/);
  return match ? match[1] : "";
}

function crearSlugTitulo(titulo) {
  const limpio = (titulo || "poema").trim().replace(/\s+/g, "-");
  return limpio || "poema";
}

function generarSchemaPoema({ poemasData, poetaData, slug }) {
  const urlCanonica = `${BASE_URL}/poeta/${slug}`;
  const biografia = (poetaData?.biografia_completa || poetaData?.biografia || "").trim();
  const imagenUrl = (poetaData?.imagen_url || "").trim();
  const fechaNacimiento = (poetaData?.fecha_nacimiento || "").trim();
  const fechaFallecimiento = (poetaData?.fecha_fallecimiento || "").trim();
  const autorNombre = (poetaData?.nombre || "").trim();
  const wikidataId = (poetaData?.wikidata_id || "").trim();
  const obras = Array.isArray(poemasData) ? poemasData : [];

  const schema = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": urlCanonica,
    url: urlCanonica,
    name: autorNombre ? `${autorNombre} - Poeta` : "Poeta",
    inLanguage: "es",
    ...(autorNombre && {
      mainEntity: {
        "@type": "Person",
        "@id": `${urlCanonica}#person`,
        name: autorNombre,
        jobTitle: "Poeta",
        url: urlCanonica,
        ...(biografia && { description: biografia }),
        ...(imagenUrl && { image: imagenUrl }),
        ...(fechaNacimiento && { birthDate: fechaNacimiento }),
        ...(fechaFallecimiento && { deathDate: fechaFallecimiento }),
        ...(wikidataId && {
          sameAs: wikidataId.startsWith("http")
            ? wikidataId
            : `https://www.wikidata.org/wiki/${wikidataId}`,
        }),
        ...(obras.length > 0 && {
          workExample: obras.map((obra) => ({
            "@type": "CreativeWork",
            "@id": `${BASE_URL}/poema/${crearSlugTitulo(obra.titulo)}-${obra.id}`,
            name: obra.titulo || "Poema",
            url: `${BASE_URL}/poema/${crearSlugTitulo(obra.titulo)}-${obra.id}`,
          })),
        }),
      },
    }),
  };

  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

async function fetchPoetaYPoemas(poetaId) {
  const urlPoeta = `${API_BASE}/poeta/${poetaId}`;
  const urlListPoemas = `${API_BASE}/poeta/${poetaId}/poemas`;

  const [response, responseList] = await Promise.all([
    fetch(urlPoeta, { method: "GET", cache: "no-store" }),
    fetch(urlListPoemas, { method: "GET", cache: "no-store" }),
  ]);

  if (response.status === 404) {
    return { notFound: true };
  }

  if (!response.ok || !responseList.ok) {
    throw new Error(
      `No se pudo cargar el poeta (${response.status}/${responseList.status})`
    );
  }

  const [poeta, listPoemas] = await Promise.all([
    response.json(),
    responseList.json(),
  ]);

  return {
    notFound: false,
    poeta,
    listPoemas: Array.isArray(listPoemas) ? listPoemas : [],
  };
}

export async function generateMetadata(props) {
  const params = await props.params;
  const poetaId = params.poeta;

  try {
    const resPoeta = await fetch(`${API_BASE}/poeta/${poetaId}`, { cache: "no-store" });
    if (!resPoeta.ok) {
      return { title: "orfeo.io | Poesía" };
    }

    const poetaData = await resPoeta.json();
    const autor = poetaData?.nombre || "Autor anónimo";

    const pageTitle = `${autor} | orfeo.io`;
    const descriptionText = `Documento dedicado al poeta "${autor}". Descubre más poesía en orfeo.io.`;
    const currentUrl = `${BASE_URL}/poeta/${poetaId}`;
    const imageShare = `${BASE_URL}/img/default-share.png`;
    const imagenFinal = poetaData?.imagen_url || imageShare;

    return {
      title: pageTitle,
      description: descriptionText,
      alternates: {
        canonical: currentUrl,
      },
      openGraph: {
        title: pageTitle,
        description: pageTitle,
        url: currentUrl,
        siteName: "orfeo.io",
        type: "article",
        authors: [autor],
        images: [
          {
            url: imagenFinal,
            width: 1200,
            height: 630,
            alt: poetaData?.nombre || autor,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: autor,
        description: `Poeta ${autor}. orfeo.io`,
        images: [imagenFinal],
      },
    };
  } catch (error) {
    console.error("Error fetching poet data:", error);
    return { title: "orfeo.io | Poesía" };
  }
}

export default async function PagePoem(props) {
  const params = await props.params;
  const poetaId = params.poeta;

  const data = await fetchPoetaYPoemas(poetaId);
  if (data.notFound) {
    notFound();
  }

  const { poeta, listPoemas } = data;

  const color = obtenerColorEmocionalPersonalizado(
    poeta?.media_eco,
    poeta?.media_transgresion,
    poeta?.media_katarsis
  );

  const schemaPoeta = generarSchemaPoema({
    poemasData: listPoemas,
    poetaData: poeta,
    slug: poetaId,
  });

  const anioNacimiento = extraerAnio(poeta?.fecha_nacimiento);
  const anioFallecimiento =
    extraerAnio(poeta?.anio_fallecimiento || poeta?.fecha_fallecimiento) || "-";

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: schemaPoeta }}
      />
      <span className="block h-1 w-full" style={{ backgroundColor: color }} />

      <h1
        className="text-center text-2xl !text-gold mb-3 uppercase font-serif my-3"
        style={{ letterSpacing: "3px" }}
      >
        {poeta?.nombre}
      </h1>

      {/* Vertical en móvil, izquierda (imagen + datos) y derecha (biografía) en md+ */}
      <div className="container mx-auto px-4 my-6">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
          <div className="flex flex-col items-center shrink-0">
            {poeta?.imagen_url && (
              <img
                src={poeta.imagen_url}
                alt={poeta.nombre || "Poeta"}
                className="mx-auto border-4 border-gold rounded-2xl shadow-xl max-w-[200px] w-full object-cover mb-3"
              />
            )}
            <div className="text-center">
              {poeta?.nombre_pais && <b className="me-2">{poeta.nombre_pais}</b>}
              {(anioNacimiento || anioFallecimiento !== "-") && (
                <small>
                  {anioNacimiento || "?"} - {anioFallecimiento}
                </small>
              )}
            </div>
          </div>

          <div className="flex-1 min-w-0 w-full">
            <BiografiaPoeta
              biografiaPoeta={poeta?.biografia_completa ?? poeta?.biografia}
            />
          </div>
        </div>
      </div>

      <h2 className="container text-bold mt-8 mb-4">
        <b>Poemas</b>
      </h2>

      {/* Contenedor adaptado con scroll horizontal en móvil y grid en escritorio */}
      <div className="container mx-auto px-4 my-4">
        <ul className="flex sm:grid overflow-x-auto sm:overflow-x-visible snap-x snap-mandatory sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pb-4 sm:pb-0 scrollbar-thin">
          {listPoemas.map((el) => {
            const colorPoema = obtenerColorEmocionalPersonalizado(
              el?.eco,
              el?.transgresion,
              el?.katarsis
            );
            const slugTitulo = crearSlugTitulo(el?.titulo);
            const tooltipTexto = `eco: ${el?.eco ?? "-"} | transgresión: ${el?.transgresion ?? "-"} | katarsis: ${el?.katarsis ?? "-"}`;

            return (
              <li
                key={el.id}
                className="border border-gold/30 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-gold/5 flex flex-col items-center text-center p-4 flex-shrink-0 sm:flex-shrink w-[40vw] sm:w-auto snap-start relative"
              >
                <Link
                  href={`/poema/${slugTitulo}-${el.id}`}
                  className="w-full flex flex-col items-center"
                >
                  <div
                    title={tooltipTexto}
                    aria-label={tooltipTexto}
                    className="w-12 h-12 rounded-full shadow-inner my-2 border border-gold/40 flex-shrink-0"
                    style={{ backgroundColor: colorPoema }}
                  />

                  <h3 className="font-bold text-onyx font-serif text-sm sm:text-base line-clamp-2 my-2">
                    {el?.titulo || "Sin título"}
                  </h3>

                  {el?.verso_aleatorio && (
                    <p className="my-2 text-xs text-onyx/70 mb-2 italic">
                      {el.verso_aleatorio}
                    </p>
                  )}

                  <PoemChips temas={el?.temas_clave} />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}