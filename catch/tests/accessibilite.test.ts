import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "../lib/contrast";

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const css = read("app/globals.css");
const charte = read("app/charte.css");

// Résout une variable : valeur littérale de :root, ou renvoi vers la charte (--color-cat-*).
function token(name: string): string {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`variable --${name} introuvable`);
  const v = m[1].trim();
  const ref = v.match(/^var\(--(color-[a-z-]+)\)$/);
  if (ref) {
    const c = charte.match(new RegExp(`--${ref[1]}:\\s*(#[0-9a-fA-F]{6})`));
    if (!c) throw new Error(`--${ref[1]} introuvable dans charte.css`);
    return c[1];
  }
  return v;
}
const T = (n: string) => token(n);

describe("contraste WCAG 2.1 AA (texte courant : 4,5)", () => {
  const WHITE = "#ffffff";
  const pairs: [string, string, string][] = [
    ["texte sur blanc", T("ink"), WHITE],
    ["gris charte sur blanc", T("grey"), WHITE],
    ["texte atténué sur blanc", T("muted"), WHITE],
    ["texte atténué sur fond de page", T("muted"), T("bg")],
    ["bleu CAT (liens) sur blanc", T("blue"), WHITE],
    ["blanc sur bleu CAT (boutons)", WHITE, T("blue")],
    ["blanc sur bleu canard (navigation)", WHITE, T("duck")],
    ["lien de navigation sur bleu canard", "#e6eef0", T("duck")],
    ["lien de navigation sur bleu canard survolé", "#e6eef0", T("duck-2")],
    ["pied de navigation sur bleu canard", "#b9cdd2", T("duck")],
    ["intitulé de section sur bleu canard", "#8fb0b8", T("duck")],
    ["pied du panneau de connexion", "#9fbfc6", T("duck")],
    ["texte du panneau de connexion", "#cfe0e4", T("duck")],
    ["badge vert", T("green-text"), T("green-bg")],
    ["badge ocre", T("ocher-text"), T("ocher-bg")],
    ["badge rouge", T("red-text"), T("red-bg")],
    ["badge turquoise", T("turquoise-text"), "#e3f2f3"],
    ["badge bleu", T("blue-dark"), T("blue-soft")],
    ["badge gris", T("grey"), T("line-2")],
    ["badge nouveau", "#8a4006", "#fbeee3"],
    ["texte vert sur fond d'alerte", T("green-text"), T("green-bg")],
    ["texte d'erreur sur fond d'alerte", T("red-text"), T("red-bg")],
  ];
  for (const [name, fg, bg] of pairs) {
    it(`${name} ≥ 4,5`, () => expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5));
  }

  it("le saumon, le vert forêt, l'orange et le turquoise ne servent jamais de texte (charte)", () => {
    // Les teintes vives ne servent que de bordure, fond ou pastille ; le texte utilise la variante foncée « -text ».
    const bad = css.split("\n").filter((l) => /(^|[;{\s])color:\s*var\(--(green|orange|turquoise|salmon|red)\)/.test(l));
    expect(bad).toEqual([]);
  });

  it("le contraste calculé est correct (blanc/noir = 21)", () => {
    expect(Math.round(contrast("#ffffff", "#000000"))).toBe(21);
  });
});

describe("accessibilité de l'interface", () => {
  it("aucune taille de texte sous 12 px", () => {
    const small = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 12).map((m) => m[0]);
    expect(small).toEqual([]);
  });
  it("le focus clavier est visible partout", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/);
    expect(css).not.toMatch(/outline:\s*none/);
  });
  it("un lien d'évitement mène au contenu principal", () => {
    expect(read("app/(app)/layout.tsx")).toMatch(/href="#contenu"/);
    expect(read("app/(app)/layout.tsx")).toMatch(/id="contenu"/);
    expect(css).toMatch(/\.skip-link/);
  });
  it("la navigation est repérée et la page courante signalée", () => {
    const s = read("components/Sidebar.tsx");
    expect(s).toMatch(/aria-label=\{t\("Navigation principale"\)\}/);
    expect(s).toMatch(/aria-current/);
  });
  it("la carte ne repose pas sur la couleur seule : tracé distinct et légende en toutes lettres", () => {
    const m = read("components/FranceMap.tsx");
    expect(m).toMatch(/dashArray/);
    expect(m).toMatch(/className="map-legend"/);
    expect(m).toMatch(/Client commun/);
    expect(m).toMatch(/Opportunité/);
  });
  it("les mouvements respectent prefers-reduced-motion", () => {
    expect(css).toMatch(/prefers-reduced-motion/);
  });
});
