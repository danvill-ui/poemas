import Estrofa from "@/components/_Estrofa"
import Link from "next/link"
import { CircularProgress } from "@mui/material"
import './_Poema.css'
import obtenerColorEmocionalPersonalizado from "@/components/functions/poemColor";
import { TarjetaPoemaEmocional, obtenerColorEmocionalOrfeo } from "@/components/Poema/TarjetaPoemaEmocional"

export default function Poema({ poema, relacionados, esAutordelPoema }) {
  const poemaData = poema;

  if (!poemaData?.estrofas || !poemaData.poema) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <CircularProgress color="inherit" sx={{ color: '#D4AF37' }} />
      </div>
    );
  }
  

  console.log('poema',poema)

  const color = obtenerColorEmocionalPersonalizado(poemaData.poema.eco, poemaData.poema.transgresion, poemaData.poema.katarsis);

  console.log('color en poema',color)
  return (
    <>
      <section className="text-center mb-9 md:text-center font-sans text-onyx text-2xl p-3" >
        {poemaData.estrofas?.map((est, index) => (
          <Estrofa key={index} estrofa={est.versos} className={'estrofa'} />
        ))}
      </section>

      <section>
        <TarjetaPoemaEmocional eco={poemaData.poema.eco} transgresion={poemaData.poema.transgresion} katarsis={poemaData.poema.katarsis}/>
      </section>
      
      <section>
        <h2 className="container mt-5 text-bold"><b>Sentimientos parecidos:</b></h2><br/>
        <ol className='grid-container container mb-5'>
          {relacionados? relacionados?.map((el, index) => (
            <li key={index} className={'grid-col-3 border border-bold flex p-3 shadow-lg rounded-lg bg-gold/10 '}>
              <div className={'mx-auto'}> 
                <Link href={`/poema/${el.poema_id}`} className={'text-serif uppercase text-gold text-center flex flex-col'}>
                  {el.autor_imagen?<img src={el.autor_imagen} style={{width: 50, height: 50,borderRadius:'100%'}} className={'mx-auto my-2'} alt={el.autor_nombre} />: <div style={{width: 50, height: 50}} className={'mx-auto my-2'}/>}
                  <b>{el.autor_nombre}</b>
                  {el.titulo_poema}
                </Link>
              </div>
            </li>
          )):null}
        </ol>
      </section>
    </>
  );
}