'use client'
import Poema from "./_Poema";

export default function ContentPoem(props){
    const {poema,relacionados}=props
    console.log('relacionados',relacionados)
return <Poema poema={poema} relacionados={relacionados} {...props}/>   

}