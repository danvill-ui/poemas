import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const alt = "Poema en orfeo.io";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const BASE_URL = (process.env.ORFEOURL || "https://orfeo.io").replace(/\/+$/, "");
const API_BASE = (
  process.env.NEXT_PUBLIC_ORFEOAPI_URL ||
  process.env.NEXT_PUBLIC_POEMAS_API_URL ||
  process.env.ORFEOAPI ||
  "https://apipoemas.onrender.com"
).replace(/\/+$/, "");

function parsePoemId(rawSlug) {
  const last = String(rawSlug || "").split("-").pop();
  const num = Number(last);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function separarInicial(verso) {
  const limpio = String(verso || "").trim();
  if (!limpio) return { inicial: "", resto: "" };
  const chars = Array.from(limpio);
  const inicial = chars[0].toLocaleUpperCase("es");
  const resto = chars.slice(1).join("");
  return { inicial, resto };
}

async function fetchJsonSeguro(url, timeoutMs = 6000) {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function obtenerVersoAleatorio(poemaId) {
  if (!poemaId || !API_BASE) return null;

  const data = await fetchJsonSeguro(`${API_BASE}/poema/${poemaId}/verso-aleatorio`);
  const txt = typeof data?.verso === "string" ? data.verso.trim() : "";
  return txt || null;
}

async function cargarFuenteLocal(filename) {
  try {
    const fontPath = path.join(process.cwd(), "public", "fonts", filename);
    const buf = await readFile(fontPath);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
}

async function cargarRobotoLight() {
  for (const filename of ["Roboto-Light.ttf", "Roboto-Regular.ttf"]) {
    const local = await cargarFuenteLocal(filename);
    if (local) return local;
  }

  try {
    const cssRes = await fetch(
      "https://fonts.googleapis.com/css2?family=Roboto:wght@300&display=swap",
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1",
        },
        cache: "force-cache",
      }
    );
    if (!cssRes.ok) return null;
    const css = await cssRes.text();
    const match = css.match(/src:\s*url\(([^)]+)\)\s*format\('(truetype|opentype)'\)/i);
    if (!match?.[1]) return null;
    const fontRes = await fetch(match[1], { cache: "force-cache" });
    return fontRes.ok ? await fontRes.arrayBuffer() : null;
  } catch {
    return null;
  }
}

async function cargarLogoDataUri() {
  try {
    const logoPath = path.join(process.cwd(), "public", "images", "logo.svg");
    let svg = await readFile(logoPath, "utf8");

    if (!svg.includes("xmlns=")) {
      svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    }

    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
  } catch {
    return null;
  }
}

async function cargarFondoDataUri() {
  try {
    const imgPath = path.join(process.cwd(), "public", "img", "default-share.png");
    const buf = await readFile(imgPath);
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return `${BASE_URL}/img/default-share.png`;
  }
}

export default async function OpenGraphImage({ params }) {
  const resolvedParams = await params;
  const poemaId = parsePoemId(resolvedParams?.poema);

  let titulo = "Poema";
  let autor = "orfeo.io";
  let verso = null;

  if (poemaId) {
    const [poemaData, autorData, versoAleatorio] = await Promise.all([
      fetchJsonSeguro(`${API_BASE}/poema/${poemaId}`),
      fetchJsonSeguro(`${API_BASE}/poema/${poemaId}/autor`),
      obtenerVersoAleatorio(poemaId),
    ]);

    titulo = poemaData?.poema?.titulo || poemaData?.titulo || titulo;
    autor = autorData?.nombre || autor;
    verso = versoAleatorio;
  }

  const [plexBoldData, robotoLightData, logoSrc, fondoSrc] = await Promise.all([
    cargarFuenteLocal("IBMPlexSerif-Bold.ttf"),
    cargarRobotoLight(),
    cargarLogoDataUri(),
    cargarFondoDataUri(),
  ]);

  const fonts = [];
  if (plexBoldData) {
    fonts.push({
      name: "IBMPlexSerifBold",
      data: plexBoldData,
      style: "normal",
      weight: 700,
    });
  }
  if (robotoLightData) {
    fonts.push({
      name: "Roboto",
      data: robotoLightData,
      style: "normal",
      weight: 300,
    });
  }

  const tituloFont = plexBoldData ? "IBMPlexSerifBold, Georgia, serif" : "Georgia, serif";
  const cuerpoSansFont = robotoLightData
    ? "Roboto, sans-serif"
    : "system-ui, -apple-system, sans-serif";
  const serifFallback = "Georgia, serif";

  const { inicial, resto } = verso ? separarInicial(verso) : { inicial: "", resto: "" };

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#111111",
          color: "#F8F5EE",
          fontFamily: tituloFont,
        }}
      >
        <img
          src={fondoSrc}
          alt={titulo}
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: 0.2,
          }}
        />

        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(10,10,12,0.45) 0%, rgba(10,10,12,0.75) 100%)",
          }}
        />

        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "56px 68px",
            width: "100%",
          }}
        >
          {/* Cabecera con logo SVG */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              width: "100%",
            }}
          >
            {logoSrc ? (
              <img
                src={logoSrc}
                alt="orfeo.io"
                height={52}
                style={{
                  height: 52,
                  width: "auto",
                  objectFit: "contain",
                }}
              />
            ) : (
              <div
                style={{
                  fontSize: 22,
                  letterSpacing: 4,
                  textTransform: "uppercase",
                  color: "#E6C77A",
                  textAlign: "center",
                  fontFamily: tituloFont,
                  fontWeight: 700,
                }}
              >
                orfeo.io
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 24,
              width: "100%",
            }}
          >
            <div
              style={{
                fontSize: 48,
                lineHeight: 1.2,
                fontFamily: tituloFont,
                fontWeight: 700,
                textAlign: "center",
                color: "#E6C77A",
                maxWidth: 1020,
              }}
            >
              {titulo}
            </div>

            {verso && (
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "center",
                  maxWidth: 1040,
                  fontSize: 27,
                  lineHeight: 1.15,
                  fontStyle: "italic",
                  fontWeight: 300,
                  color: "rgba(248, 245, 238, 0.88)",
                }}
              >
                <span
                  style={{
                    fontFamily: serifFallback,
                    fontStyle: "italic",
                    fontSize: 32,
                    fontWeight: 300,
                    color: "#E6C77A",
                  }}
                >
                  {inicial}
                </span>
                <span
                  style={{
                    fontFamily: cuerpoSansFont,
                    fontStyle: "italic",
                    fontWeight: 300,
                  }}
                >
                  {resto}
                </span>
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              fontSize: 26,
              color: "#E8E2D5",
              fontFamily: tituloFont,
              fontWeight: 700,
            }}
          >
            <span>{autor}</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts,
    }
  );
}