import React, { useEffect, useRef, useState } from 'react';

const COLORES_SENTIMIENTO = {
  eco: { r: 28, g: 145, b: 255 },          // #1C91FF
  transgresion: { r: 225, g: 29, b: 72 }, // #E11D48
  katarsis: { r: 250, g: 190, b: 18 },    // #FABE12
};

function clampScore(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(Math.max(n, 0), 100);
}

function mezclarConBlanco(rgb, valor0a100) {
  const t = clampScore(valor0a100) / 100;
  const r = Math.round(255 + (rgb.r - 255) * t);
  const g = Math.round(255 + (rgb.g - 255) * t);
  const b = Math.round(255 + (rgb.b - 255) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

function obtenerColorEmocionalOrfeo(eco = 0, transgresion = 0, katarsis = 0) {
  const e = clampScore(eco);
  const t = clampScore(transgresion);
  const k = clampScore(katarsis);

  const suma = e + t + k;
  if (suma === 0) return '#222222';

  const palEco = COLORES_SENTIMIENTO.eco;
  const palTransgresion = COLORES_SENTIMIENTO.transgresion;
  const palKatarsis = COLORES_SENTIMIENTO.katarsis;

  const minVal = Math.min(e, t, k);
  const diffE = Math.max(e - minVal * 0.75, 0);
  const diffT = Math.max(t - minVal * 0.75, 0);
  const diffK = Math.max(k - minVal * 0.75, 0);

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

function useEnViewport(triggerKey) {
  const ref = useRef(null);
  const [visibleState, setVisibleState] = useState({ key: '', value: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let active = true;
    let rafId = 0;

    const activar = () => {
      if (!active) return;
      rafId = window.requestAnimationFrame(() => {
        if (active) {
          setVisibleState({ key: triggerKey, value: true });
        }
      });
    };

    const comprobarRect = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 0;
      if (rect.width === 0 && rect.height === 0) return false;
      if (rect.top < vh + 40 && rect.bottom > -40) {
        activar();
        return true;
      }
      return false;
    };

    let observer;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) {
            activar();
            observer.disconnect();
          }
        },
        { threshold: 0.05, rootMargin: '40px 0px' }
      );
      observer.observe(el);
    }

    const onScrollOrResize = () => {
      if (comprobarRect() && observer) observer.disconnect();
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    const timer = window.setTimeout(() => {
      if (comprobarRect() && observer) observer.disconnect();
    }, 60);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      if (observer) observer.disconnect();
    };
  }, [triggerKey]);

  const visible = visibleState.key === triggerKey && visibleState.value;
  return { ref, visible };
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function sectorPath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? '1' : '0';

  return [
    `M ${cx} ${cy}`,
    `L ${start.x} ${start.y}`,
    `A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`,
    'Z',
  ].join(' ');
}

function GraficoQuesitos({
  eco = 0,
  transgresion = 0,
  katarsis = 0,
  visible: visibleProp,
  mostrarLeyenda = true,
  size = 'md',
  className = '',
}) {
  const valEco = clampScore(eco);
  const valTrans = clampScore(transgresion);
  const valKat = clampScore(katarsis);

  const triggerKey = `${valEco}|${valTrans}|${valKat}`;
  const { ref, visible: visibleAuto } = useEnViewport(triggerKey);
  const visible = typeof visibleProp === 'boolean' ? visibleProp : visibleAuto;

  const esXs = size === 'xs';
  const esNumerico = typeof size === 'number' && Number.isFinite(size);
  const tamanoPx = esNumerico ? size : null;
  const esPequeno = (esNumerico && size <= 72) || esXs || size === 'sm';

  const presetClasses = {
    xs: 'w-10 h-10',
    sm: 'w-16 h-16',
    md: 'w-56 h-56 md:w-72 md:h-72',
    lg: 'w-64 h-64 md:w-80 md:h-80',
  };

  const svgClass = esNumerico
    ? 'shrink-0 overflow-visible'
    : `${presetClasses[size] || presetClasses.md} shrink-0 overflow-visible`;
  const svgStyle = esNumerico ? { width: `${tamanoPx}px`, height: `${tamanoPx}px` } : undefined;

  const valores = [
    { label: 'Eco', value: valEco, rgb: COLORES_SENTIMIENTO.eco },
    { label: 'Transgresión', value: valTrans, rgb: COLORES_SENTIMIENTO.transgresion },
    { label: 'Katarsis', value: valKat, rgb: COLORES_SENTIMIENTO.katarsis },
  ];

  const total = valores.reduce((acc, item) => acc + item.value, 0);
  const cx = 100;
  const cy = 100;

  const nucleoRadio = esPequeno ? 22 : 18;
  const rInterior = nucleoRadio + 2;
  const rMax = 98;
  const rInteriorSq = rInterior * rInterior;
  const rMaxSq = rMax * rMax;

  const strokeSector = esPequeno ? 3 : 2;
  const strokeNucleo = esPequeno ? 4 : 2.5;

  let acumulado = 0;
  const sectores =
    total > 0
      ? valores.map((item) => {
          const proporcion = item.value / total;
          const intensidad = item.value / 100;
          const start = acumulado;
          const sweep = proporcion * 360;
          acumulado += sweep;

          const factorRadio = Math.min(
            1,
            Math.max(0, proporcion * (0.65 + 0.35 * intensidad))
          );
          const radioSector =
            item.value === 0
              ? rInterior
              : Math.sqrt(rInteriorSq + (rMaxSq - rInteriorSq) * factorRadio);

          return {
            ...item,
            proporcion,
            start,
            end: acumulado,
            radioSector,
            colorInterpolado: mezclarConBlanco(item.rgb, item.value),
          };
        })
      : [];

  const colorNucleo = obtenerColorEmocionalOrfeo(valEco, valTrans, valKat);

  return (
    <div
      ref={ref}
      className={`flex ${
        esXs
          ? 'flex-row items-center gap-1 p-0.5'
          : esPequeno
          ? 'flex-row items-center gap-2.5'
          : 'flex-col sm:flex-row items-center justify-center md:justify-end gap-6'
      } ${className}`}
    >
      <svg
        viewBox="0 0 200 200"
        className={svgClass}
        style={svgStyle}
        role="img"
        aria-label="Gráfico de quesito emocional"
      >
        {sectores.map((s, idx) => {
          const sweep = s.end - s.start;
          if (sweep <= 0.01) return null;

          const esCompleto = sweep >= 359.99;

          return esCompleto ? (
            <circle
              key={s.label}
              cx={cx}
              cy={cy}
              r={s.radioSector}
              fill={s.colorInterpolado}
              stroke="#ffffff"
              strokeWidth={strokeSector}
              style={{
                transformOrigin: `${cx}px ${cy}px`,
                transform: visible ? 'scale(1)' : 'scale(0.15)',
                opacity: visible ? 1 : 0,
                transition: `transform 650ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 110}ms, opacity 400ms ease ${idx * 110}ms`,
              }}
            />
          ) : (
            <path
              key={s.label}
              d={sectorPath(cx, cy, s.radioSector, s.start, s.end)}
              fill={s.colorInterpolado}
              stroke="#ffffff"
              strokeWidth={strokeSector}
              strokeLinejoin="round"
              style={{
                transformOrigin: `${cx}px ${cy}px`,
                transform: visible ? 'scale(1)' : 'scale(0.15)',
                opacity: visible ? 1 : 0,
                transition: `transform 650ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 110}ms, opacity 400ms ease ${idx * 110}ms`,
              }}
            />
          );
        })}

        <circle
          cx={cx}
          cy={cy}
          r={nucleoRadio}
          fill={colorNucleo}
          stroke="#ffffff"
          strokeWidth={strokeNucleo}
        />
      </svg>

      {mostrarLeyenda ? (
        <ul
          className={
            esXs
              ? 'space-y-0 text-[10px] leading-none'
              : esPequeno
              ? 'space-y-0.5 text-[11px] leading-tight'
              : 'space-y-1.5 text-sm'
          }
        >
          {valores.map((item) => {
            const swatch = mezclarConBlanco(item.rgb, item.value);
            const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
            return (
              <li
                key={item.label}
                className={`flex items-center ${esXs ? 'gap-1' : 'gap-1.5'}`}
              >
                <span
                  className={`inline-block rounded-xs border border-black/15 ${
                    esPequeno ? 'h-2 w-2' : 'h-3 w-3'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
                {!esPequeno ? <span className="font-medium">{item.label}:</span> : null}
                <span className="font-bold tabular-nums">{item.value}</span>
                {!esPequeno ? (
                  <span className="text-xs opacity-70 tabular-nums">({pct}%)</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function BarraPuntuacion({ label, value, colorHex, disabled, onChange }) {
  const val = Math.round(clampScore(value));
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-xs font-medium">
        <span className="flex items-center gap-1.5">
          <i
            className={`icon-${label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}`}
            style={{ color: colorHex }}
          />
          {label}
        </span>
        <span className="font-bold tabular-nums">{val} / 100</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={val}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ accentColor: colorHex }}
        className="w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}

function TarjetaPoemaEmocional({
  poemaId,
  eco = 0,
  transgresion = 0,
  katarsis = 0,
  titulo,
  size = 'md',
  puedeEditar = true,
  usuario = null, // { id, email }
  versionId = null,
  apiBaseUrl = process.env.NEXT_PUBLIC_ORFEOAPI_URL,
  onSaved,
}) {
  const baseEco = Math.round(clampScore(eco));
  const baseTrans = Math.round(clampScore(transgresion));
  const baseKat = Math.round(clampScore(katarsis));

  const [editando, setEditando] = useState(false);
  const [draft, setDraft] = useState({
    eco: baseEco,
    transgresion: baseTrans,
    katarsis: baseKat,
    comentario: '',
  });
  const [guardando, setGuardando] = useState(false);
  const [estadoMsg, setEstadoMsg] = useState(null); // { tipo: 'ok' | 'error', texto: string }

  const mostrarEco = editando ? draft.eco : baseEco;
  const mostrarTrans = editando ? draft.transgresion : baseTrans;
  const mostrarKat = editando ? draft.katarsis : baseKat;

  const triggerKey = `${titulo ?? ''}|${mostrarEco}|${mostrarTrans}|${mostrarKat}`;
  const { ref, visible } = useEnViewport(triggerKey);

  const hayCambios =
    draft.eco !== baseEco ||
    draft.transgresion !== baseTrans ||
    draft.katarsis !== baseKat;

  const handleAbrirEdicion = () => {
    setEstadoMsg(null);
    setDraft({
      eco: baseEco,
      transgresion: baseTrans,
      katarsis: baseKat,
      comentario: '',
    });
    setEditando(true);
  };

  const handleCancelar = () => {
    setDraft({
      eco: baseEco,
      transgresion: baseTrans,
      katarsis: baseKat,
      comentario: '',
    });
    setEstadoMsg(null);
    setEditando(false);
  };

  const handleGuardar = async () => {
    if (!poemaId || (!usuario?.id && !usuario?.email)) {
      setEstadoMsg({ tipo: 'error', texto: 'Falta el poema o la sesión del usuario.' });
      return;
    }

    const base = String(apiBaseUrl || '').trim().replace(/\/+$/, '');
    if (!base) {
      setEstadoMsg({ tipo: 'error', texto: 'No está configurada la URL de la API.' });
      return;
    }

    setGuardando(true);
    setEstadoMsg(null);

    try {
      const res = await fetch(`${base}/poema/${poemaId}/puntuacion-manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          userId: usuario?.id ?? null,
          email: usuario?.email ?? null,
          versionId,
          eco: Math.round(clampScore(draft.eco)),
          transgresion: Math.round(clampScore(draft.transgresion)),
          katarsis: Math.round(clampScore(draft.katarsis)),
          comentario: draft.comentario.trim() || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo guardar la puntuación.');
      }

      setEditando(false);
      setDraft((prev) => ({ ...prev, comentario: '' }));
      setEstadoMsg({ tipo: 'ok', texto: 'Puntuación guardada y acoplada al poema.' });

      if (typeof onSaved === 'function') {
        onSaved(data);
      }
    } catch (err) {
      setEstadoMsg({ tipo: 'error', texto: err.message || 'Error al guardar.' });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="p-2 sm:p-4 md:p-6 transition-all duration-300 border border-white/30 relative overflow-hidden">
      <div className="relative z-10 flex flex-col gap-2 sm:gap-4">
        <div className="flex items-center justify-between gap-2">
          {titulo ? <h3 className="text-lg sm:text-xl font-bold">{titulo}</h3> : <span />}
        </div>

        <div className="grid md:grid-cols-2 md:container items-center gap-2 sm:gap-6">
          <div className="hidden md:block">
            <img src="/img/orpheo.svg" alt="" style={{ opacity: 0.3 }} />
          </div>

          <div ref={ref} className="my-auto space-y-4">
            <GraficoQuesitos
              eco={mostrarEco}
              transgresion={mostrarTrans}
              katarsis={mostrarKat}
              visible={editando ? true : visible}
              size={size}
            />

            {puedeEditar && poemaId ? (
              <button
                type="button"
                onClick={editando ? handleCancelar : handleAbrirEdicion}
                className="text-xs px-2.5 py-1 rounded border border-current/30 hover:opacity-80 cursor-pointer"
              >
                {editando ? 'Cerrar ajuste' : 'Ajustar puntuación'}
              </button>
            ) : null}

            {puedeEditar && editando ? (
              <div className="space-y-3 p-3 rounded border border-current/15 bg-black/5">
                <BarraPuntuacion
                  label="Eco"
                  value={draft.eco}
                  colorHex="#1C91FF"
                  disabled={guardando}
                  onChange={(v) => setDraft((d) => ({ ...d, eco: v }))}
                />
                <BarraPuntuacion
                  label="Transgresión"
                  value={draft.transgresion}
                  colorHex="#E11D48"
                  disabled={guardando}
                  onChange={(v) => setDraft((d) => ({ ...d, transgresion: v }))}
                />
                <BarraPuntuacion
                  label="Katarsis"
                  value={draft.katarsis}
                  colorHex="#FABE12"
                  disabled={guardando}
                  onChange={(v) => setDraft((d) => ({ ...d, katarsis: v }))}
                />

                <input
                  type="text"
                  value={draft.comentario}
                  disabled={guardando}
                  onChange={(e) => setDraft((d) => ({ ...d, comentario: e.target.value }))}
                  placeholder="Motivo o nota para Orfeo (opcional)"
                  maxLength={300}
                  className="w-full text-xs px-2.5 py-1.5 rounded border border-current/20 bg-transparent"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCancelar}
                    disabled={guardando}
                    className="text-xs px-3 py-1.5 rounded border border-current/20 disabled:opacity-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleGuardar}
                    disabled={guardando || !hayCambios}
                    className="text-xs font-semibold px-3 py-1.5 rounded bg-black text-white disabled:opacity-40 cursor-pointer"
                  >
                    {guardando ? 'Guardando...' : 'Guardar puntuación'}
                  </button>
                </div>
              </div>
            ) : null}

            {estadoMsg ? (
              <p
                className={`text-xs ${
                  estadoMsg.tipo === 'error' ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {estadoMsg.texto}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export {
  TarjetaPoemaEmocional,
  GraficoQuesitos,
  obtenerColorEmocionalOrfeo,
};