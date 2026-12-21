import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Code hérité : les règles React « compilateur » et le lien interne passent en avertissement,
    // à traiter écran par écran lors du portage (phase 2), pas en bloc ici.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
  globalIgnores([".next/**", "node_modules/**", "worker/**", "design-system/**", "next-env.d.ts"]),
]);
