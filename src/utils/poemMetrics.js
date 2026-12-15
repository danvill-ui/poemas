import { diffLines } from 'diff';

/**
 * Calcula métricas básicas del poema:
 * - verses: líneas no vacías (cada línea de verso)
 * - stanzas: bloques de versos separados por líneas en blanco
 */
export function getPoemMetrics(text = '') {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const verses = lines.filter((line) => line.trim().length > 0).length;

  const stanzas = normalized
    .trim()
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean).length;

  return { verses, stanzas };
}

/**
 * Compara dos versiones de un poema línea a línea (verso a verso).
 */
export function computeVerseDiff(oldText = '', newText = '') {
  return diffLines(String(oldText || ''), String(newText || ''));
}