'use client';

import ListItem from '@mui/material/ListItem';
import { List, Button, Tabs, Tab, Box } from '@mui/material';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import OldWords from '@/components/OldWords';

function CustomTabPanel({ children, value, index, ...other }) {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      className="flex flex-wrap p-0 overflow-y-auto"
      style={{ maxHeight: '25vh' }}
      {...other}
    >
      {value === index && <Box sx={{ p: 1 }}>{children}</Box>}
    </div>
  );
}

export default function Infoword(props) {
  const ref = useRef(null);
  const [placement, setPlacement] = useState({ top: true, left: false });
  const [value, setValue] = useState(0);

  const acepciones = props.acepciones ?? [];
  const palabrasUsadas = props.palabrasUsadas ?? [];

  const sinonimos = useMemo(
    () => [...new Set(props.sinonimos ?? [])],
    [props.sinonimos]
  );
  const antonimos = useMemo(
    () => [...new Set(props.antonimos ?? [])],
    [props.antonimos]
  );

  const handleChange = (_e, nextValue) => {
    setValue(nextValue);
  };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const windowHeight = window.innerHeight;
    const windowWidth = window.innerWidth;
    const rect = el.getBoundingClientRect();

    const nextTop = rect.bottom <= windowHeight;
    const nextLeft = rect.left + rect.width > windowWidth;

    let rafId = 0;
    rafId = window.requestAnimationFrame(() => {
      setPlacement((prev) =>
        prev.top === nextTop && prev.left === nextLeft
          ? prev
          : { top: nextTop, left: nextLeft }
      );
    });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <Box
      ref={ref}
      className={`shadow-lg absolute bg-white p-5 text-black ${
        placement.top ? 'top-full' : 'bottom-full'
      } ${placement.left ? 'right-0' : 'left-0'} z-10`}
      style={{ minWidth: '40vw' }}
    >
      {palabrasUsadas.length > 1 ? (
        <OldWords words={palabrasUsadas} addWord={props.addWord} />
      ) : null}

      {props.origin ? (
        <p className="text-xs text-left border-b-amber-200 italic">
          {props.origin}
        </p>
      ) : null}

      <Tabs value={value} onChange={handleChange}>
        {acepciones.length ? (
          <Tab label="Acepciones" value={0} className="font-bold" />
        ) : null}
        {sinonimos.length ? (
          <Tab label="Sinónimos" value={1} className="font-bold" />
        ) : null}
        {antonimos.length ? (
          <Tab label="Antónimos" value={2} className="font-bold" />
        ) : null}
      </Tabs>

      <CustomTabPanel value={value} index={0}>
        <List dense className="p-0">
          {acepciones.map((el, index) => (
            <ListItem key={index} className="min-w-full p-0">
              {el.raw}
            </ListItem>
          ))}
        </List>
      </CustomTabPanel>

      <CustomTabPanel value={value} index={1}>
        {sinonimos.map((el, index) => {
          const limpia = String(el).replace('1', '');
          return (
            <Button
              key={index}
              className="m-1"
              onClick={() => props.addWord?.(limpia)}
            >
              {limpia}
            </Button>
          );
        })}
      </CustomTabPanel>

      <CustomTabPanel value={value} index={2}>
        {antonimos.map((el, index) => (
          <Button
            key={index}
            className="m-1"
            onClick={() => props.addWord?.(el)}
          >
            {el}
          </Button>
        ))}
      </CustomTabPanel>
    </Box>
  );
}