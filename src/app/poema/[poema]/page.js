import ContentPoem from "@/app/poema/[poema]/_ContentPoem";
import PoemChips from "@/components/PoemChips";
import Link from "next/link";
import Tooltip from "@mui/material/Tooltip";
import { obtenerColorEmocionalOrfeo } from "@/components/Poema/TarjetaPoemaEmocional";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth"; // ajusta a tu ruta real

const BASE_URL = process.env.ORFEOURL || "http://localhost:3000";
const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  (process.env.NODE_ENV === "production"
    ? "https://apipoemas.onrender.com"
    : "http://localhost:4000")
).replace(/\/+$/, "");

function extraerTextoPoema(poemaData, p) {
  if (typeof p?.texto === "string" && p.texto.trim()) {
    return p.texto.trim();
  }
  if (typeof p?.poema_texto === "string" && p.poema_texto.trim()) {
    return p.poema_texto.trim();
  }

  const candidatosEstrofas = [
    poemaData?.estrofas,
    p?.estrofas,
    poemaData?.data?.estrofas,
  ];
  const estrofas = candidatosEstrofas.find(Array.isArray);

  if (estrofas && estrofas.length > 0) {
    const textoDesdeEstrofas = estrofas
      .map((estrofa) => {
        if (typeof estrofa === "string") return estrofa.trim();

        const versos = Array.isArray(estrofa?.versos)
          ? estrofa.versos
          : Array.isArray(estrofa?.lineas)
          ? estrofa.lineas
          : null;

        if (versos) {
          return versos
            .map((verso) => {
              if (typeof verso === "string") return verso.trim();
              return (
                verso?.texto ||
                verso?.verso ||
                verso?.contenido ||
                verso?.linea ||
                ""
              ).trim();
            })
            .filter(Boolean)
            .join("\n");
        }

        return (
          estrofa?.texto ||
          estrofa?.estrofa ||
          estrofa?.contenido ||
          ""
        ).trim();
      })
      .filter(Boolean)
      .join("\n\n");

    if (textoDesdeEstrofas) return textoDesdeEstrofas;
  }

  const versosDirectos = Array.isArray(poemaData?.versos)
    ? poemaData.versos
    : Array.isArray(p?.versos)
    ? p.versos
    : null;

  if (versosDirectos && versosDirectos.length > 0) {
    return versosDirectos
      .map((verso) =>
        typeof verso === "string"
          ? verso.trim()
          : (verso?.texto || verso?.verso || verso?.contenido || "").trim()
      )
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function extraerKeywords(temasClave) {
  if (!temasClave) return [];

  const lista = Array.isArray(temasClave)
    ? temasClave
    : typeof temasClave === "string"
    ? temasClave.split(",")
    : [];

  return lista
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        return (item.nombre || item.tema || item.label || "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

function generarSchemaPoema({ poemaData, poetaData, slug }) {
  const p = poemaData?.poema || poemaData || {};
  const titulo = (p.titulo || "Poema").trim();
  const urlCanonica = `${BASE_URL}/poema/${slug}`;
  const textoCompleto = extraerTextoPoema(poemaData, p);
  const keywords = extraerKeywords(p.temas_clave);

  const autorNombre = (poetaData?.nombre || p.autor_nombre || "").trim();
  const wikidataId = (poetaData?.wikidata_id || p.autor_wikidata_id || "").trim();

  const generoOrForma = (p.forma_estrofica || p.metrica || p.genero || "").trim();
  const coleccionNombre = (p.coleccion_nombre || p.coleccion || "").trim();

  // Dimensiones emocionales propias de Orfeo (escala 0-100)
  const metricasOrfeo = [
    { name: "katarsis", value: p.katarsis },
    { name: "transgresion", value: p.transgresion },
    { name: "eco", value: p.eco },
  ]
    .filter((m) => m.value !== undefined && m.value !== null && m.value !== "")
    .map((m) => ({
      "@type": "PropertyValue",
      name: m.name,
      value: Number.isNaN(Number(m.value)) ? m.value : Number(m.value),
      minValue: 0,
      maxValue: 100,
    }));

  const schema = {
    "@context": "https://schema.org",
    "@type": "Poem",
    "@id": urlCanonica,
    url: urlCanonica,
    name: titulo,
    inLanguage: "es",
    ...(textoCompleto && { text: textoCompleto }),
    ...(keywords.length > 0 && { keywords }),
    ...(generoOrForma && { genre: generoOrForma }),
    ...(coleccionNombre && {
      isPartOf: {
        "@type": "CreativeWorkSeries",
        name: coleccionNombre,
      },
    }),
    ...(autorNombre && {
      author: {
        "@type": "Person",
        name: autorNombre,
        ...(wikidataId && {
          sameAs: wikidataId.startsWith("http")
            ? wikidataId
            : `https://www.wikidata.org/wiki/${wikidataId}`,
        }),
      },
    }),
    ...(metricasOrfeo.length > 0 && { additionalProperty: metricasOrfeo }),
  };

  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

export async function generateMetadata(props) {
  const params = await props.params;
  const poemaId = params.poema.split("-")[params.poema.split("-").length - 1];

  try {
    const resPoema = await fetch(`${API_BASE}/poema/${poemaId}`, { cache: "no-store" });
    const resPoeta = await fetch(`${API_BASE}/poema/${poemaId}/autor`, { cache: "no-store" });

    if (!resPoema.ok || !resPoeta.ok) {
      return { title: "orfeo.io | Poema" };
    }

    const poemaData = await resPoema.json();
    const poetaData = await resPoeta.json();

    const titulo = poemaData?.poema?.titulo || "Poema";
    const autor = poetaData?.nombre || "Autor anónimo";

    const pageTitle = `${titulo} - ${autor} | orfeo.io`;
    const descriptionText = `Lee el poema "${titulo}" escrito por ${autor}. Descubre más poesía en orfeo.io.`;
    const currentUrl = `${BASE_URL}/poema/${params.poema}`;
    const imageShare = `${BASE_URL}/img/default-share.png`;

    return {
      title: pageTitle,
      description: descriptionText,
      alternates: {
        canonical: currentUrl,
      },
      openGraph: {
        title: `${titulo} | Poema de ${autor} | orfeo.io`,
        description: `${titulo} | Poema de ${autor} | orfeo.io`,
        url: currentUrl,
        siteName: "orfeo.io",
        type: "article",
        authors: [autor],
        images: [
          {
            url: imageShare,
            width: 1200,
            height: 630,
            alt: titulo,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: titulo,
        description: `Poema de ${autor}. orfeo.io`,
        images: [imageShare],
      },
    };
  } catch (error) {
    return { title: "orfeo.io | Poesía" };
  }
}

export default async function PagePoem(props) {
  const params = await props.params;
  const poemaId = params.poema.split("-")[params.poema.split("-").length - 1];
  const urlPoema = `${API_BASE}/poema/${poemaId}`;
  const urlPoeta = `${API_BASE}/poema/${poemaId}/autor`;
  const urlRelacionados = `${API_BASE}/poema/${poemaId}/relacionados`;
  const response = await fetch(urlPoema, { method: "GET", cache: "no-store" });
  const responsePoeta = await fetch(urlPoeta, { method: "GET", cache: "no-store" });
  const responseRelacionado = await fetch(urlRelacionados, { method: "GET", cache: "no-store" });

  if (!response.ok) {
    throw new Error("No se pudo cargar el poema");
  }

  const poema = await response.json();
  const poeta = responsePoeta.ok ? await responsePoeta.json() : {};
  const relacionados = responseRelacionado.ok ? await responseRelacionado.json() : [];
  const session = await getServerSession(authOptions);
  const currentUserId = session?.user?.id ?? null;

  console.log('session:', session);
  const esAutorDelPoema = Boolean(
    currentUserId != null &&
      poeta?.usuario_id != null &&
      Number(poeta.usuario_id) === Number(currentUserId)
  );

  console.log('esAutorDelPoema:', esAutorDelPoema, 'currentUserId:', currentUserId, 'poeta.usuario_id:', poeta?.usuario_id);

  const color = obtenerColorEmocionalOrfeo(
    poema?.poema.eco,
    poema.poema.transgresion,
    poema.poema.katarsis
  );

  const schemaPoema = generarSchemaPoema({
    poemaData: poema,
    poetaData: poeta,
    slug: params.poema,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: schemaPoema }}
      />

      <PoemChips temas={poema.poema?.temas_clave} />
      <header
        className="flex flex-col items-center justify-center my-4 px-4 py-2 sticky top-0 z-50 bg-white"
        style={{ top: "var(--height-header)" }}
      >
        <div className="flex items-center gap-3 ">
          
          <div className="flex items-center gap-3 min-w-0 max-w-full">
          <Tooltip
            title={`eco: ${poema.poema.eco} | transgresión: ${poema.poema.transgresion} | katarsis: ${poema.poema.katarsis}`}
            arrow
          >
            <div
              className="w-6 h-6 rounded-full shadow-md flex-shrink-0"
              style={{ backgroundColor: color }}
            ></div>
          </Tooltip>
          <h1
            title={poema.poema.titulo}
            className="text-center text-lg sm:text-2xl uppercase font-serif text-gold tracking-[1.5px] sm:tracking-[3px] leading-snug m-0 min-w-0 break-words line-clamp-4 sm:line-clamp-none"
          >
            {poema.poema.titulo}
          </h1>
          {esAutorDelPoema && (
            <Link
              href={`/editor/${poema.poema.id}`}
              className="text-center text-underline poeta flex mx-auto"
            >
              <i className={`ph ph-pencil ms-2 text-lg`} />
            </Link>
          )}
        </div>
        </div>
        <Link
          href={`/poetas/${poeta.id}`}
          className="text-center text-underline poeta flex mx-auto"
        >
          <img
            src={"/img/soplo.svg"}
            alt=""
            className={"me-2 mt-1"}
            style={{ width: "20px", height: "20px", borderRadius: "100%" }}
          />
          <b>{poeta.nombre}</b>
          <img
            src={"/img/soplo.svg"}
            alt=""
            className={"ms-2 mt-1"}
            style={{
              width: "20px",
              height: "20px",
              borderRadius: "100%",
              transform: "scaleX(-1)",
            }}
          />
        </Link>
      </header>

      <ContentPoem poema={poema} relacionados={relacionados} />
     </>
  );
}