'use client'
import { useState } from "react"
import { Button } from "@mui/material"

export default function BiografiaPoeta({ biografiaPoeta }) {
  const [biografia, setBiografia] = useState(false)

  if (!biografiaPoeta) return null

  return (
    <nav className="mx-auto text-center my-5 md:my-0 md:text-left">
      <div className="md:hidden">
        <Button
          onClick={() => setBiografia(!biografia)}
        >
          Biografía
          <i className={`ph ${biografia ? 'ph-caret-up' : 'ph-caret-down'} ms-2 text-lg`} />
        </Button>
      </div>

      <article
        className={`container text-left mt-3 md:mt-0 ${biografia ? 'block' : 'hidden'} md:block`}
        dangerouslySetInnerHTML={{
          __html: biografiaPoeta.replaceAll('<br/><br/>', '<br/>')
        }}
      />
    </nav>
  )
}