// Présentation de veille (modèle Business case CAT), fiche entreprise (Product sheet) et Business case.
import type PptxGenJS from "pptxgenjs";
import { C, FONT, W, newDeck, cover, divider, content, band, textBox, bullets, figure, bars, fit, toBuffer } from "./pptx-kit";
import type { ExportData, ExTarget } from "./export-data";
import { SEGMENTS, WAREHOUSING } from "./segments";
import { EVIDENCE_LABEL, PRIORITY_LABEL, type EvidenceStatus, type Priority } from "./evidence";
import { CAT_STATUS_LABEL, type CatStatus } from "./crm";
import { REGIONS, regionName } from "./regions";

const frDate = (d: Date) => d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const ev = (s: string) => EVIDENCE_LABEL[s as EvidenceStatus] ?? s;
const pr = (s: string) => PRIORITY_LABEL[s as Priority] ?? s;
const crm = (t: ExTarget) => (t.cat_status ? `${CAT_STATUS_LABEL[t.cat_status as CatStatus]}${t.overlap === "approx" ? " (approx.)" : ""}` : "Absent du CRM");

/** Diapositive « Cargo France – Strategic Overview » : six cartes segments + frise warehousing. */
export function typologySlide(p: PptxGenJS) {
  const s = content(p, "Cargo France – Strategic Overview", "Typologie de clients CAT : comptes actuels (turquoise) et comptes cibles (rouge) — part du portefeuille 2026");
  // Barre de répartition du portefeuille
  const barX = 0.6, barW = 9.75, barY = 1.32;
  let x = barX;
  const colors = [C.blue, "4A90C2", C.green, C.ocher, C.orange, C.greyBlue];
  SEGMENTS.forEach((seg, i) => {
    const w = (seg.share / 100) * barW;
    s.addShape("rect", { x, y: barY, w, h: 0.3, fill: { color: colors[i] }, line: { color: C.white, width: 0.5 } });
    if (seg.share >= 9) s.addText(`${seg.labelEn} ${seg.share} %`, { x, y: barY, w, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: C.white, margin: 3, valign: "middle" });
    x += w;
  });
  s.addText("Moto 3 % · Industrie 2 % · Marine 2 %", { x: barX + barW * 0.93 - 3.2, y: barY + 0.32, w: 3.2 + barW * 0.07, h: 0.25, fontFace: FONT, fontSize: 11, italic: true, color: C.dark, align: "right", margin: 0 });
  // Six cartes
  const cw = 3.17, ch = 2.62, gx = 0.12, top = 1.72;
  SEGMENTS.forEach((seg, i) => {
    const cx = 0.6 + (i % 3) * (cw + gx), cy = top + Math.floor(i / 3) * (ch + 0.1);
    s.addShape("rect", { x: cx, y: cy, w: cw, h: ch, fill: { color: C.white }, line: { color: C.light, width: 1 } });
    s.addText(seg.labelEn.toUpperCase(), { x: cx + 0.1, y: cy + 0.06, w: cw - 1.0, h: 0.32, fontFace: FONT, fontSize: 13, bold: true, color: C.ink, margin: 0, valign: "middle" });
    s.addText(`${seg.share} %`, { x: cx + cw - 0.95, y: cy + 0.06, w: 0.85, h: 0.32, fontFace: FONT, fontSize: 16, bold: true, color: C.duck, align: "right", margin: 0, valign: "middle" });
    s.addText("COMPTES ACTUELS", { x: cx + 0.1, y: cy + 0.42, w: cw - 0.2, h: 0.22, fontFace: FONT, fontSize: 11, bold: true, color: C.turquoise, margin: 0 });
    s.addText(fit(seg.current.join(" · "), 135), { x: cx + 0.1, y: cy + 0.64, w: cw - 0.2, h: 0.82, fontFace: FONT, fontSize: 11, color: "0B6F79", margin: 0, valign: "top" });
    s.addText("COMPTES CIBLES", { x: cx + 0.1, y: cy + 1.5, w: cw - 0.2, h: 0.22, fontFace: FONT, fontSize: 11, bold: true, color: C.red, margin: 0 });
    s.addText(fit(seg.targets.join(" · "), 135), { x: cx + 0.1, y: cy + 1.72, w: cw - 0.2, h: 0.85, fontFace: FONT, fontSize: 11, color: C.redText, margin: 0, valign: "top" });
  });
  // Colonne warehousing
  const wx = 10.55, wy = 1.32, ww = 2.35, wh = 5.55;
  s.addShape("rect", { x: wx, y: wy, w: ww, h: wh, fill: { color: C.duck }, line: { color: C.duck, width: 0 } });
  s.addText("WAREHOUSING", { x: wx + 0.15, y: wy + 0.2, w: ww - 0.3, h: 0.35, fontFace: FONT, fontSize: 16, bold: true, color: C.white, margin: 0 });
  s.addText("Contrats gagnés et cibles 2027 au service de RACE 2030", { x: wx + 0.15, y: wy + 0.58, w: ww - 0.3, h: 0.7, fontFace: FONT, fontSize: 12, color: C.light, margin: 0, valign: "top" });
  s.addShape("line", { x: wx + 0.35, y: wy + 1.6, w: 0, h: 3.3, line: { color: C.light, width: 1 } });
  WAREHOUSING.milestones.forEach((m, i) => {
    const my = wy + 1.45 + i * 1.3;
    s.addShape("ellipse", { x: wx + 0.22, y: my + 0.05, w: 0.26, h: 0.26, fill: { color: m.target ? C.duck : C.white }, line: { color: m.target ? C.ocher : C.white, width: 2 } });
    s.addText(String(m.year), { x: wx + 0.6, y: my - 0.02, w: 1.6, h: 0.36, fontFace: FONT, fontSize: 18, bold: true, color: m.target ? "E0B84A" : C.white, margin: 0 });
    s.addText(fit(m.names.join(" – ").toUpperCase(), 40), { x: wx + 0.6, y: my + 0.34, w: 1.65, h: 0.42, fontFace: FONT, fontSize: 11, bold: true, color: m.target ? "E0B84A" : C.white, margin: 0, valign: "top" });
    s.addText(m.status, { x: wx + 0.6, y: my + 0.76, w: 1.65, h: 0.25, fontFace: FONT, fontSize: 11, italic: m.target, color: C.light, margin: 0 });
  });
  return s;
}

function accountSlide(p: PptxGenJS, t: ExTarget, d: ExportData) {
  const kind = t.kind === "risque" ? "Client commun — compte à défendre" : "Pas encore chez nous — compte à conquérir";
  const s = content(p, t.company, kind);
  band(s, "Pourquoi ce compte", 0.6, 1.35, 7.9);
  textBox(s, t.summary || t.reasoning || "Évaluation IA non encore réalisée : preuves listées ci-dessous.", 0.6, 1.72, 7.9, 1.15, { size: 12 });
  band(s, "Signaux", 0.6, 2.95, 3.9);
  bullets(s, t.signals?.length ? t.signals : ["Aucun signal qualifié à ce stade."], 0.6, 3.32, 3.9, 1.5, { size: 11, max: 3 });
  band(s, "Actions", 4.6, 2.95, 3.9, C.orange);
  bullets(s, t.actions?.length ? t.actions : ["Qualifier le compte et identifier l'interlocuteur logistique."], 4.6, 3.32, 3.9, 1.5, { size: 11, max: 3 });
  // Chiffres clés (encadré gris)
  s.addShape("rect", { x: 8.75, y: 1.35, w: 4.15, h: 3.5, fill: { color: C.sand }, line: { color: C.sand, width: 0 } });
  s.addText("CHIFFRES CLÉS", { x: 8.9, y: 1.42, w: 3.9, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: C.dark, margin: 0 });
  const kv: [string, string][] = [
    ["Niveau de preuve", ev(t.status)],
    ["Priorité", pr(t.priority)],
    ["Score / confiance", `${t.score} / ${t.confidence}`],
    ["Concurrents", t.competitors.join(", ")],
    ["Statut CRM", crm(t)],
    ["Secteur", t.sector ?? "Non évalué"],
    ["Région", regionName(t.registry?.departement) ?? "Non localisée"],
  ];
  kv.forEach(([k, v], i) => {
    s.addText([{ text: `${k} : `, options: { bold: true, color: C.dark } }, { text: fit(v, 38), options: { color: C.ink } }], { x: 8.9, y: 1.78 + i * 0.42, w: 3.9, h: 0.4, fontFace: FONT, fontSize: 11, margin: 0, valign: "middle" });
  });
  // Preuve principale
  const e = d.evidence.filter((x) => (t.norms ?? []).includes(x.company_norm)).sort((a, b) => Number(b.verified) - Number(a.verified))[0];
  band(s, "Preuve principale", 0.6, 5.0, 12.3, C.greyBlue);
  if (e) {
    textBox(s, `« ${e.quote} »`, 0.6, 5.38, 12.3, 0.95, { size: 12, italic: true });
    textBox(s, `${e.verified ? "Extrait vérifié" : "Extrait non vérifié"} — ${e.competitor} — ${e.source}${e.date ? `, ${e.date}` : ""} — ${e.url}`, 0.6, 6.35, 12.3, 0.55, { size: 11, color: C.dark });
  } else textBox(s, "Aucune preuve enregistrée pour ce compte.", 0.6, 5.38, 12.3, 0.5, { size: 12 });
}

function overviewSlide(p: PptxGenJS, title: string, list: ExTarget[]) {
  const s = content(p, title, `${list.length} entreprise(s) — vue d'ensemble (11 premières par score)`);
  if (!list.length) {
    textBox(s, "Aucune entreprise dans cette catégorie à ce stade. Lancez la collecte puis l'analyse dans CATch.", 0.6, 1.5, 12.3, 0.6, { size: 14, color: C.dark });
    return;
  }
  const head = ["Entreprise", "Concurrents", "Niveau de preuve", "Priorité", "Score", "Secteur", "Statut CRM"].map((h) => ({ text: h, options: { bold: true, color: C.white, fill: { color: C.duck } } }));
  const rows = list.slice(0, 11).map((t) => [fit(t.company, 30), fit(t.competitors.join(", "), 28), ev(t.status), pr(t.priority), String(t.score), fit(t.sector ?? "—", 24), fit(crm(t), 24)].map((v) => ({ text: v })));
  s.addTable([head, ...rows], { x: 0.6, y: 1.4, w: 12.3, colW: [2.6, 2.4, 1.6, 1.0, 0.8, 2.0, 1.9], fontFace: FONT, fontSize: 11, color: C.ink, border: { type: "solid", color: C.line, pt: 0.75 }, rowH: 0.42, valign: "middle", autoPage: false });
}

export async function buildVeillePptx(d: ExportData): Promise<Buffer> {
  const p = newDeck("CATch — veille concurrentielle");
  const risks = d.targets.filter((t) => t.kind === "risque");
  const opps = d.targets.filter((t) => t.kind === "opportunite");
  const verified = d.evidence.filter((e) => e.verified).length;
  cover(p, "Veille concurrentielle — Cargo France", "Clients des concurrents : comptes à défendre et comptes à conquérir", frDate(d.generatedAt));

  // Synthèse
  const s1 = content(p, "Synthèse", "Hypothèses étayées par des preuves citées, jamais des certitudes");
  figure(s1, String(opps.length), "opportunités (pas encore chez nous)", 0.6, 1.45, 2.9, 1.05, C.greenText);
  figure(s1, String(risks.length), "clients communs à défendre", 3.7, 1.45, 2.9, 1.05, C.redText);
  figure(s1, String(d.competitors.length), "concurrents suivis", 6.8, 1.45, 2.9, 1.05);
  figure(s1, String(verified), "preuves vérifiées mot pour mot", 9.9, 1.45, 3.0, 1.05);
  const topComp = d.competitors.map((c) => ({ c: c.name, n: d.targets.filter((t) => t.competitors.includes(c.name)).length })).sort((a, b) => b.n - a.n)[0];
  const highOpp = opps.filter((t) => t.priority === "haute").length;
  const highRisk = risks.filter((t) => t.priority === "haute").length;
  const msgs = [
    `${risks.length} client(s) CAT travaillent aussi avec un concurrent, dont ${highRisk} en priorité haute : comptes à sécuriser en premier.`,
    `${opps.length} client(s) de concurrents sont absents du CRM ou simples prospects, dont ${highOpp} en priorité haute.`,
    topComp && topComp.n ? `${topComp.c} est le concurrent le plus présent chez les entreprises identifiées (${topComp.n}).` : "Aucun concurrent ne se détache encore : poursuivre la collecte.",
    `${d.signals.length} mouvement(s) de concurrents relevé(s) sur 90 jours (acquisitions, nominations, sites, contrats).`,
  ];
  msgs.forEach((m, i) => {
    const y = 2.85 + i * 1.0;
    s1.addShape("rect", { x: 0.6, y, w: 0.1, h: 0.75, fill: { color: [C.turquoise, C.orange, C.turquoise, C.orange][i] }, line: { width: 0, color: C.white } });
    textBox(s1, m, 0.85, y, 12.0, 0.75, { size: 15, valign: "middle" });
  });

  typologySlide(p);

  // Méthode
  const s2 = content(p, "Méthode", "Du CRM aux comptes à prospecter : cinq étapes, des règles de preuve strictes");
  const steps = [
    ["Importer le CRM", "Export SugarCRM : statut client, prospect, perdu, à qualifier."],
    ["Ajouter les concurrents", "Nom et site : DISTRIBIKE, CEVA, Geodis, XPO, Kuehne+Nagel…"],
    ["Collecter", "Sites, presse sectorielle, actualités, BOAMP, TED, emploi, salons."],
    ["Analyser", "Extraction des mentions, vérification mot pour mot, évaluation."],
    ["Exploiter", "Fiches, décideurs, plan de prospection, exports."],
  ];
  steps.forEach(([t, dsc], i) => {
    const x = 0.6 + i * 2.48;
    band(s2, `${i + 1}. ${t}`, x, 1.45, 2.36, i % 2 ? C.orange : C.turquoise, 0.42);
    textBox(s2, dsc, x, 1.95, 2.36, 1.2, { size: 12 });
  });
  band(s2, "Règles de précision", 0.6, 3.4, 12.3, C.greyBlue);
  bullets(s2, [
    "Une preuve n'est valide que si l'extrait est retrouvé mot pour mot dans la source ET nomme l'entreprise.",
    "Seules les relations client et signal prospect créent une cible ; partenaires et simples citations sont exclus.",
    "« Client probable » exige une preuve vérifiée ; sans preuve vérifiée : « signal faible ». Priorité haute impossible sans preuve vérifiée.",
    "Rapprochement CRM par noms normalisés ; les rapprochements approximatifs sont signalés et réduisent la confiance.",
    "Une citation commune dans un article n'est jamais une preuve de contrat.",
  ], 0.6, 3.8, 12.3, 2.9, { size: 13, max: 5 });

  // Poids des concurrents
  const weights = d.competitors.map((c) => ({ label: c.name, value: d.targets.filter((t) => t.competitors.includes(c.name)).length })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  if (weights.length) {
    const s3 = content(p, "Poids de chaque concurrent", "Nombre d'entreprises identifiées comme clientes ou prospects de chaque concurrent");
    bars(s3, weights, 0.6, 1.45, 12.3, 5.3, { labelW: 3.0, max: 12 });
  }
  const sectors = Object.entries(d.targets.reduce<Record<string, number>>((a, t) => { const k = t.sector ?? "Non évalué"; a[k] = (a[k] ?? 0) + 1; return a; }, {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  if (sectors.length) {
    const s4 = content(p, "Secteurs", "Répartition des entreprises identifiées par secteur (typologie CAT)");
    bars(s4, sectors, 0.6, 1.45, 12.3, 5.3, { labelW: 3.6, max: 12 });
  }
  const regions = REGIONS.map((r) => ({ label: r.name, value: d.targets.filter((t) => r.depts.includes(String(t.registry?.departement ?? "").padStart(2, "0"))).length, color: C.blue })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  if (regions.length) {
    const s5 = content(p, "Régions", "Localisation du siège (registre national) des entreprises identifiées");
    bars(s5, regions, 0.6, 1.45, 12.3, 5.3, { labelW: 3.6, max: 14 });
  }

  // Fiches des 5 principaux concurrents
  const top5 = d.competitors.map((c) => ({ c, ts: d.targets.filter((t) => t.competitors.includes(c.name)) })).sort((a, b) => b.ts.length - a.ts.length).slice(0, 5).filter((x) => x.ts.length || x.c.insights?.summary);
  for (const { c, ts } of top5) {
    const s = content(p, `Concurrent — ${c.name}`, c.website ?? undefined);
    band(s, "Synthèse", 0.6, 1.4, 7.9);
    textBox(s, c.insights?.summary || `Synthèse IA non encore réalisée. ${ts.length} entreprise(s) identifiée(s) comme clientes ou prospects de ${c.name}.`, 0.6, 1.78, 7.9, 1.9, { size: 12 });
    band(s, "Mouvements récents", 0.6, 3.8, 7.9, C.orange);
    const moves = c.insights?.recent_moves?.length ? c.insights.recent_moves : d.signals.filter((x) => x.competitor_name === c.name).slice(0, 3).map((x) => `${x.published_at?.slice(0, 10) ?? ""} — ${x.title}`);
    bullets(s, moves.length ? moves : ["Aucun mouvement relevé sur 90 jours."], 0.6, 4.18, 7.9, 1.4, { size: 11, max: 3 });
    figure(s, String(ts.length), "entreprises identifiées", 8.75, 1.4, 2.0, 1.0);
    figure(s, String(ts.filter((t) => t.kind === "risque").length), "clients communs", 10.9, 1.4, 2.0, 1.0, C.redText);
    figure(s, String(ts.filter((t) => t.kind === "opportunite").length), "opportunités", 8.75, 2.55, 2.0, 1.0, C.greenText);
    figure(s, String(ts.filter((t) => t.verified_count > 0).length), "avec preuve vérifiée", 10.9, 2.55, 2.0, 1.0);
    band(s, "Clients identifiés", 8.75, 3.8, 4.15, C.greyBlue);
    textBox(s, ts.slice(0, 14).map((t) => t.company).join(" · ") || "—", 8.75, 4.18, 4.15, 1.4, { size: 11 });
    band(s, "Secteurs et activités", 0.6, 5.75, 12.3, C.turquoise);
    textBox(s, [...(c.sectors ?? []), ...(c.activities ?? [])].join(" · ") || "À compléter par la synthèse IA du concurrent.", 0.6, 6.12, 12.3, 0.8, { size: 11 });
  }

  divider(p, "Clients communs", "Clients CAT qui travaillent aussi avec un concurrent : comptes à défendre");
  overviewSlide(p, "Clients communs — vue d'ensemble", risks);
  for (const t of risks.slice(0, 6)) accountSlide(p, t, d);

  divider(p, "Pas encore chez nous", "Clients de concurrents absents du CRM ou simples prospects : comptes à conquérir");
  overviewSlide(p, "Pas encore chez nous — vue d'ensemble", opps);
  for (const t of opps.slice(0, 8)) accountSlide(p, t, d);

  // Plan d'actions en cartes
  const plan = content(p, "Plan d'actions", "Prochaines actions sur les comptes prioritaires");
  const cards = [...risks.filter((t) => t.priority === "haute"), ...opps.filter((t) => t.priority === "haute"), ...risks, ...opps].filter((t, i, a) => a.indexOf(t) === i).slice(0, 6);
  if (!cards.length) textBox(plan, "Aucun compte prioritaire à ce stade : importer le CRM, ajouter les concurrents, collecter puis analyser.", 0.6, 1.5, 12.3, 0.7, { size: 14 });
  cards.forEach((t, i) => {
    const x = 0.6 + (i % 3) * 4.15, y = 1.45 + Math.floor(i / 3) * 2.75;
    s_card(plan, t, x, y);
  });
  return toBuffer(p);
}

function s_card(s: PptxGenJS.Slide, t: ExTarget, x: number, y: number) {
  const color = t.kind === "risque" ? C.red : C.green;
  s.addShape("rect", { x, y, w: 4.0, h: 2.55, fill: { color: C.white }, line: { color: C.light, width: 1 } });
  s.addShape("rect", { x, y, w: 4.0, h: 0.08, fill: { color }, line: { color, width: 0 } });
  s.addText(fit(t.company, 34), { x: x + 0.12, y: y + 0.15, w: 3.76, h: 0.36, fontFace: FONT, fontSize: 14, bold: true, color: C.ink, margin: 0 });
  s.addText(`${t.kind === "risque" ? "À défendre" : "À conquérir"} · priorité ${pr(t.priority).toLowerCase()} · ${t.cat_owner ?? "commercial à désigner"}`, { x: x + 0.12, y: y + 0.52, w: 3.76, h: 0.28, fontFace: FONT, fontSize: 11, color: t.kind === "risque" ? C.redText : C.greenText, margin: 0 });
  bullets(s, (t.actions?.length ? t.actions : [t.angle ?? "Qualifier le besoin logistique et identifier le décideur supply chain."]).slice(0, 2), x + 0.05, y + 0.85, 3.9, 1.6, { size: 11, max: 2 });
}

// --- Fiche entreprise (modèle Product sheet) ---

export type FicheInput = {
  name: string;
  registry: { siren?: string; ville?: string | null; departement?: string | null; effectif?: string | null; categorie?: string | null; naf?: string | null; naf_label?: string | null; etablissements_ouverts?: number | null; dirigeants?: { nom: string; qualite: string | null }[] } | null;
  crm: { status: string; owner: string | null; account: string; kind: string } | null;
  segments: { segmentEn: string; type: string; name: string }[];
  competitors: { name: string; level: string; source: string }[];
  roles: { label: string }[];
  news: { title: string; published_at: string | null; source: string }[];
  target: { status?: string; priority?: string; score?: number; confidence?: number; summary?: string | null; angle?: string | null } | null;
  plan?: { angle: string; services: string[]; hooks: { text: string; fact: number }[]; messages: { role: string; linkedin: string }[] } | null;
};

export async function buildFichePptx(f: FicheInput, date = new Date()): Promise<Buffer> {
  const p = newDeck(`Fiche entreprise — ${f.name}`);
  const s = content(p, f.name, `Fiche entreprise — ${frDate(date)}`);
  // Bloc identité (à la place de la photo du modèle)
  s.addShape("rect", { x: 0.6, y: 1.4, w: 8.3, h: 2.75, fill: { color: C.duck }, line: { color: C.duck, width: 0 } });
  const r = f.registry;
  const idLines = [
    r?.siren ? `SIREN ${r.siren}` : "SIREN non trouvé dans le registre",
    `Siège : ${r?.ville ?? "—"}${r?.departement ? ` (${r.departement})` : ""}`,
    `Effectif : ${r?.effectif ?? "—"} · Catégorie : ${r?.categorie ?? "—"}`,
    `Activité : ${fit(r?.naf_label ?? r?.naf ?? "—", 60)}`,
    `Établissements ouverts : ${r?.etablissements_ouverts ?? "—"}`,
    `Statut CAT : ${f.crm ? CAT_STATUS_LABEL[f.crm.status as CatStatus] ?? f.crm.status : "Absent du CRM"}${f.crm?.owner ? ` — ${f.crm.owner}` : ""}`,
  ];
  s.addText(idLines.map((l) => ({ text: l, options: { breakLine: true } })), { x: 0.85, y: 1.55, w: 7.9, h: 2.45, fontFace: FONT, fontSize: 14, color: C.white, valign: "top", margin: 2, paraSpaceAfter: 4 });
  // Encadré « Key facts and figures »
  s.addShape("rect", { x: 9.1, y: 1.4, w: 3.8, h: 2.75, fill: { color: C.sand }, line: { color: C.sand, width: 0 } });
  s.addText("CHIFFRES CLÉS", { x: 9.25, y: 1.5, w: 3.5, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: C.dark, margin: 0 });
  const facts = [
    f.target?.status ? `Niveau de preuve : ${ev(f.target.status)}` : "Pas encore dans la veille",
    f.target?.priority ? `Priorité : ${pr(f.target.priority)} · score ${f.target.score ?? "—"}` : "",
    `Concurrents liés : ${f.competitors.length}`,
    f.segments[0] ? `Segment : ${f.segments[0].segmentEn} (${f.segments[0].type === "actuel" ? "compte actuel" : "cible"})` : "Hors typologie déclarée",
  ].filter(Boolean);
  bullets(s, facts, 9.2, 1.85, 3.6, 2.2, { size: 12, max: 4 });
  // Trois colonnes (Product 1 / 2 / 3)
  const cols: [string, string[]][] = [
    ["Concurrents", f.competitors.length ? f.competitors.slice(0, 5).map((c) => `${c.name} — ${c.level === "verifiee" ? "preuve vérifiée" : c.level === "non_verifiee" ? "preuve non vérifiée" : "cité dans la presse"}`) : ["Aucun concurrent identifié."]],
    ["Décideurs à cibler", f.roles.slice(0, 5).map((x) => x.label)],
    ["Actualités récentes", f.news.length ? f.news.slice(0, 4).map((n) => `${n.published_at?.slice(0, 10) ?? ""} ${n.title}`) : ["Aucune actualité récente citant l'entreprise."]],
  ];
  cols.forEach(([h, items], i) => {
    const x = 0.6 + i * 4.15;
    s.addShape("rect", { x, y: 4.42, w: 0.12, h: 0.12, fill: { color: C.red }, line: { color: C.red, width: 0 } });
    s.addText(h, { x: x + 0.2, y: 4.33, w: 3.7, h: 0.3, fontFace: FONT, fontSize: 13, bold: true, color: C.ink, margin: 0 });
    bullets(s, items, x, 4.72, 3.95, 2.2, { size: 11, max: 5 });
  });
  if (f.plan && (f.plan.angle || f.plan.hooks.length)) {
    const s2 = content(p, `${f.name} — plan de prospection`, "Préparé à partir des faits numérotés de la fiche (hypothèses à valider)");
    band(s2, "Angle d'approche", 0.6, 1.4, 12.3);
    textBox(s2, f.plan.angle, 0.6, 1.78, 12.3, 0.85, { size: 13 });
    band(s2, "Accroches", 0.6, 2.75, 6.05, C.orange);
    bullets(s2, f.plan.hooks.map((h) => `${h.text} [fait ${h.fact}]`), 0.6, 3.12, 6.05, 2.0, { size: 11, max: 4 });
    band(s2, "Services CAT à proposer", 6.85, 2.75, 6.05);
    bullets(s2, f.plan.services, 6.85, 3.12, 6.05, 2.0, { size: 11, max: 5 });
    const m = f.plan.messages[0];
    if (m) {
      band(s2, `Message LinkedIn — ${m.role}`, 0.6, 5.25, 12.3, C.greyBlue);
      textBox(s2, m.linkedin, 0.6, 5.62, 12.3, 1.3, { size: 12, italic: true });
    }
  }
  return toBuffer(p);
}

// --- Business case (4 colonnes + 4 chiffres clés) ---

export async function buildBusinessCasePptx(t: ExTarget, evidenceCount: number, date = new Date()): Promise<Buffer> {
  const p = newDeck(`Business case — ${t.company}`);
  cover(p, `Business case — ${t.company}`, t.kind === "risque" ? "Défendre et développer un compte existant" : "Conquérir un client de la concurrence", frDate(date));
  const s = content(p, "Business case", t.company);
  const cols: [string, string, string[] | string][] = [
    ["Overview", C.turquoise, [`${t.company}`, `Secteur : ${t.sector ?? "non évalué"}`, `Statut CAT : ${crm(t)}`, `Concurrents : ${t.competitors.join(", ")}`, `Région : ${regionName(t.registry?.departement) ?? "—"}`]],
    ["Challenges", C.orange, t.signals?.length ? t.signals : ["Signaux à qualifier lors du premier échange."]],
    ["Approach", C.turquoise, [t.angle ?? "Angle à définir après évaluation.", ...(t.services ?? []).slice(0, 3)]],
    ["Results", C.orange, t.actions?.length ? t.actions.map((a) => `Objectif : ${a}`) : ["Premier rendez-vous de 15 minutes avec la direction supply chain."]],
  ];
  cols.forEach(([h, color, items], i) => {
    const x = 0.6 + i * 3.1;
    band(s, h, x, 1.4, 3.0, color, 0.36);
    if (i > 0) s.addShape("line", { x: x - 0.05, y: 1.8, w: 0, h: 3.65, line: { color: C.turquoise, width: 1 } });
    bullets(s, Array.isArray(items) ? items : [items], x, 1.85, 3.0, 3.55, { size: 12, max: 5 });
  });
  s.addShape("roundRect", { x: 5.4, y: 5.55, w: 2.5, h: 0.34, fill: { color: C.turquoise }, line: { color: C.turquoise, width: 0 }, rectRadius: 0.17 });
  s.addText("CHIFFRES CLÉS", { x: 5.4, y: 5.55, w: 2.5, h: 0.34, fontFace: FONT, fontSize: 12, bold: true, color: C.white, align: "center", valign: "middle", margin: 0 });
  figure(s, String(t.score), "score d'intérêt", 0.75, 5.98, 2.75, 0.95);
  figure(s, `${t.confidence} %`, "confiance", 3.85, 5.98, 2.75, 0.95);
  figure(s, String(t.verified_count), `preuve(s) vérifiée(s) sur ${evidenceCount}`, 6.95, 5.98, 2.75, 0.95);
  figure(s, String(t.competitors.length), "concurrent(s) présent(s)", 10.05, 5.98, 2.75, 0.95);
  void W;
  return toBuffer(p);
}
