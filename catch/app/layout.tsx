import type { Metadata } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { frFR } from "@clerk/localizations";
import "leaflet/dist/leaflet.css";
import "./tailwind.css";
import "./globals.css";
import { I18nProvider } from "@/components/I18n";
import { getLang } from "@/lib/i18n-server";
import { currentAuthMode } from "@/lib/auth";

// Raleway auto-hébergée (aucun appel à Google Fonts) : fichiers du paquet @fontsource, servis par next/font.
const raleway = localFont({
  src: [
    { path: "../node_modules/@fontsource/raleway/files/raleway-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/raleway/files/raleway-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../node_modules/@fontsource/raleway/files/raleway-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../node_modules/@fontsource/raleway/files/raleway-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "../node_modules/@fontsource/raleway/files/raleway-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-raleway",
  display: "swap",
  fallback: ["Calibri", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "CATch — Groupe CAT",
  description: "Veille concurrentielle et prospection — Cargo France & MOTObyCAT",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const page = (
    <html lang={lang} className={raleway.variable}>
      <body>
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </body>
    </html>
  );
  // Avec Clerk : interface d'authentification en français. Sans Clerk (transitoire) : ancienne connexion.
  return currentAuthMode() === "clerk" ? (
    <ClerkProvider localization={frFR} signInUrl="/sign-in" signUpUrl="/sign-up">
      {page}
    </ClerkProvider>
  ) : (
    page
  );
}
