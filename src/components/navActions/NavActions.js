'use client';

import { Button, Tooltip } from "@mui/material";
import { useCallback, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import AutoComplete from './modules/autocomplete';
import AutoresPorLetra from "./modules/searchPoetas";
import { useSelector, useDispatch } from "react-redux";
import {
  setOpen,
  setActiveButton,
  setActivePanel,
  setPreserveOpenOnNavigation,
} from "@/lib/store/searchSlice";
import { useSession } from "next-auth/react"
import AuthForm from "@/app/login/AuthForm";
import Image from "next/image";

export default function NavActions() {
  const dispatch = useDispatch();
  const pathname = usePathname();
  const prevPathnameRef = useRef(pathname);
  const navRef = useRef(null);
  const panelRef = useRef(null);
  const { data: session } = useSession();

  console.log("Session data in NavActions:", session);

  const { open, activeBtn, preserveOpenOnNavigation } = useSelector((state) => state.search);

  const handleClick = (btnId) => {
    dispatch(setActivePanel(btnId));
  };

  const reset = useCallback(() => {
    dispatch(setOpen(false));
    dispatch(setActiveButton(null));
  }, [dispatch]);

  // Cerrar solo al navegar a otra ruta (no en el montaje inicial)
  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      if (preserveOpenOnNavigation) {
        dispatch(setPreserveOpenOnNavigation(false));
      } else {
        reset();
      }
    }
  }, [pathname, preserveOpenOnNavigation, dispatch, reset]);

  // Cerrar al hacer clic fuera cuando el panel está abierto
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event) => {
      const target = event.target;
      const insideNav = navRef.current && navRef.current.contains(target);
      const insidePanel = panelRef.current && panelRef.current.contains(target);

      if (!insideNav && !insidePanel) {
        reset();
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => document.removeEventListener("click", handleClickOutside);
  }, [open, reset]);

  return (
    <div className="relative ms-auto">
      <nav ref={navRef} id="OrfeoActions" className="flex items-center gap-1 sm:gap-2">
        <Tooltip title="Buscador de poetas" arrow disableFocusListener>
          <Button
            type="button"
            onClick={() => handleClick("door")}
            className={`min-w-0 p-1.5 sm:p-2 border-2 transition-all duration-300 ${
              activeBtn === "door"
                ? "!border-onyx !text-onyx !bg-white"
                : "!border-transparent !text-gold !bg-marble"
            }`}
          >
            <Image width={50} height={50} src="/img/icons/soplo.svg" className="w-8 sm:w-[50px] h-auto" alt="Soplo" />
          </Button>
        </Tooltip>

        <Tooltip title="Buscador de poemas" arrow disableFocusListener>
          <Button
            type="button"
            onClick={() => handleClick("search")}
            className={`min-w-0 p-1.5 sm:p-2 border-2 transition-all duration-300 ${
              activeBtn === "search"
                ? "!border-onyx !text-onyx !bg-white"
                : "!border-transparent !text-gold !bg-marble"
            }`}
          >
            <Image width={50} height={50} src="/img/icons/lira.svg" className="w-8 sm:w-[50px] h-auto" alt="Lira" />
          </Button>
        </Tooltip>
           <Button onClick={() => handleClick("list")} className={`min-w-0 p-1.5 sm:p-2 border-2 transition-all duration-300 ${
            activeBtn === "list" 
              ? "!border-onyx !text-onyx !bg-white" 
              : "!border-transparent !text-gold !bg-marble"
            }`}>
             <Image src={`${session ? '/img/icons/puerta_abierta.svg' : '/img/icons/puerta_cerrada.svg'}`} width={50} height={50} className="w-8 sm:w-[50px] h-auto" alt="Lira" />
          </Button>
      </nav>

      {open && (
        <nav
          ref={panelRef}
          className="shadow-lg bg-white fixed min-h-[80vh] md:min-h-[70vh] max-h-[90vh] overflow-y-auto left-0 w-full top-[var(--height-header,69px)] px-4 py-4 z-50"
        >
          <div className="md:hidden flex justify-end mb-2 absolute top-0 right-0">
            <Button
              type="button"
              onClick={reset}
              className="min-w-0 p-2 text-onyx z-10"
              aria-label="Cerrar menú"
            >
              <span className="ph ph-x text-xl" />
            </Button>
          </div>

          {activeBtn === 'search' ? <AutoComplete /> : null}
          {activeBtn === 'door' ? <AutoresPorLetra /> : null}
          {activeBtn === 'list' ? <AuthForm /> : null}
        </nav>
      )}
    </div>
  );
}