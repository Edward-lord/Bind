import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { frFR } from "@clerk/localizations";
import "@fontsource/raleway/400.css";
import "@fontsource/raleway/500.css";
import "@fontsource/raleway/600.css";
import "@fontsource/raleway/700.css";
import "@fontsource/raleway/800.css";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { I18nProvider } from "@/components/I18n";
import { getLang } from "@/lib/i18n-server";
import { currentAuthMode } from "@/lib/auth";

export const metadata: Metadata = {
  title: "CATch — Groupe CAT",
  description: "Veille concurrentielle et prospection — Cargo France & MOTObyCAT",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const page = (
    <html lang={lang}>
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
