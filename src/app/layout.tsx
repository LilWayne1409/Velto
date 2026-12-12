import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { ServiceWorkerController } from "@/components/pwa/pwa-register";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velto Scope",
  description: "Kunden, Einsatzorte und Aufträge für kleine Dienstleistungsunternehmen organisieren.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Velto", statusBarStyle: "default" },
  icons: { apple: "/icons/icon-192.png" },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = { themeColor: "#172033" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Script id="dashboard-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <ServiceWorkerController />
        {children}
      </body>
    </html>
  );
}
