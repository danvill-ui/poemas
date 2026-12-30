'use client';

import { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_ORFEOAPI_URL || 'http://localhost:4000';

export default function ScorePoemButton({ poemaId, initialScores = null }) {
  const [scores, setScores] = useState(initialScores);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!poemaId) return null;

  async function handleScore() {
    setLoading(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch(`${API_BASE}/poema/${encodeURIComponent(poemaId)}/score`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo calcular la puntuación');
      setScores({
        eco: data.eco,
        transgresion: data.transgresion,
        katarsis: data.katarsis,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveScore() {
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await fetch(
        `${API_BASE}/poema/${encodeURIComponent(poemaId)}/score-and-save`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dry_run: false }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar la puntuación');
      setScores({
        eco: data.eco,
        transgresion: data.transgresion,
        katarsis: data.katarsis,
      });
      setSavedNotice(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="container mx-auto mb-4 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleScore}
          disabled={loading || saving}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? 'Calculando...' : 'Ver puntuación'}
        </button>

        {scores && (
          <button
            type="button"
            onClick={handleSaveScore}
            disabled={loading || saving}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar scores'}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        {error && <span className="text-red-600">{error}</span>}
        {savedNotice && <span className="text-emerald-700">Guardado en BD</span>}
        {scores && (
          <>
            <span><strong>Eco:</strong> {scores.eco ?? '—'}</span>
            <span><strong>Transgresión:</strong> {scores.transgresion ?? '—'}</span>
            <span><strong>Katarsis:</strong> {scores.katarsis ?? '—'}</span>
          </>
        )}
      </div>
    </article>
  );
}