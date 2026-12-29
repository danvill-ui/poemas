'use client';

import { useEffect, useState } from 'react';
import Estrofa from '@/components/_Estrofa';
import Link from 'next/link';
import { CircularProgress } from '@mui/material';
import './_Poema.css';
import { TarjetaPoemaEmocional } from '@/components/Poema/TarjetaPoemaEmocional';
import Image from 'next/image';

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

      <section className="container mb-6">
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
        <ol className="grid-container container mb-5">
          {relacionados
            ? relacionados.map((el, index) => (
                <li
                  key={el.poema_id ?? index}
                  className="grid-col-3 border border-bold flex p-3 shadow-lg rounded-lg bg-gold/10"
                >
                  <div className="mx-auto">
                    <Link
                      href={`/poema/${el.poema_id}`}
                      className="text-serif uppercase text-gold text-center flex flex-col"
                    >
                      {el.autor_imagen ? (
                        <Image
                          src={el.autor_imagen}
                          width={50}
                          height={50}
                          style={{ borderRadius: '100%' }}
                          className="mx-auto my-2"
                          alt={el.autor_nombre}
                        />
                      ) : (
                        <div style={{ width: 50, height: 50 }} className="mx-auto my-2" />
                      )}
                      <b>{el.autor_nombre}</b>
                      {el.titulo_poema}
                    </Link>
                  </div>
                </li>
              ))
            : null}
        </ol>
      </section>
    </>
  );
}