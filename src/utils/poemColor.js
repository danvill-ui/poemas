export const COLORES_SENTIMIENTO = {
  eco: { r: 28, g: 145, b: 255 },          // #1C91FF
  transgresion: { r: 225, g: 29, b: 72 }, // #E11D48
  katarsis: { r: 250, g: 190, b: 18 },    // #FABE12
};

export function colorDesdeBlanco(rgb, porcentaje) {
  const t = Math.min(Math.max(Number(porcentaje) || 0, 0), 100) / 100;
  const r = Math.round(255 + (rgb.r - 255) * t);
  const g = Math.round(255 + (rgb.g - 255) * t);
  const b = Math.round(255 + (rgb.b - 255) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

export function obtenerColorTextoOptimo(hexColor) {
  const hex = String(hexColor || '#222222').replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) || 0;
  const g = parseInt(hex.slice(2, 4), 16) || 0;
  const b = parseInt(hex.slice(4, 6), 16) || 0;

  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? '#111111' : '#FFFFFF';
}

export function obtenerColorEmocionalOrfeo(eco = 0, transgresion = 0, katarsis = 0) {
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