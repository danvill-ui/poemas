'use client';

import React, { useEffect, useState } from 'react';
import { Box, Typography, Slider, Button, TextField } from '@mui/material';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';

function normalizarMetricas(valores) {
  return {
    eco: valores?.eco ?? 0,
    transgresion: valores?.transgresion ?? 0,
    katarsis: valores?.katarsis ?? 0,
  };
}

const MetricasPoemasForm = ({ valoresIniciales, onGuardar }) => {
  const pathname = usePathname();
  const { data: session } = useSession();

  const match = pathname?.match(/\/poema\/([^/]+)/);
  const isEnPoema = Boolean(match);
  const poemaId = match ? match[1] : null;

  const [poemaInfoState, setPoemaInfoState] = useState({
    poemaId: null,
    titulo: '',
    autor: '',
  });
  const [metricasOverride, setMetricasOverride] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!isEnPoema || !poemaId) return;

    const controller = new AbortController();
    const urlPeticion = `/api/poema/${encodeURIComponent(poemaId)}/info`;

    fetch(urlPeticion, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPoemaInfoState({
          poemaId,
          titulo: data.titulo_poema || '',
          autor: data.autor_nombre || '',
        });
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Error en el fetch del cliente:', err);
        }
      });

    return () => controller.abort();
  }, [isEnPoema, poemaId]);

  const poemaInfo =
    isEnPoema && poemaId && poemaInfoState.poemaId === poemaId
      ? poemaInfoState
      : { titulo: '', autor: '' };

  const baseMetricas = normalizarMetricas(valoresIniciales);
  const metricas =
    metricasOverride && metricasOverride.poemaId === poemaId
      ? metricasOverride.valores
      : baseMetricas;

  const setCampoMetrica = (prop, value) => {
    setMetricasOverride((prev) => {
      const actual =
        prev && prev.poemaId === poemaId ? prev.valores : baseMetricas;
      return {
        poemaId,
        valores: { ...actual, [prop]: value },
      };
    });
  };

  const handleSliderChange = (prop) => (_event, newValue) => {
    if (!isEnPoema || !poemaId) return;
    setCampoMetrica(prop, newValue);
  };

  const handleInputChange = (prop) => (event) => {
    if (!isEnPoema || !poemaId) return;
    const value = event.target.value;

    if (value === '') {
      setCampoMetrica(prop, '');
      return;
    }

    const numValue = Number(value);
    if (!Number.isNaN(numValue) && numValue >= 0 && numValue <= 100) {
      setCampoMetrica(prop, numValue);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEnPoema || !poemaId || guardando) return;

    const payload = {
      eco: Number(metricas.eco) || 0,
      transgresion: Number(metricas.transgresion) || 0,
      katarsis: Number(metricas.katarsis) || 0,
      userId: session?.user?.id || session?.user?.email || null,
    };

    setGuardando(true);
    try {
      const response = await fetch(
        `/api/poema/${encodeURIComponent(poemaId)}/metricas`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) throw new Error('Error al guardar');

      const resultado = await response.json();
      if (typeof onGuardar === 'function') {
        onGuardar(resultado);
      }
    } catch (error) {
      console.error('Error al enviar la percepción:', error);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      className={`w-full max-w-md p-6 rounded-lg shadow-sm transition-opacity bg-marble ${
        !isEnPoema ? 'opacity-50 pointer-events-none' : 'opacity-100'
      }`}
    >
      {isEnPoema && poemaInfo.titulo && (
        <div className="mb-4">
          <Typography variant="subtitle1" className="font-serif italic text-gold">
            &ldquo;{poemaInfo.titulo}&rdquo;
          </Typography>
          {poemaInfo.autor && (
            <Typography variant="body2" className="text-aegean">
              de {poemaInfo.autor}
            </Typography>
          )}
        </div>
      )}

      {!isEnPoema && (
        <Typography variant="body2" className="text-gray-500 mb-4">
          Selecciona un poema para calificar
        </Typography>
      )}

      {/* BLOQUE ECO */}
      <Box className="mb-4">
        <div className="flex justify-between items-center mb-1">
          <Typography variant="body2" className="text-onyx font-medium">
            Eco:
          </Typography>
          <TextField
            type="number"
            value={metricas.eco}
            onChange={handleInputChange('eco')}
            disabled={!isEnPoema || guardando}
            size="small"
            slotProps={{
              htmlInput: {
                min: 0,
                max: 100,
                style: { textAlign: 'center', padding: '4px 8px' },
              },
            }}
            sx={{ width: '70px' }}
          />
        </div>
        <Slider
          value={typeof metricas.eco === 'number' ? metricas.eco : 0}
          onChange={handleSliderChange('eco')}
          disabled={!isEnPoema || guardando}
          min={0}
          max={100}
          step={1}
          valueLabelDisplay="auto"
          sx={{
            color: 'var(--orfeo-eco)',
            '& .MuiSlider-thumb': { backgroundColor: 'var(--orfeo-eco)' },
          }}
        />
      </Box>

      {/* BLOQUE TRANSGRESIÓN */}
      <Box className="mb-4">
        <div className="flex justify-between items-center mb-1">
          <Typography variant="body2" className="text-onyx font-medium">
            Transgresión:
          </Typography>
          <TextField
            type="number"
            value={metricas.transgresion}
            onChange={handleInputChange('transgresion')}
            disabled={!isEnPoema || guardando}
            size="small"
            slotProps={{
              htmlInput: {
                min: 0,
                max: 100,
                style: { textAlign: 'center', padding: '4px 8px' },
              },
            }}
            sx={{ width: '70px' }}
          />
        </div>
        <Slider
          value={
            typeof metricas.transgresion === 'number' ? metricas.transgresion : 0
          }
          onChange={handleSliderChange('transgresion')}
          disabled={!isEnPoema || guardando}
          min={0}
          max={100}
          step={1}
          valueLabelDisplay="auto"
          sx={{
            color: 'var(--orfeo-transgresion)',
            '& .MuiSlider-thumb': { backgroundColor: 'var(--orfeo-transgresion)' },
          }}
        />
      </Box>

      {/* BLOQUE KATARSIS */}
      <Box className="mb-6">
        <div className="flex justify-between items-center mb-1">
          <Typography variant="body2" className="text-onyx font-medium">
            Katarsis (Kaos):
          </Typography>
          <TextField
            type="number"
            value={metricas.katarsis}
            onChange={handleInputChange('katarsis')}
            disabled={!isEnPoema || guardando}
            size="small"
            slotProps={{
              htmlInput: {
                min: 0,
                max: 100,
                style: { textAlign: 'center', padding: '4px 8px' },
              },
            }}
            sx={{ width: '70px' }}
          />
        </div>
        <Slider
          value={typeof metricas.katarsis === 'number' ? metricas.katarsis : 0}
          onChange={handleSliderChange('katarsis')}
          disabled={!isEnPoema || guardando}
          min={0}
          max={100}
          step={1}
          valueLabelDisplay="auto"
          sx={{
            color: 'var(--orfeo-katarsis)',
            '& .MuiSlider-thumb': { backgroundColor: 'var(--orfeo-katarsis)' },
          }}
        />
      </Box>

      <Button
        type="submit"
        variant="contained"
        fullWidth
        disabled={!isEnPoema || guardando}
        sx={{
          backgroundColor: 'var(--color-gold)',
          fontFamily: 'serif',
          textTransform: 'none',
          '&:hover': { backgroundColor: 'var(--terracotta)' },
        }}
      >
        {guardando ? 'Guardando...' : 'Guardar Percepción'}
      </Button>
    </Box>
  );
};

export default MetricasPoemasForm;