// components/WordInfoModal.jsx
import React, { useEffect, useState } from 'react';

function extractRaeDetails(rae, rawWord) {
  const meanings =
    (Array.isArray(rae?.data?.meanings) && rae.data.meanings) ||
    (Array.isArray(rae?.meanings) && rae.meanings) ||
    [];

  const acepciones = [];
  const sinonimosSet = new Set();
  const antonimosSet = new Set();
  const origenes = [];

  for (const m of meanings) {
    if (m?.origin && (m.origin.raw || m.origin.text || m.origin.voice || m.origin.type)) {
      origenes.push({
        origen_raw: m.origin.raw || '',
        origen_texto: m.origin.text || '',
        tipo: m.origin.type || '',
        voz: m.origin.voice || '',
      });
    }

    const senses = Array.isArray(m?.senses) ? m.senses : [];
    for (const s of senses) {
      acepciones.push({
        numero: s?.meaning_number ?? '',
        descripcion: s?.description || s?.raw || '',
        categoria: s?.category || '',
        uso: s?.usage || '',
      });

      if (Array.isArray(s?.synonyms)) {
        s.synonyms.forEach((syn) => syn && sinonimosSet.add(syn));
      }
      if (Array.isArray(s?.antonyms)) {
        s.antonyms.forEach((ant) => ant && antonimosSet.add(ant));
      }
    }
  }



  // Buscar persona verbal si hay conjugaciones
  let personaVerbal = null;
  const target = String(rawWord || '').toLowerCase();
  const conjugations = meanings[0]?.conjugations;

  if (conjugations && typeof conjugations === 'object' && target) {
    outer: for (const modo in conjugations) {
      const tiempos = conjugations[modo];
      if (!tiempos || typeof tiempos !== 'object') continue;

      if (modo === 'non_personal') {
        for (const forma in tiempos) {
          const val = tiempos[forma];
          if (typeof val === 'string' && val.toLowerCase().includes(target)) {
            personaVerbal = { modo, tiempo: forma, persona: null };
            break outer;
          }
        }
      } else {
        for (const tiempo in tiempos) {
          const personas = tiempos[tiempo];
          if (!personas || typeof personas !== 'object') continue;
          for (const persona in personas) {
            const val = personas[persona];
            if (typeof val === 'string' && val.toLowerCase().includes(target)) {
              personaVerbal = { modo, tiempo, persona };
              break outer;
            }
          }
        }
      }
    }
  }

  return {
    sinonimos: Array.from(sinonimosSet),
    antonimos: Array.from(antonimosSet),
    acepciones,
    origenes,
    personaVerbal,
  };
}

export default function WordInfoModal({ isOpen, onClose, palabra, rae, source, loading, error }) {
  const [activeTab, setActiveTab] = useState('sinonimos');

  useEffect(() => {
    if (isOpen) setActiveTab('sinonimos');
  }, [isOpen, palabra]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

    useEffect(() => {
  if (!isOpen || typeof document === 'undefined') return;

  const active = document.activeElement;
  if (active && typeof active.blur === 'function') {
    active.blur();
  }

  // Segundo intento tras un frame para iOS Safari / Lexical
  const rafId = requestAnimationFrame(() => {
    const current = document.activeElement;
    if (current && current !== document.body && typeof current.blur === 'function') {
      current.blur();
    }
  });

  return () => cancelAnimationFrame(rafId);
}, [isOpen]);

  if (!isOpen) return null;

  const details = extractRaeDetails(rae, palabra);
  const notFound = rae?.encontrado === false;

  const tabs = [
    { id: 'sinonimos', label: `Sinónimos (${details.sinonimos.length})` },
    { id: 'antonimos', label: `Antónimos (${details.antonimos.length})` },
    { id: 'acepciones', label: `Acepciones (${details.acepciones.length})` },
    { id: 'origen', label: `Origen (${details.origenes.length})` },
    { id: 'verbal', label: 'Forma verbal' },
  ];

  return (
    <div style={styles.backdrop} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={styles.header}>
          <div>
            <h2 style={styles.title}>{String(palabra || '').toUpperCase()}</h2>
            {source && !loading && !error && (
              <span style={styles.badge}>
                {source === 'rae' ? 'Obtenida de RAE y guardada' : 'Desde BD local'}
              </span>
            )}
          </div>
          <button style={styles.closeBtn} onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>

        {loading && <p style={styles.status}>Consultando diccionario…</p>}
        {!loading && error && <p style={{ ...styles.status, color: '#b91c1c' }}>{error}</p>}
        {!loading && !error && notFound && (
          <p style={styles.status}>No se encontró definición en la RAE para esta palabra.</p>
        )}

        {!loading && !error && !notFound && (
          <>
            <div style={styles.tabBar}>
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    ...styles.tab,
                    ...(activeTab === tab.id ? styles.tabActive : {}),
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div style={styles.body}>
              {activeTab === 'acepciones' &&
                (details.acepciones.length > 0 ? (
                  <ol style={styles.list}>
                    {details.acepciones.map((a, idx) => (
                      <li key={idx} style={styles.listItem}>
                        {(a.categoria || a.uso) && (
                          <span style={styles.meta}>
                            {[a.categoria, a.uso].filter(Boolean).join(' · ')}{' '}
                          </span>
                        )}
                        {a.descripcion}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p style={styles.empty}>Sin acepciones registradas.</p>
                ))}

              {activeTab === 'sinonimos' &&
                (details.sinonimos.length > 0 ? (
                  <div style={styles.chips}>
                    {details.sinonimos.map((s) => (
                      <span key={s} style={styles.chip}>{s}</span>
                    ))}
                  </div>
                ) : (
                  <p style={styles.empty}>No hay sinónimos registrados.</p>
                ))}

              {activeTab === 'antonimos' &&
                (details.antonimos.length > 0 ? (
                  <div style={styles.chips}>
                    {details.antonimos.map((a) => (
                      <span key={a} style={styles.chip}>{a}</span>
                    ))}
                  </div>
                ) : (
                  <p style={styles.empty}>No hay antónimos registrados.</p>
                ))}

              {activeTab === 'origen' &&
                (details.origenes.length > 0 ? (
                  details.origenes.map((o, idx) => (
                    <div key={idx} style={styles.originBox}>
                      {o.origen_raw && <p style={styles.originText}>{o.origen_raw}</p>}
                      {!o.origen_raw && o.origen_texto && <p style={styles.originText}>{o.origen_texto}</p>}
                      {(o.tipo || o.voz) && (
                        <small style={styles.meta}>
                          {[o.tipo, o.voz].filter(Boolean).join(' · ')}
                        </small>
                      )}
                    </div>
                  ))
                ) : (
                  <p style={styles.empty}>Sin información etimológica.</p>
                ))}

              {activeTab === 'verbal' &&
                (details.personaVerbal ? (
                  <div style={styles.originBox}>
                    <p style={styles.originText}><strong>Modo:</strong> {details.personaVerbal.modo}</p>
                    <p style={styles.originText}><strong>Tiempo:</strong> {details.personaVerbal.tiempo}</p>
                    {details.personaVerbal.persona && (
                      <p style={styles.originText}><strong>Persona:</strong> {details.personaVerbal.persona}</p>
                    )}
                  </div>
                ) : (
                  <p style={styles.empty}>No se identificó como una forma verbal conjugada.</p>
                ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
  position: 'fixed',
  inset: 0,
  width: '100vw',
  height: '100dvh',
  backgroundColor: 'rgba(15, 23, 42, 0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: 16,
  overscrollBehavior: 'contain',
},
  modal: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    width: '100%',
    maxWidth: 640,
    maxHeight: '85vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.25)',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '16px 20px',
    borderBottom: '1px solid #e2e8f0',
  },
  title: { margin: 0, fontSize: 20, fontWeight: 700, color: '#0f172a' },
  badge: {
    display: 'inline-block',
    marginTop: 4,
    fontSize: 12,
    color: '#0369a1',
    backgroundColor: '#e0f2fe',
    padding: '2px 8px',
    borderRadius: 999,
  },
  closeBtn: {
    border: 'none',
    background: 'transparent',
    fontSize: 26,
    lineHeight: 1,
    cursor: 'pointer',
    color: '#64748b',
  },
  tabBar: {
    display: 'flex',
    gap: 4,
    padding: '8px 16px 0',
    borderBottom: '1px solid #e2e8f0',
    overflowX: 'auto',
  },
  tab: {
    border: 'none',
    borderBottom: '2px solid transparent',
    background: 'transparent',
    padding: '8px 12px',
    cursor: 'pointer',
    fontSize: 14,
    color: '#475569',
    whiteSpace: 'nowrap',
  },
  tabActive: {
    color: '#0f172a',
    fontWeight: 600,
    borderBottomColor: '#0284c7',
  },
  body: {
    padding: 20,
    overflowY: 'auto',
    color: '#1e293b',
    fontSize: 15,
    lineHeight: 1.5,
    maxHeight: 'calc(85vh - 120px)',
  },
  list: { margin: 0, paddingLeft: 20 },
  listItem: { marginBottom: 10 },
  meta: { color: '#64748b', fontStyle: 'italic', fontSize: 13 },
  chips: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  chip: {
    padding: '4px 10px',
    backgroundColor: '#f1f5f9',
    borderRadius: 999,
    fontSize: 14,
    color: '#0f172a',
  },
  originBox: {
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    marginBottom: 10,
  },
  originText: { margin: '0 0 6px' },
  status: { padding: 20, margin: 0, color: '#475569' },
  empty: { margin: 0, color: '#64748b', fontStyle: 'italic' },
};