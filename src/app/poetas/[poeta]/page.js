'use server'
import Link from "next/link";
import obtenerColorEmocionalPersonalizado from "@/components/functions/poemColor";
import PoemChips from "@/components/PoemChips";
import BiografiaPoeta from "./biografia";
import Tooltip from "@mui/material/Tooltip";


function generarSchemaPoema({ poemasData, poetaData, slug }) {
  //const p = poemaData?.poema || poemaData || {};
 // const titulo = (p.titulo || "Poeta").trim();
  const BASE_URL = "https://orfeo.io";
  const urlCanonica = `${BASE_URL}/poetas/${slug}`;
  //const textoCompleto = extraerTextoPoema(poemaData, p);
  //const keywords = extraerKeywords(p.temas_clave);
  const biografia = (poetaData?.biografia_completa || "").trim();
  const imagenUrl = (poetaData?.imagen_url || "").trim();
  const fechaNacimiento = (poetaData?.fecha_nacimiento || "").trim();
  const fechaFallecimiento = (poetaData?.fecha_fallecimiento || "").trim();
  //const nacionalidad = (poetaData?.nacionalidad || "").trim();

  const autorNombre = (poetaData?.nombre || "").trim();
  //const autorId = poetaData?.id || p.autor_id;
  const wikidataId = (poetaData?.wikidata_id ||  "").trim();

 // const generoOrForma = (p.forma_estrofica || p.metrica || p.genero || "").trim();
 // const coleccionNombre = (p.coleccion_nombre || p.coleccion || "").trim();

 const schema = {
  "@context": "https://schema.org",
  "@type": "ProfilePage",
  "@id": urlCanonica,
  url: urlCanonica,
  name: autorNombre ? `${autorNombre} - Poeta` : titulo,
  inLanguage: "es",
  ...(autorNombre && {
    mainEntity: {
      "@type": "Person",
      "@id": `${urlCanonica}#person`, // Mismo @id que usas en los poemas
      name: autorNombre,
      jobTitle: "Poeta",
      url: urlCanonica,
      ...(biografia && { description: biografia }),
      ...(imagenUrl && { image: imagenUrl }),
      ...(fechaNacimiento && { birthDate: fechaNacimiento }),
      ...(fechaFallecimiento && { deathDate: fechaFallecimiento }),
     // ...(nacionalidad && { nationality: nacionalidad }),
      ...(wikidataId && {
        sameAs: wikidataId.startsWith("http")
          ? wikidataId
          : `https://wikidata.org{wikidataId}`,
      }),
      // Opcional: listar sus poemas destacados o poemarios en esta página
      ...(poemasData?.length > 0 && {
        workExample: poemasData.map((obra) => ({
          "@type": "CreativeWork",
          "@id": `${BASE_URL}/poemas/${obra.id}`,
          name: obra.titulo,
          url: `${BASE_URL}/poemas/${obra.id}`,
        })),
      }),
    },
  }),
};


  return JSON.stringify(schema).replace(/</g, "\\u003c");
}


export async function generateMetadata(props) {
  const params = await props.params;
  const poetaId = params.poeta;
  
  try {
    const resPoeta = await fetch(`${process.env.ORFEOAPI}/poeta/${poetaId}`, { cache: "no-cache" });

    const poetaData = await resPoeta.json();

    console.log('poetaData', poetaData);

    const autor = poetaData?.nombre || "Autor anónimo";
    
    // Título limpio para la pestaña del navegador y OpenGraph principal
    const pageTitle = `${autor} | orfeo.io`;
    const descriptionText = `Documento dedicado al poeta  "${autor}" . Descubre más poesía en orfeo.io.`;
    const baseUrl =  'https://orfeo.io';
    const currentUrl = `${baseUrl}/poeta/${params.poeta}`;
    const imageShare = `${baseUrl}/img/default-share.png`;



    return {
      title: pageTitle,
      description: descriptionText,
      openGraph: {
        title:`${autor} | orfeo.io`, // 💡 Forzamos a que el título principal de la tarjeta sea estrictamente el nombre del poeta
        description: `${autor} | orfeo.io`,
        url: currentUrl,
        siteName: 'orfeo.io',
        type: 'article',
        authors: [autor],
        images: [
          {
            url: poetaData.imagen_url,
            width: 1200,
            height: 630,
            alt: poetaData.nombre,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: autor,
        description: `Poeta ${autor}. orfeo.io`,
        images: [imageShare],
      },
    };
  } catch (error) {
    console.error('Error fetching poet data:', error);
    return { title: "orfeo.io | Poesía" };
  }
}


export default async function PagePoem(props) {
  console.log('env', process.env.ORFEOAPI)
  const params = await props.params;
  const poetaId = await params.poeta
  const urlPoeta = `${process.env.ORFEOAPI}/poeta/${poetaId}/`
  const urlListPoemas = `${process.env.ORFEOAPI}/poeta/${poetaId}/poemas`
  
  const response = await fetch(urlPoeta, {
    method: "GET",
    cache: "no-cache"
  });
  
  const responseList = await fetch(urlListPoemas, {
    method: "GET",
    cache: "no-cache"
  });

  if (!responseList.ok) {
    throw new Error("No se pudo cargar el poema");
  }

  const poeta = await response.json();
  const listPoemas = await responseList.json();
  const color = obtenerColorEmocionalPersonalizado(poeta.media_eco, poeta.media_transgresion, poeta.media_katarsis)
  
 const schemaPoeta = generarSchemaPoema({
    poemasData: listPoemas,
    poetaData: poeta,
    slug: params.poeta,
  });

  return (
    <>
    <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: schemaPoeta }}
      />
      <span className={'p-4'} style={{ backgroundColor: color }} />

      <h1 className="text-center text-2xl !text-gold mb-3 uppercase font-serif my-3" style={{ letterSpacing: '3px' }}>
        {poeta.nombre}
      </h1>
      
      <img src={poeta.imagen_url} className={'mx-auto'} style={{ maxWidth: '200px' }} />
      
      <nav className={'text-center my-3'}>
        <b className={'me-2'}>{poeta.nombre_pais}</b>
        <small>{poeta.anio_nacimiento} - {poeta.anio_fallecimiento || '-'}</small>
      </nav>
      
      <BiografiaPoeta biografiaPoeta={poeta.biografia_completa} />
      
      <h2 className={'container text-bold mt-8 mb-4'}><b>Orfeo estudió</b></h2>
      
      {/* Contenedor adaptado con scroll horizontal en móvil (dos y medio) y grid en desktop */}
      <div className="container mx-auto px-4">
        <ul className="flex sm:grid overflow-x-auto sm:overflow-x-visible snap-x snap-mandatory sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pb-4 sm:pb-0 scrollbar-thin">
          {listPoemas.map((el) => {
            const colorPoema = obtenerColorEmocionalPersonalizado(el.eco, el.transgresion, el.katarsis);
            return (
              <li 
                key={el.id} 
                className="border border-gold/30 rounded-lg shadow-sm hover:shadow-md transition-shadow bg-gold/5 flex flex-col items-center text-center p-4 flex-shrink-0 sm:flex-shrink w-[40vw] sm:w-auto snap-start relative"
              >
                <Link href={`/poema/${el.titulo.replaceAll(' ', '-')}-${el.id}`} className="w-full flex flex-col items-center">
                  {/* Círculo superior con el color emocional del poema */}
                   <Tooltip title={`eco: ${el.eco} | transgresión: ${el.transgresion} | katarsis: ${el.katarsis}`} arrow>
                  <div 
                    className="w-12 h-12 rounded-full shadow-inner my-2 border border-gold/40 flex-shrink-0" 
                    style={{ backgroundColor: colorPoema }}
                  />
                  </Tooltip>

                  <h3 className="font-bold text-onyx font-serif text-sm sm:text-base line-clamp-2 my-2">{el.titulo}</h3>
                  <PoemChips temas={el.temas_clave} />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}