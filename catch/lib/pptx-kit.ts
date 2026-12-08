// Gabarits PowerPoint reprenant la charte des modèles CAT (Business case, Product sheet, Country presentation) :
// couverture bleu canard + pastille logo + frise de véhicules, titres en capitales gris foncé, bandeaux turquoise,
// pied « Groupe CAT » sur filet, bande bleu canard verticale de 0,28 po. Cadres fixes, textes tronqués en amont,
// aucune police sous 11 pt.
import PptxGenJS from "pptxgenjs";
import { LOGO_PASTILLE_PNG, FRISE_VEHICULES_PNG, FRISE_RATIO } from "./brand-assets";

export const C = {
  duck: "003D4B", blue: "19558C", greyBlue: "556A85", ocher: "AC8300", red: "A54C45", green: "7F8C5E", mole: "A59683",
  dark: "5A5A5A", light: "DAD4CC", turquoise: "0E8D9A", orange: "DF680F", ink: "2A2A2A", white: "FFFFFF", sand: "E9E5DF", line: "E4E0D9",
  redText: "8A3A33", greenText: "4F5B33", ocherText: "7A5C00",
};
export const FONT = "Calibri";
export const W = 13.333, H = 7.5;
export const MIN_PT = 11;

/** Tronque un texte (au mot) pour qu'il tienne dans un cadre fixe. */
export function fit(s: string | null | undefined, max: number): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,;:.\-–—\s]+$/, "") + "…";
}

/** Capacité approximative d'un cadre en caractères (Calibri, interligne 1,15). */
export function capacity(wIn: number, hIn: number, pt: number): number {
  const charsPerLine = Math.floor((wIn * 72) / (pt * 0.5));
  const lines = Math.max(1, Math.floor((hIn * 72) / (pt * 1.3)));
  return charsPerLine * lines;
}

export function newDeck(title: string): PptxGenJS {
  const p = new PptxGenJS();
  p.layout = "LAYOUT_WIDE";
  p.author = "CATch — Groupe CAT";
  p.company = "Groupe CAT";
  p.title = title;
  p.theme = { headFontFace: FONT, bodyFontFace: FONT };
  return p;
}

export function cover(p: PptxGenJS, title: string, subtitle: string, date: string) {
  const s = p.addSlide();
  s.background = { color: C.duck };
  s.addImage({ data: LOGO_PASTILLE_PNG, x: W - 1.75, y: 0.35, w: 1.25, h: 1.25 });
  s.addText(fit(title, 60), { x: 0.9, y: 2.45, w: 10.6, h: 1.0, fontFace: FONT, fontSize: 36, color: C.white, bold: false, valign: "bottom", margin: 0 });
  s.addText(fit(subtitle, 110), { x: 0.9, y: 3.5, w: 10.6, h: 0.5, fontFace: FONT, fontSize: 18, color: C.white, italic: true, margin: 0 });
  s.addText(date, { x: 0.9, y: 4.05, w: 6, h: 0.4, fontFace: FONT, fontSize: 14, color: C.light, margin: 0 });
  const fw = 10.8;
  s.addImage({ data: FRISE_VEHICULES_PNG, x: 0.9, y: 6.2, w: fw, h: fw / FRISE_RATIO });
  s.addText("Usage interne · confidentiel", { x: 0.9, y: 6.85, w: 5, h: 0.3, fontFace: FONT, fontSize: 11, color: C.light, margin: 0 });
  return s;
}

export function divider(p: PptxGenJS, title: string, subtitle: string) {
  const s = p.addSlide();
  s.background = { color: C.duck };
  s.addImage({ data: LOGO_PASTILLE_PNG, x: W - 1.55, y: 0.35, w: 1.05, h: 1.05 });
  s.addText(fit(title, 50).toUpperCase(), { x: 0.9, y: 2.7, w: 10.5, h: 0.9, fontFace: FONT, fontSize: 32, bold: true, color: C.white, margin: 0 });
  s.addText(fit(subtitle, 120), { x: 0.9, y: 3.6, w: 10.5, h: 0.6, fontFace: FONT, fontSize: 16, italic: true, color: C.light, margin: 0 });
  const fw = 10.8;
  s.addImage({ data: FRISE_VEHICULES_PNG, x: 0.9, y: 6.2, w: fw, h: fw / FRISE_RATIO });
  return s;
}

const pages = new WeakMap<PptxGenJS, number>();

export function content(p: PptxGenJS, title: string, subtitle?: string) {
  const s = p.addSlide();
  const pageNo = (pages.get(p) ?? 1) + 1;
  pages.set(p, pageNo);
  s.background = { color: C.white };
  s.addShape("rect", { x: 0, y: 0, w: 0.28, h: H, fill: { color: C.duck }, line: { color: C.duck, width: 0 } });
  s.addText(fit(title, 70).toUpperCase(), { x: 0.6, y: 0.22, w: 12.2, h: 0.55, fontFace: FONT, fontSize: 24, bold: true, color: C.dark, margin: 0, valign: "bottom" });
  s.addShape("line", { x: 0.6, y: 0.85, w: 12.3, h: 0, line: { color: C.dark, width: 0.75 } });
  if (subtitle) s.addText(fit(subtitle, 140), { x: 0.6, y: 0.9, w: 12.2, h: 0.35, fontFace: FONT, fontSize: 13, italic: true, color: C.blue, margin: 0 });
  // Pied de page : filet + « Groupe CAT »
  s.addShape("line", { x: 0.6, y: 7.06, w: 10.75, h: 0, line: { color: C.duck, width: 0.75 } });
  s.addText("Groupe CAT", { x: 11.4, y: 6.9, w: 1.5, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: C.blue, margin: 0, align: "right" });
  s.addShape("line", { x: 12.9, y: 7.06, w: 0.13, h: 0, line: { color: C.duck, width: 0.75 } });
  s.addText("Usage interne · confidentiel", { x: 0.6, y: 7.12, w: 4, h: 0.25, fontFace: FONT, fontSize: 11, color: C.dark, margin: 0 });
  s.addText(String(pageNo), { x: 12.3, y: 7.12, w: 0.6, h: 0.25, fontFace: FONT, fontSize: 11, color: C.dark, margin: 0, align: "right" });
  return s;
}

type Slide = PptxGenJS.Slide;

export function band(s: Slide, text: string, x: number, y: number, w: number, color = C.turquoise, h = 0.34) {
  s.addShape("rect", { x, y, w, h, fill: { color }, line: { color, width: 0 } });
  s.addText(fit(text, Math.floor(w * 9)).toUpperCase(), { x, y, w, h, fontFace: FONT, fontSize: 12, bold: true, color: C.white, align: "center", valign: "middle", margin: 2 });
}

export function textBox(s: Slide, text: string, x: number, y: number, w: number, h: number, opts: { size?: number; color?: string; bold?: boolean; italic?: boolean; align?: "left" | "center" | "right"; fill?: string; valign?: "top" | "middle" | "bottom" } = {}) {
  const size = Math.max(MIN_PT, opts.size ?? 12);
  s.addText(fit(text, capacity(w - 0.1, h - 0.05, size)), {
    x, y, w, h, fontFace: FONT, fontSize: size, color: opts.color ?? C.ink, bold: opts.bold, italic: opts.italic, align: opts.align ?? "left", valign: opts.valign ?? "top", margin: 4,
    fill: opts.fill ? { color: opts.fill } : undefined, paraSpaceAfter: 2,
  });
}

export function bullets(s: Slide, items: string[], x: number, y: number, w: number, h: number, opts: { size?: number; color?: string; max?: number; bulletColor?: string } = {}) {
  const size = Math.max(MIN_PT, opts.size ?? 12);
  const list = items.filter(Boolean).slice(0, opts.max ?? 6);
  if (!list.length) return;
  const per = Math.max(30, Math.floor(capacity(w - 0.35, h, size) / list.length));
  s.addText(
    list.map((t) => ({ text: fit(t, per), options: { bullet: { code: "25A0" }, color: opts.color ?? C.ink, breakLine: true } })),
    { x, y, w, h, fontFace: FONT, fontSize: size, valign: "top", margin: 4, paraSpaceAfter: 3 },
  );
}

export function figure(s: Slide, value: string, label: string, x: number, y: number, w = 2.2, h = 0.95, color = C.dark) {
  s.addShape("rect", { x, y, w, h, fill: { color: C.sand }, line: { color: C.sand, width: 0 } });
  s.addText(fit(value, 12), { x, y: y + 0.06, w, h: h * 0.55, fontFace: FONT, fontSize: 26, bold: true, color, align: "center", valign: "middle", margin: 0 });
  s.addText(fit(label, Math.floor(w * 11)), { x: x + 0.05, y: y + h * 0.58, w: w - 0.1, h: h * 0.38, fontFace: FONT, fontSize: 11, color: C.dark, align: "center", valign: "top", margin: 0 });
}

export function bars(s: Slide, rows: { label: string; value: number; color?: string }[], x: number, y: number, w: number, h: number, opts: { labelW?: number; max?: number } = {}) {
  const list = rows.slice(0, opts.max ?? 12);
  if (!list.length) return;
  const labelW = opts.labelW ?? 2.8;
  const rowH = Math.min(0.42, h / list.length);
  const maxV = Math.max(1, ...list.map((r) => r.value));
  const barMax = w - labelW - 0.8;
  list.forEach((r, i) => {
    const yy = y + i * rowH;
    s.addText(fit(r.label, Math.floor(labelW * 10)), { x, y: yy, w: labelW, h: rowH, fontFace: FONT, fontSize: 12, color: C.ink, align: "right", valign: "middle", margin: 4 });
    const bw = Math.max(0.04, (r.value / maxV) * barMax);
    s.addShape("rect", { x: x + labelW + 0.1, y: yy + rowH * 0.2, w: bw, h: rowH * 0.6, fill: { color: r.color ?? C.turquoise }, line: { color: r.color ?? C.turquoise, width: 0 } });
    s.addText(String(r.value), { x: x + labelW + 0.15 + bw, y: yy, w: 0.7, h: rowH, fontFace: FONT, fontSize: 12, bold: true, color: C.dark, valign: "middle", margin: 2 });
  });
}

export async function toBuffer(p: PptxGenJS): Promise<Buffer> {
  const out = await p.write({ outputType: "nodebuffer" });
  return out as Buffer;
}
