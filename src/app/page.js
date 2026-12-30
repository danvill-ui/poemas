'use client'
import { Button } from "@mui/material";
import { getPoetasDestacados } from "./data/poetas";
import { useEffect, useState } from "react";
import { getPoemasDestacados } from "./data/poema";
import CircularProgress from "@mui/material/CircularProgress";
import PresentacionOrfeo from "@/components/main/Presentacion";
import Image from "next/image";

export default function HomePage() {

  const [poetas, setPoetas] = useState([])
  const [poemasDestacados, setPoemasDestacados] = useState([])

  useEffect(() => {

    const setPoets = async () => {
    const jander = await getPoetasDestacados()
    const poemas = await getPoemasDestacados(3,0)
      setPoetas(jander)
  
      setPoemasDestacados(poemas)
    }

    setPoets()
  }, [])
const poetasVisibles = poetas.filter(
  (el) => el.imagen_url && el.imagen_url.trim() !== ''
).slice(0, 4);

const esTres = poetasVisibles.length === 3;


  return <>
  <PresentacionOrfeo/>

      <hr/>

    <section className={'text-onyx py-4 shadow-lg'}>

      <ol className={'container grid grid-cols-1 md:grid-cols-3 gap-4 w-full my-2'}>
        
        <li className={'flex flex-col items-center text-center p-2'}>

          <i className={'icon icon-transgresion mb-4 text-orfeo-transgresion text-9xl'} />
          <h3 className={'text-onyx text-black mb-2 uppercase text-2xl font-semibold tracking-widest font-sans'}>Transgresion</h3>

          <p className={' font-sans'}>Traspasar el filo que rompe el espejo de lo establecido, el acto audaz de cruzar la frontera de lo prohibido para reclamar una verdad que, aunque peligrosa, nos devuelve la libertad de definirnos más allá del sueño común.</p>
        </li>
        <li className={'flex flex-col items-center text-center p-2'}>
          <h3 className={'text-onyx text-black mb-2 uppercase text-2xl font-semibold tracking-widest font-sans'}>Katarsis</h3>

          <i className={'icon icon-katarsis text-9xl mb-4 text-orfeo-katarsis'} />
          <p className={'font-sans'}>Vivir en uno la tormenta necesaria que purifica el alma, el instante en que el dolor se desborda y se consume a sí mismo para dejar, tras el caos, un silencio absoluto donde por fin puedes volverte a encontrar.</p>
        </li>
        <li className={'flex flex-col items-center text-center p-2'}>

          <i className={'icon icon-eco text-9xl mb-4 text-orfeo-eco'} />
          <h3 className={'text-onyx text-black mb-2 uppercase text-2xl font-semibold tracking-widest font-sans'}>Eco</h3>

          <p className={'font-sans'}>Leer el susurro de la existencia que, al chocar contra los muros del olvido, regresa hacia nosotros cargado con la verdad que nos negamos a escuchar en el silencio original.</p>
        </li>
      </ol>

    </section>
    <section className="bg-onyx/90 text-terracotta py-10 px-3 grow">
    <h2 className="text-center text-3xl mb-6 font-serif text-gold font-bold">
      Poetas
    </h2>

    <div className="container mx-auto">
      {poetas.length === 0 ? (
        <div className="flex justify-center py-8">
          <CircularProgress />
        </div>
      ) : (
        <ol
          className={
    esTres
      ? 'flex flex-wrap justify-center gap-4 w-full'
      : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 w-full'
  }
        >
          {poetasVisibles.map((el) => (
            <li
              key={el.id ?? el.nombre}
              className={`flex flex-col items-center text-center shadow-md text-terracotta min-w-0 p-4 overflow-hidden ${
                esTres ? 'w-full sm:w-[calc(50%-0.5rem)] md:w-[calc(25%-0.75rem)]' : ''
              }`}
            >
              
              
              <figure style={{minHeight:'100px'}}>
                <Image
                width={50}
                height={70}
                src={el.imagen_url}
                className="mx-auto rounded-full"
                alt={el.nombre}
                unoptimized
              />
              </figure>
              <header style={{minHeight:'100px'}}>
                  <h3 className="text-gold font-bold text-2xl my-3">{el.nombre}</h3>
              </header>
            

              <article
                className="text-white mb-5 overflow-hidden break-words [-webkit-box-orient:vertical] [-webkit-line-clamp:4] [display:-webkit-box]"
                dangerouslySetInnerHTML={{ __html: el.biografia ?? '' }}
              />

              <Button
                href={`/poetas/${el.id}`}
                className="!bg-gold text-onyx hover:bg-gold-light transition-all rounded-md mt-auto p-2 w-fit mx-auto"
                variant="contained"
              >
                Poemas y biografía
              </Button>
            </li>
          ))}
        </ol>
      )}
    </div>
  </section>

  </>
}
