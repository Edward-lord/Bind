// Export Excel de prospection : feuilles Prospection, Décideurs, Preuves, Concurrents, Signaux, Veille secteur,
// Méthodologie — couleurs de la charte CAT, filtres et volets figés.
import ExcelJS from "exceljs";
import type { ExportData } from "./export-data";
import { EVIDENCE_LABEL, PRIORITY_LABEL, type EvidenceStatus, type Priority } from "./evidence";
import { CAT_STATUS_LABEL, type CatStatus } from "./crm";
import { orderedRoles } from "./roles";
import { regionName } from "./regions";
import { SIGNAL_LABEL, type SignalKind } from "./signals";
import { SEGMENTS } from "./segments";

const DUCK = "FF003D4B", BLUE = "FF19558C", LIGHT = "FFEFECE7";
const FILL: Record<string, string> = { haute: "FFF5E7E5", moyenne: "FFF6EFD9", basse: "FFEFECE7", client_confirme: "FFEDF0E2", client_probable: "FFF6EFD9", signal_faible: "FFEFECE7" };
const PIPE: Record<string, string> = { a_qualifier: "À qualifier", a_contacter: "À contacter", contacte: "Contacté", rdv: "RDV", rejete: "Rejeté" };

function sheet(wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width: number }[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }], properties: { tabColor: { argb: BLUE } } });
  ws.columns = cols;
  const h = ws.getRow(1);
  h.font = { name: "Calibri", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: DUCK } };
  h.alignment = { vertical: "middle", wrapText: true };
  h.height = 30;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

function finish(ws: ExcelJS.Worksheet) {
  ws.eachRow((row, i) => {
    if (i === 1) return;
    row.alignment = { vertical: "top", wrapText: true };
    row.font = { name: "Calibri", size: 10, color: { argb: "FF2A2A2A" } };
    if (i % 2 === 0) row.eachCell((c) => { if (!c.fill || (c.fill as ExcelJS.FillPattern).pattern !== "solid") c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFAF9F7" } }; });
  });
}

function link(url: string) {
  return url ? { text: url.length > 70 ? url.slice(0, 67) + "…" : url, hyperlink: url } : "";
}

export async function buildWorkbook(d: ExportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "CATch — Groupe CAT";
  wb.created = d.generatedAt;

  const p = sheet(wb, "Prospection", [
    { header: "Entreprise", key: "company", width: 28 }, { header: "Type", key: "kind", width: 22 }, { header: "Niveau de preuve", key: "status", width: 17 },
    { header: "Priorité", key: "priority", width: 10 }, { header: "Score", key: "score", width: 8 }, { header: "Confiance", key: "confidence", width: 10 },
    { header: "Concurrents", key: "competitors", width: 24 }, { header: "Secteur", key: "sector", width: 20 }, { header: "Segment CAT", key: "segment", width: 20 },
    { header: "Statut CRM", key: "crm", width: 20 }, { header: "Commercial", key: "owner", width: 16 }, { header: "Région", key: "region", width: 20 },
    { header: "Suivi", key: "pipeline", width: 12 }, { header: "Synthèse", key: "summary", width: 50 }, { header: "Angle d'approche", key: "angle", width: 45 },
    { header: "Actions", key: "actions", width: 45 }, { header: "Services CAT", key: "services", width: 35 }, { header: "Preuves (vérifiées / total)", key: "ev", width: 14 },
  ]);
  for (const t of d.targets) {
    const seg = SEGMENTS.find((s) => s.id === t.segment);
    const row = p.addRow({
      company: t.company, kind: t.kind === "risque" ? "Client commun (risque)" : "Pas encore chez nous (opportunité)",
      status: EVIDENCE_LABEL[t.status as EvidenceStatus] ?? t.status, priority: PRIORITY_LABEL[t.priority as Priority] ?? t.priority,
      score: t.score, confidence: t.confidence, competitors: t.competitors.join(", "), sector: t.sector ?? "Non évalué",
      segment: seg ? `${seg.labelEn} (${t.segment_type === "actuel" ? "compte actuel" : "cible"})` : "",
      crm: t.cat_status ? `${CAT_STATUS_LABEL[t.cat_status as CatStatus]}${t.overlap === "approx" ? " (rapprochement approx.)" : ""}` : "Absent du CRM",
      owner: t.cat_owner ?? "", region: regionName(t.registry?.departement) ?? "", pipeline: PIPE[t.pipeline_status] ?? t.pipeline_status,
      summary: t.summary ?? "", angle: t.angle ?? "", actions: (t.actions ?? []).join("\n"), services: (t.services ?? []).join("\n"), ev: `${t.verified_count} / ${t.evidence_count}`,
    });
    row.getCell("priority").fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL[t.priority] ?? LIGHT } };
    row.getCell("status").fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL[t.status] ?? LIGHT } };
    row.getCell("kind").font = { name: "Calibri", size: 10, bold: true, color: { argb: t.kind === "risque" ? "FF8A3A33" : "FF4F5B33" } };
  }
  finish(p);

  const dm = sheet(wb, "Décideurs", [
    { header: "Entreprise", key: "company", width: 28 }, { header: "Fonction / personne", key: "role", width: 34 }, { header: "Origine", key: "origin", width: 22 },
    { header: "Contact", key: "contact", width: 30 }, { header: "Recherche Sales Navigator", key: "sn", width: 40 }, { header: "Recherche LinkedIn", key: "li", width: 40 },
  ]);
  for (const t of d.targets.slice(0, 300)) {
    for (const r of orderedRoles(t.company, t.roles ?? []).slice(0, 6)) dm.addRow({ company: t.company, role: r.label, origin: r.fromAnalysis ? "Proposé par l'analyse" : "Fonction prioritaire", contact: "", sn: link(r.salesNav), li: link(r.linkedin) });
    for (const g of (t.registry?.dirigeants ?? []).slice(0, 4)) dm.addRow({ company: t.company, role: `${g.nom}${g.qualite ? ` — ${g.qualite}` : ""}`, origin: "Dirigeant (registre)", contact: "", sn: "", li: "" });
    for (const c of d.contacts.filter((c) => t.cat_account && c.account_name === t.cat_account).slice(0, 6)) dm.addRow({ company: t.company, role: `${c.name}${c.title ? ` — ${c.title}` : ""}`, origin: "Contact CRM CAT", contact: [c.email, c.mobile].filter(Boolean).join(" · "), sn: "", li: "" });
  }
  finish(dm);

  const pr = sheet(wb, "Preuves", [
    { header: "Entreprise", key: "company", width: 26 }, { header: "Concurrent", key: "competitor", width: 18 }, { header: "Relation", key: "relation", width: 14 },
    { header: "Force", key: "strength", width: 11 }, { header: "Vérifiée", key: "verified", width: 10 }, { header: "Extrait cité", key: "quote", width: 70 },
    { header: "Source", key: "source", width: 12 }, { header: "Date", key: "date", width: 11 }, { header: "Lien", key: "url", width: 40 },
  ]);
  const byNorm = new Map<string, string>();
  for (const t of d.targets) for (const n of t.norms ?? []) byNorm.set(n, t.company);
  for (const e of d.evidence) {
    const company = byNorm.get(e.company_norm);
    if (!company) continue;
    const row = pr.addRow({ company, competitor: e.competitor, relation: e.relation === "client" ? "Client" : "Signal prospect", strength: e.strength, verified: e.verified ? "Oui" : "Non", quote: e.quote, source: e.source, date: e.date ?? "", url: link(e.url) });
    row.getCell("verified").font = { name: "Calibri", size: 10, bold: true, color: { argb: e.verified ? "FF4F5B33" : "FF8A3A33" } };
  }
  finish(pr);

  const co = sheet(wb, "Concurrents", [
    { header: "Concurrent", key: "name", width: 22 }, { header: "Site", key: "site", width: 30 }, { header: "Entreprises identifiées", key: "n", width: 14 },
    { header: "Clients communs", key: "r", width: 12 }, { header: "Opportunités", key: "o", width: 12 }, { header: "Secteurs", key: "sectors", width: 30 },
    { header: "Synthèse", key: "summary", width: 60 }, { header: "Mouvements récents", key: "moves", width: 50 },
  ]);
  for (const c of d.competitors) {
    const ts = d.targets.filter((t) => t.competitors.includes(c.name));
    co.addRow({ name: c.name, site: c.website ? link(c.website) : "", n: ts.length, r: ts.filter((t) => t.kind === "risque").length, o: ts.filter((t) => t.kind === "opportunite").length, sectors: (c.sectors ?? []).join(", "), summary: c.insights?.summary ?? "", moves: (c.insights?.recent_moves ?? []).join("\n") });
  }
  finish(co);

  const si = sheet(wb, "Signaux", [
    { header: "Date", key: "date", width: 11 }, { header: "Concurrent", key: "c", width: 20 }, { header: "Type", key: "kind", width: 24 }, { header: "Titre", key: "title", width: 70 }, { header: "Source", key: "source", width: 20 }, { header: "Lien", key: "url", width: 40 },
  ]);
  for (const s of d.signals) si.addRow({ date: s.published_at?.slice(0, 10) ?? "", c: s.competitor_name, kind: SIGNAL_LABEL[s.kind as SignalKind] ?? s.kind, title: s.title, source: s.source ?? "", url: link(s.url) });
  finish(si);

  const ve = sheet(wb, "Veille secteur", [
    { header: "Date", key: "date", width: 11 }, { header: "Type", key: "kind", width: 24 }, { header: "Titre", key: "title", width: 80 }, { header: "Source", key: "source", width: 22 }, { header: "Presse sectorielle", key: "press", width: 12 }, { header: "Lien", key: "url", width: 40 },
  ]);
  if (!d.sector.length) ve.addRow({ title: "Ouvrez l'onglet Veille secteur de CATch pour charger les actualités, puis relancez l'export." });
  for (const s of d.sector) ve.addRow({ date: s.published_at?.slice(0, 10) ?? "", kind: SIGNAL_LABEL[s.kind] ?? s.kind, title: s.title, source: s.source, press: s.press ? "Oui" : "", url: link(s.url) });
  finish(ve);

  const me = wb.addWorksheet("Méthodologie", { properties: { tabColor: { argb: DUCK } } });
  me.getColumn(1).width = 120;
  const lines = [
    ["CATch — méthodologie", true],
    [`Export généré le ${d.generatedAt.toLocaleDateString("fr-FR")} — usage interne, confidentiel (Groupe CAT).`, false],
    ["", false],
    ["Les déductions sont des hypothèses étayées par des preuves, jamais des certitudes.", true],
    ["1. Collecte (sans IA) : sites et communiqués des concurrents, presse sectorielle, Google Actualités (France), BOAMP, TED, offres d'emploi, salons. LinkedIn : extraits de moteur de recherche uniquement, jamais d'aspiration.", false],
    ["2. Extraction : chaque citation est vérifiée mot pour mot dans le document source et doit nommer l'entreprise ; sinon la mention est « non vérifiée ».", false],
    ["3. Seules les relations « client » et « signal prospect » créent une entreprise cible ; partenaires, fournisseurs et simples citations sont exclus.", false],
    ["4. Niveau de preuve : « client confirmé » = mention explicite et vérifiée ; « client probable » = au moins une mention vérifiée ; sinon « signal faible ». Priorité « haute » impossible sans preuve vérifiée.", false],
    ["5. Rapprochement CRM par noms normalisés (sans formes juridiques, accents, casse) ; les rapprochements approximatifs sont signalés et réduisent la confiance.", false],
    ["6. Client commun (risque) = client CAT également client d'un concurrent, compte à défendre. Pas encore chez nous (opportunité) = client d'un concurrent absent du CRM ou simple prospect.", false],
    ["7. Périmètre : France, typologie Cargo France et MOTObyCAT (" + SEGMENTS.map((s) => s.labelEn).join(", ") + ", Warehousing).", false],
  ] as const;
  lines.forEach(([t, bold], i) => {
    const c = me.getCell(i + 1, 1);
    c.value = t;
    c.font = { name: "Calibri", size: i === 0 ? 16 : 11, bold, color: { argb: i === 0 ? DUCK : "FF2A2A2A" } };
    c.alignment = { wrapText: true, vertical: "top" };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
