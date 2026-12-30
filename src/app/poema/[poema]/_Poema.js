'use client';

import { useEffect, useState } from 'react';
import Estrofa from '@/components/_Estrofa';
import Link from 'next/link';
import { CircularProgress } from '@mui/material';
import './_Poema.css';
import { TarjetaPoemaEmocional } from '@/components/Poema/TarjetaPoemaEmocional';
import TarjetaPoema from '@/components/TarjetaPoema';
import ComentariosPoema from '@/components/comentariosPoemas/ComentariosPoemas';

function leerUsuarioSesion() {
  if (typeof window === 'undefined') return null;

  const claves = ['usuario', 'user', 'orfeo_user', 'sesion'];
  for (const clave of claves) {
    const raw =
      window.localStorage.getItem(clave) || window.sessionStorage.getItem(clave);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const u = parsed?.usuario || parsed?.user || parsed;
      if (u && (u.id || u.email)) {
        return {
          id: u.id ?? null,
          email: u.email ?? null,
          rol: u.rol ?? null,
        };
      }
    } catch {
      // Ignorar entradas no JSON
    }
  }
  return null;
}

export default function Poema({
  poema,
  relacionados,
  puedeEditar = false,
  usuario: usuarioProp = null,
}) {
  const poemaInicial = poema?.poema ?? null;
  const [poemaActual, setPoemaActual] = useState(poemaInicial);
  const [usuarioStorage, setUsuarioStorage] = useState(null);

  console.log('jardemorlar',poema?.poema?.total_likes)

  
  useEffect(() => {
    if (usuarioProp) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setUsuarioStorage(leerUsuarioSesion());
      }
    });
    return () => {
      active = false;
    };
  }, [usuarioProp]);

  const usuarioSesion = usuarioProp ?? usuarioStorage;
  const poemaVisible =
    poemaInicial && poemaActual && poemaInicial.id === poemaActual.id
      ? poemaActual
      : poemaInicial;

  const estrofas = poema?.estrofas;

  useEffect(() => {
  if (!poemaVisible?.id) return;
  if (window.location.hash !== '#comentarios') return;

const el = document.getElementById('comentarios');
if (el) {
  const headerVar = getComputedStyle(document.documentElement)
    .getPropertyValue('--height-header')
    .trim();
  const headerHeight = parseFloat(headerVar) || 64;
  const top = el.getBoundingClientRect().top + window.scrollY - headerHeight - 500;
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}
}, [poemaVisible?.id]);

  if (!estrofas || !poemaVisible) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <CircularProgress color="inherit" sx={{ color: '#D4AF37' }} />
      </div>
    );
  }

  

  const esAdminUsuario =
    String(usuarioSesion?.rol || '').trim().toLowerCase() === 'admin';
  const puedeEditarPuntuacion = Boolean(puedeEditar || esAdminUsuario);

  const handleSaved = (data) => {
    const actualizado = data?.poema;
    if (!actualizado) return;
    setPoemaActual((prev) => {
      const base = prev && prev.id === actualizado.id ? prev : poemaInicial;
      return {
        ...base,
        eco: actualizado.eco,
        transgresion: actualizado.transgresion,
        katarsis: actualizado.katarsis,
        puntuacion_origen:
          actualizado.puntuacion_origen ?? base?.puntuacion_origen,
        puntuacion_actualizada_en:
          actualizado.puntuacion_actualizada_en ?? base?.puntuacion_actualizada_en,
      };
    });
  };

  return (
    <>
      <section className="text-center mb-9 md:text-center font-sans text-onyx text-2xl p-3">
       
        {estrofas.map((est, index) => (
          <Estrofa key={index} estrofa={est.versos} className="estrofa" />
        ))}
      </section>
 <section className={"my-4 py-6 bg-white shadow-[0_-6px_16px_-6px_rgba(0,0,0,0.08),0_6px_16px_-6px_rgba(0,0,0,0.08)]"}>
        <div className={' container'}>
          <ComentariosPoema
  poemaId={poemaVisible.id}
  usuario={usuarioSesion}
  esAdmin={usuarioSesion?.rol === 'admin'}
/>
        </div>
      </section>
      <section className="container mb-6" id="comentarios">
        <TarjetaPoemaEmocional
          poemaId={poemaVisible.id}
          eco={poemaVisible.eco}
          transgresion={poemaVisible.transgresion}
          katarsis={poemaVisible.katarsis}
          versionId={poemaVisible.version_publicada_id ?? null}
          puedeEditar={puedeEditarPuntuacion}
          usuario={usuarioSesion}
          onSaved={handleSaved}
        />
      </section>
     

      <section>
        <h2 className="container mt-5 text-bold">
          <b>Sentimientos parecidos:</b>
        </h2>
        <br />
        <ol className="container mx-auto mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {relacionados
            ? relacionados.map((el, index) => (
               <TarjetaPoema key={index} poema={el} />
              ))
            : null}
        </ol>
      </section>
    </>
  );
}