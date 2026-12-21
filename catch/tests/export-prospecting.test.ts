import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { ACCOUNT_ANALYSIS_HEADERS, CONTACT_ANALYSIS_HEADERS, FALLBACK_ACCOUNT_HEADERS, buildAccountsTable, buildContactsTable, gapsOf, guardCell, splitByScope, type ExportCompany, type ExportContact } from "../lib/export-prospecting";
import { tableToXlsx } from "../lib/export-crm-xlsx";

// En-têtes fictifs au style SugarCRM, avec le double « Department » (jamais d'en-têtes ni de données réels dans le dépôt).
const HEAD = ["ID", "Name", "Department", "SIREN", "Industry", "Department"];
const RAW = ["crm-1", "Société Fictive A", "Achats", "0123456", "Transport", "Logistique"];
const company = (o: Partial<ExportCompany> = {}): ExportCompany => ({
  id: "c1", name: "Société Fictive A", siren: null, website: null, sector: "Transport", classification: "client_commun",
  account: { crm_id: "crm-1", name: "Société Fictive A", siren: null, industry: "Transport", owner_id: "u1", import_id: "imp1", raw_values: RAW },
  links: [], insights: [], notes: [], ...o,
});
const link = (o = {}) => ({ competitor: "Concurrent X", proof: "confirmed" as const, review: "approved" as const, quote: "Citation vérifiée", sourceUrl: "https://exemple.test/p", sourceDate: "2026-06-01T00:00:00Z", reviewer: "Alex", reviewedAt: "2026-12-01T10:00:00Z", ...o });

describe("export Accounts", () => {
  it("reprend en-têtes et valeurs du CRM dans le même ordre, ajoute 12 colonnes à droite", () => {
    const t = buildAccountsTable(HEAD, "imp1", [company({ links: [link()] })]);
    expect(t.headers.slice(0, HEAD.length)).toEqual(HEAD);
    expect(t.headers.slice(HEAD.length)).toEqual([...ACCOUNT_ANALYSIS_HEADERS]);
    expect(ACCOUNT_ANALYSIS_HEADERS).toHaveLength(12);
    expect(t.rows[0].slice(0, HEAD.length)).toEqual(RAW);
    expect(t.rows[0]).toHaveLength(HEAD.length + 12);
    expect(t.rows[0].slice(HEAD.length, HEAD.length + 3)).toEqual(["Client commun", "Concurrent X", "Confirmé"]);
  });
  it("n'exporte que les liens validés par une personne", () => {
    const t = buildAccountsTable(HEAD, "imp1", [company({ links: [link({ competitor: "Validé" }), link({ competitor: "En attente", review: "pending" }), link({ competitor: "Écarté", review: "rejected" })] })]);
    expect(t.rows[0][HEAD.length + 1]).toBe("Validé");
  });
  it("laisse vides les colonnes sans information (champ introuvable)", () => {
    const t = buildAccountsTable(HEAD, "imp1", [company()]);
    expect(t.rows[0].slice(HEAD.length + 1, HEAD.length + 9).every((v) => v === "")).toBe(true);
  });
  it("propose l'écart avec le CRM sans modifier les valeurs CRM", () => {
    const c = company({ sector: "Industrie" });
    expect(gapsOf(c)).toEqual(["Secteur : CATch « Industrie », CRM « Transport »"]);
    const t = buildAccountsTable(HEAD, "imp1", [c]);
    expect(t.rows[0].slice(0, HEAD.length)).toEqual(RAW);
    expect(t.rows[0][HEAD.length + 11]).toContain("Industrie");
  });
  it("entreprise sans compte CRM : ligne minimale aux bonnes colonnes, ID vide", () => {
    const t = buildAccountsTable(HEAD, "imp1", [company({ account: null, name: "Nouvelle SA", siren: "123456782" })]);
    expect(t.rows[0].slice(0, HEAD.length)).toEqual(["", "Nouvelle SA", "", "123456782", "Transport", ""]);
  });
  it("sans import préalable : colonnes minimales", () => {
    const t = buildAccountsTable(null, null, [company({ account: null })]);
    expect(t.headers.slice(0, FALLBACK_ACCOUNT_HEADERS.length)).toEqual(FALLBACK_ACCOUNT_HEADERS);
  });
  it("neutralise les formules venues du web", () => {
    expect(guardCell("=CMD()")).toBe("'=CMD()");
    expect(guardCell("+33 1")).toBe("'+33 1");
    expect(guardCell("Texte")).toBe("Texte");
    const t = buildAccountsTable(HEAD, "imp1", [company({ links: [link({ quote: "=HYPERLINK(\"http://x\")" })] })]);
    expect(t.rows[0][HEAD.length + 3].startsWith("'=")).toBe(true);
  });
});

describe("export Contacts", () => {
  const CH = ["ID", "Account ID", "First Name", "Last Name", "Title", "Email Address", "Phone Work", "Department", "Department"];
  const k = (o: Partial<ExportContact> = {}): ExportContact => ({ companyId: "c1", crm_id: null, first_name: "Alex", last_name: "Martin", job_title: "Directeur Achats", email: "a@exemple.test", phone: null, source_kind: "fournisseur:demo", source_url: null, collected_at: "2026-12-01T00:00:00Z", retention_until: "2028-12-01", import_id: null, raw_values: [], ...o });
  it("ajoute 5 colonnes, rattache au compte CRM et place les valeurs sous les bons en-têtes", () => {
    const t = buildContactsTable(CH, "ic1", [company()], [k()], []);
    expect(CONTACT_ANALYSIS_HEADERS).toHaveLength(5);
    expect(t.rows[0].slice(0, CH.length)).toEqual(["", "crm-1", "Alex", "Martin", "Directeur Achats", "a@exemple.test", "", "", ""]);
    expect(t.rows[0].slice(CH.length)).toEqual(["achats", "fournisseur:demo", "", "2026-12-01", "2028-12-01"]);
  });
  it("reprend telle quelle la ligne d'un contact du CRM", () => {
    const raw = ["ct-1", "crm-1", "Zoé", "Roux", "Acheteuse", "z@exemple.test", "0102", "A", "B"];
    const t = buildContactsTable(CH, "ic1", [company()], [k({ crm_id: "ct-1", import_id: "ic1", raw_values: raw })], []);
    expect(t.rows[0].slice(0, CH.length)).toEqual(raw);
    expect(t.rows[0][CH.length + 1]).toBe("CRM");
  });
  it("exclut les personnes ayant refusé la prospection", () => {
    const t = buildContactsTable(CH, "ic1", [company()], [k(), k({ last_name: "Refus", email: "refus@exemple.test" }), k({ last_name: "Nom", email: null })],
      [{ email: "refus@exemple.test", full_name: null, company_name: null }, { email: "x@x.test", full_name: "Alex Nom", company_name: null }]);
    expect(t.rows.map((r) => r[3])).toEqual(["Martin"]);
  });
});

describe("droits d'export", () => {
  const items = [company(), company({ id: "c2", account: { crm_id: "crm-2", name: "B", siren: null, industry: null, owner_id: "u2", import_id: null, raw_values: [] } }), company({ id: "c3", account: null })];
  it("le commercial n'exporte que ses comptes et les entreprises sans compte CRM", () => {
    const r = splitByScope(items, { id: "u1", role: "commercial" });
    expect(r.allowed.map((c) => c.id)).toEqual(["c1", "c3"]);
    expect(r.refused).toBe(1);
  });
  it("administrateur et direction exportent tout", () => {
    expect(splitByScope(items, { id: "u9", role: "direction" }).allowed).toHaveLength(3);
    expect(splitByScope(items, { id: "u9", role: "admin" }).refused).toBe(0);
  });
});

describe("classeur Excel", () => {
  it("écrit toutes les cellules en texte, conserve les zéros, les doubles en-têtes et ne crée aucune formule", async () => {
    const t = buildAccountsTable(HEAD, "imp1", [company({ links: [link({ quote: "=1+1" })] })]);
    const buf = await tableToXlsx("Accounts", t);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Accounts")!;
    expect(ws.getRow(1).values).toEqual([undefined, ...t.headers]);
    const row = ws.getRow(2);
    expect(row.getCell(4).value).toBe("0123456");
    expect(row.getCell(4).numFmt).toBe("@");
    for (let i = 1; i <= t.headers.length; i++) expect(typeof row.getCell(i).value).toBe("string");
    expect(String(row.getCell(HEAD.length + 4).value)).toBe("'=1+1");
  });
});
