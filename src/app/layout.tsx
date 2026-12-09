import type { Metadata, Viewport } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";
import { ServiceWorker } from "@/components/ServiceWorker";
import { getRepo } from "@/lib/data";

export const metadata: Metadata = {
  title: { default: "Penca", template: "%s · Penca" },
  description: "Pronósticos de fútbol con tus grupos: Libertadores, Sudamericana y Uruguayo.",
  applicationName: "Penca",
  appleWebApp: { capable: true, title: "Penca", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0f131b" },
  ],
};

// Antes del login el tema sale de localStorage; con sesión manda users.theme (data-theme-source="user").
const themeScript = `(function(){try{var d=document.documentElement;if(d.dataset.themeSource==="user"){localStorage.setItem("penca-theme",d.dataset.theme);return;}var t=localStorage.getItem("penca-theme");if(t==="dark"||t==="light")d.dataset.theme=t;}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let theme: "light" | "dark" = "light";
  let fromUser = false;
  try {
    const me = await (await getRepo()).getMe();
    if (me) { theme = me.theme; fromUser = true; }
  } catch {
    // sin base configurada: tema claro por defecto
  }
  return (
    <html lang="es-UY" data-theme={theme} data-theme-source={fromUser ? "user" : "local"} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
