import localFont from "next/font/local";
import "./globals.css";
import LayoutClient from "./LayoutClient";
import { GoogleAnalytics } from "@next/third-parties/google";

const title = localFont({
  src: [
    {
      path: '../../public/fonts/IBMPlexSerif-SemiBold.ttf',
      weight: '400'
    },
    {
      path: '../../public/fonts/IBMPlexSerif-Bold.ttf',
      weight: '700'
    }
  ],
  variable: '--font-title'
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${title.variable} font-sans`}>
      <LayoutClient>
        {children}
      </LayoutClient>
      <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_ID} />
    </html>
  );
}
