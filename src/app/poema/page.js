import { Box, Typography } from '@mui/material';

export default function PoemaVista({ titulo, autor, texto, estrofas }) {
  const tieneEstrofas = Array.isArray(estrofas) && estrofas.length > 0;

  return (
    <Box
      component="article"
      className="poema mx-2 my-auto p-6 bg-white rounded-lg shadow-sm border"
    >
      {titulo ? (
        <Typography component="h1" variant="h5" className="font-serif font-bold mb-1">
          {titulo}
        </Typography>
      ) : null}

      {autor ? (
        <Typography variant="subtitle2" className="text-gray-500 mb-4">
          {autor}
        </Typography>
      ) : null}

      {tieneEstrofas ? (
        <div className="space-y-4 font-serif leading-relaxed">
          {estrofas.map((estrofa, i) => (
            <p key={estrofa.id ?? i} className="whitespace-pre-line">
              {typeof estrofa === 'string' ? estrofa : estrofa.contenido}
            </p>
          ))}
        </div>
      ) : (
        <p className="whitespace-pre-line font-serif leading-relaxed">
          {texto || ''}
        </p>
      )}
    </Box>
  );
}