import React from 'react';

/**
 * Calcula si un color HEX necesita texto claro u oscuro basado en la luminancia YIQ.
 */
function obtenerColorTextoOptimo(hexColor) {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? '#111111' : '#FFFFFF';
}

function obtenerColorEmocionalOrfeo(eco = 0, transgresion = 0, katarsis = 0) {
  const clamp = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.min(Math.max(n, 0), 100);
  };

  const e = clamp(eco);
  const t = clamp(transgresion);
  const k = clamp(katarsis);

  const suma = e + t + k;
  if (suma === 0) return '#222222';

  // Vértices más separados cromáticamente (evita que eco + katarsis = verde)
  const palEco = { r: 28, g: 145, b: 255 };         // Azul eléctrico / cian profundo
  const palTransgresion = { r: 225, g: 29, b: 72 }; // Rojo carmesí / frambuesa
  const palKatarsis = { r: 250, g: 190, b: 18 };    // Oro / ámbar cálido

  // Restamos el suelo común para que valores altos parecidos no se aplasten
  const minVal = Math.min(e, t, k);
  const diffE = Math.max(e - minVal * 0.75, 0);
  const diffT = Math.max(t - minVal * 0.75, 0);
  const diffK = Math.max(k - minVal * 0.75, 0);

  // Potencia para que el eje dominante abra el color
  const gamma = 2.4;
  const wE = Math.pow(diffE + 0.5, gamma);
  const wT = Math.pow(diffT + 0.5, gamma);
  const wK = Math.pow(diffK + 0.5, gamma);
  const totalW = wE + wT + wK;

  const r = Math.round((palEco.r * wE + palTransgresion.r * wT + palKatarsis.r * wK) / totalW);
  const g = Math.round((palEco.g * wE + palTransgresion.g * wT + palKatarsis.g * wK) / totalW);
  const b = Math.round((palEco.b * wE + palTransgresion.b * wT + palKatarsis.b * wK) / totalW);

  const toHex = (n) => Math.min(Math.max(n, 0), 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function TarjetaPoemaEmocional({ eco = 0, transgresion = 0, katarsis = 0, titulo }) {
  const colorCentro = obtenerColorEmocionalOrfeo(eco, transgresion, katarsis);
  const colorTexto = obtenerColorTextoOptimo(colorCentro);

  const valEco = Math.min(Math.max(eco, 0), 100);
  const valTrans = Math.min(Math.max(transgresion, 0), 100);
  const valKat = Math.min(Math.max(katarsis, 0), 100);

  const alphaEco = valEco / 100;
  const alphaTransgresion = valTrans / 100;
  const alphaKatarsis = valKat / 100;

  // 1. Núcleo central ampliado: el color sólido abarca hasta el 60% y el desvanecimiento llega hasta el 90%
  const estiloFondoEstatico = {
    background: `radial-gradient(ellipse at center, ${colorCentro}ff 0%, ${colorCentro}cc 60%, ${colorCentro}44 80%, transparent 95%)`,
  };

  // 2. Fondo dinámico de ondas laterales
  const estiloOndasLaterales = {
    background: `linear-gradient(90deg, 
      rgba(64, 224, 208, ${alphaEco}) 0%, 
      rgba(196, 30, 58, ${alphaTransgresion}) 25%, 
      ${colorCentro}66 50%, 
      rgba(196, 30, 58, ${alphaTransgresion}) 75%, 
      rgba(255, 215, 0, ${alphaKatarsis}) 100%
    ), #FFFFFF`,
    backgroundSize: '200% 100%',
    animation: 'ondasLaterales 8s ease-in-out infinite alternate',
  };

  return (
    <>
      <style>{`
        @keyframes ondasLaterales {
          0% { background-position: 0% 50%; }
          100% { background-position: 100% 50%; }
        }
      `}</style>

      <div 
        className="p-6 transition-all duration-300 border border-white/30 relative overflow-hidden "
        //style={estiloOndasLaterales}
      >
        {/* Capa estática del núcleo de mezcla (más ancho) */}
        <div 
          className="absolute inset-0 pointer-events-none" 
         //style={estiloFondoEstatico} 
        />

        {/* Contenido de la tarjeta */}
        <div className="relative z-10 flex flex-col gap-4" style={{ color: colorTexto }}>
          <h3 className="text-xl font-bold">{titulo}</h3>
         
          
          <div className="grid md:grid-cols-2 md:container">
             <div className='hidden md:block'>
           <img src='/img/orpheo.svg' style={{opacity:.1}}/>
          </div>
          <div className=' my-auto items-center column'>
 {/* Barra Eco */}
            <div className="flex items-center gap-3">
              <span className="w-28 flex items-center gap-1.5 font-medium">
                <span className="icon icon-eco text-orfeo-eco" /> Eco:
              </span>
              <div className="flex-1 h-2.5 bg-black/10 rounded-full overflow-hidden p-0.5 backdrop-blur-xs">
                <div 
                  className="h-full rounded-full transition-all duration-500" 
                  style={{ width: `${valEco}%`, backgroundColor: '#40E0D0' }}
                />
              </div>
              <span className="w-8 text-right font-bold text-xs">{valEco}</span>
            </div>

            {/* Barra Transgresión */}
            <div className="flex items-center gap-3">
              <span className="w-28 flex items-center gap-1.5 font-medium">
                <span className="icon icon-transgresion text-orfeo-transgresion" /> Transgresión:
              </span>
              <div className="flex-1 h-2.5 bg-black/10 rounded-full overflow-hidden p-0.5 backdrop-blur-xs">
                <div 
                  className="h-full rounded-full transition-all duration-500" 
                  style={{ width: `${valTrans}%`, backgroundColor: '#C41E3A' }}
                />
              </div>
              <span className="w-8 text-right font-bold text-xs">{valTrans}</span>
            </div>

            {/* Barra Katarsis */}
            <div className="flex items-center gap-3">
              <span className="w-28 flex items-center gap-1.5 font-medium">
                <span className="icon icon-katarsis text-orfeo-katarsis" /> Katarsis:
              </span>
              <div className="flex-1 h-2.5 bg-black/10 rounded-full overflow-hidden p-0.5 backdrop-blur-xs">
                <div 
                  className="h-full rounded-full transition-all duration-500" 
                  style={{ width: `${valKat}%`, backgroundColor: '#FFD700' }}
                />
              </div>
              <span className="w-8 text-right font-bold text-xs">{valKat}</span>
            </div>
          </div>
           
          </div>
        </div>
      </div>
    </>
  );
}

export {TarjetaPoemaEmocional,obtenerColorEmocionalOrfeo}