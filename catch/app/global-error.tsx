"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

// Dernier filet : erreur de rendu non gérée. Message en français : ce qui s'est passé et quoi faire.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="fr">
      <body style={{ fontFamily: "Calibri, system-ui, sans-serif", padding: 32 }}>
        <h1>Une erreur est survenue</h1>
        <p>La page n&apos;a pas pu s&apos;afficher. Rechargez la page ; si le problème persiste, prévenez l&apos;administrateur.</p>
      </body>
    </html>
  );
}
