import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { buildWorkbook } from "@/lib/export-xlsx";
import { buildVeillePptx, buildFichePptx, buildBusinessCasePptx } from "@/lib/export-pptx";
import { fit, capacity } from "@/lib/pptx-kit";
import { exportData, target } from "./fixtures";
import { writeFileSync, mkdirSync } from "node:fs";

const OUT = process.env.EXPORT_OUT; // facultatif : dossier où écrire les fichiers pour un contrôle visuel
function save(name: string, buf: Buffer) {
  if (!OUT) return;
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${name}`, buf);
}
const isZip = (b: Buffer) => b[0] === 0x50 && b[1] === 0x4b;

describe("exports", () => {
  it("classeur Excel : 7 feuilles", async () => {
    const buf = await buildWorkbook(exportData());
    expect(isZip(buf)).toBe(true);
    save("catch.xlsx", buf);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets).toHaveLength(7);
  });
  it("présentation de veille", async () => {
    const buf = await buildVeillePptx(exportData());
    expect(isZip(buf)).toBe(true);
    save("veille.pptx", buf);
  });
  it("fiche entreprise et business case", async () => {
    const t = target(0);
    const fiche = await buildFichePptx({
      name: t.company, registry: { ...t.registry!, categorie: "ETI", naf: "29.10Z", etablissements_ouverts: 4 },
      crm: { status: "client", owner: "Commercial Test", account: t.company, kind: "exact" },
      segments: [{ segmentEn: "Trucks & Trailers", type: "cible", name: "Fictif" }],
      competitors: [{ name: "Concurrent Alpha", level: "verifiee", source: "Presse" }, { name: "Concurrent Beta", level: "cite_presse", source: "Presse" }],
      roles: [{ label: "Directeur achats" }, { label: "Responsable transport" }, { label: "Directeur supply chain" }],
      news: [{ title: "Actualité fictive très longue ".repeat(5), published_at: "2026-11-01", source: "Presse" }],
      target: { status: t.status, priority: t.priority, score: t.score, confidence: t.confidence, summary: t.summary, angle: t.angle },
      plan: { angle: t.angle!, services: ["Transport de véhicules"], hooks: [{ text: "Nouvel entrepôt", fact: 1 }], messages: [{ role: "Directeur achats", linkedin: "Message LinkedIn fictif." }] },
    });
    save("fiche.pptx", fiche);
    const bc = await buildBusinessCasePptx(t, 2);
    save("business.pptx", bc);
    expect(isZip(fiche) && isZip(bc)).toBe(true);
  });
  it("fit coupe proprement les textes trop longs", () => {
    const s = fit("mot ".repeat(100), 50);
    expect(s.length).toBeLessThanOrEqual(50);
    expect(s.endsWith("…")).toBe(true);
    expect(capacity(4, 1, 11)).toBeGreaterThan(0);
  });
});
