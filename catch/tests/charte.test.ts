import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");

// Valeurs de la charte (PRD « Charte graphique »).
const CHARTE: Record<string, string> = {
  "cat-blue": "#19558c",
  "cat-duck": "#003d4b",
  "cat-turquoise": "#0e8d9a",
  "cat-grey": "#5a5a5a",
  "cat-salmon": "#f3955d",
  "cat-light": "#dad4cc",
  "cat-forest": "#7f8c5e",
  "cat-orange": "#df680f",
  "cat-ochre": "#a54c45",
};

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(path.join(root, dir))) {
    const rel = path.join(dir, n);
    if (statSync(path.join(root, rel)).isDirectory()) walk(rel, out);
    else if (/\.(tsx?|css|mjs)$/.test(n)) out.push(rel);
  }
  return out;
}

describe("charte graphique dans le code", () => {
  const css = read("app/charte.css");

  it("déclare chaque couleur de la charte, avec la bonne valeur, dans app/charte.css", () => {
    for (const [name, hex] of Object.entries(CHARTE)) {
      expect(css, name).toMatch(new RegExp(`--color-${name}:\\s*${hex}\\b`, "i"));
    }
  });

  it("les quatre variables du TRD existent (cat-blue, cat-duck, cat-turquoise, cat-grey)", () => {
    for (const n of ["cat-blue", "cat-duck", "cat-turquoise", "cat-grey"]) expect(css).toContain(`--color-${n}:`);
  });

  it("aucune valeur de charte en dur dans app/, components/ ou lib/ (hors app/charte.css)", () => {
    const offenders: string[] = [];
    for (const dir of ["app", "components", "lib"]) {
      for (const f of walk(dir)) {
        if (f === path.join("app", "charte.css")) continue;
        const txt = read(f);
        for (const hex of Object.values(CHARTE)) if (new RegExp(hex, "i").test(txt)) offenders.push(`${f} : ${hex}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("Raleway est auto-hébergée (next/font/local), sans Google Fonts ni @fontsource en CSS", () => {
    const layout = read("app/layout.tsx");
    expect(layout).toContain('from "next/font/local"');
    expect(layout).not.toMatch(/next\/font\/google|fonts\.googleapis/);
    expect(layout).not.toMatch(/import "@fontsource/);
  });

  it("Tailwind n'importe pas le preflight (écrans existants préservés)", () => {
    expect(read("app/tailwind.css")).not.toMatch(/@import\s+["']tailwindcss(\/preflight(\.css)?)?["']/);
  });
});
