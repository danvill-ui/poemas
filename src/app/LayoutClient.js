'use client';

import { ThemeProvider, createTheme } from '@mui/material/styles';
import { Provider } from 'react-redux';
import { store } from '@/lib/store/store';
import { SessionProvider } from 'next-auth/react';
import { useSelector } from "react-redux";
import Link from "next/link";
import NavActions from '@/components/navActions/NavActions';
import AuthAside from '@/components/auth/AuthAside'
import AuthSync from '@/app/AuthSync';
import Image from 'next/image';

// Definimos el tema fuera del componente para evitar recrearlo en cada render
const theme = createTheme({
  palette: {
    primary: {
      main: '#B89D66', // Gold
      contrastText: '#F2EFE9', // Marble
    },
    secondary: {
      main: '#1C1C1C', // Onyx
    },
    background: {
      default: '#F2EFE9', // Marble
      paper: '#FFFFFF',
    },
    text: {
      primary: '#1C1C1C', // Onyx
      secondary: '#B89D66', // Gold
    },
  },
});

 function InsideLayout({children}) {

  const { open } = useSelector((state) => state.search);
  
return  <body className={`flex flex-col h-full bg-white p-0 bg-black ${open ? 'overflow-hidden' : ''}` } style={{minHeight: '100vh'}}>
  <header className="shadow-lg bg-marble fixed top-0 w-full z-[200] text-primary flex h-[var(--height-header)]">
            <div className="w-full md:container md:mx-auto flex items-center ps-3">
              <Link href={'/'}>
                <h1 className="flex-grow-0 font-serif uppercase text-xl text-onyx text-center fw-bold tracking-wider">
                  <Image src={'/img/logo.svg'} width={150} height={50} alt="Logo" />
                </h1>
              </Link>
              <NavActions />
            </div>
          </header>

          <main 
            className={`flex justify-start flex-col flex-1 relative mt-[var(--height-header)] z-[1] `}
          >
            <AuthAside/>
            
            {children}
          </main>

          <footer className="bg-onyx text-white text-center text-sm py-3">
            <small>Proyecto Creado por <a href="https://www.linkedin.com/in/danvill/" target="_blank" rel="noopener noreferrer" className="text-white hover:underline">Daniel Villagrán</a></small>
          </footer>
          </body>
    
}
export default function LayoutClient({ children }) {
  return (
    // 2. Envolver la aplicación con el SessionProvider
    <SessionProvider>
      <Provider store={store}>
        <ThemeProvider theme={theme}>
          <AuthSync />
          <InsideLayout>{children}</InsideLayout>
        </ThemeProvider>
      </Provider>
    </SessionProvider>
  );
}
       