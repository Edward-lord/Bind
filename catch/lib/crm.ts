// Import d'un export SugarCRM (.xlsx ou .csv) et règles de statut CAT.
import ExcelJS from "exceljs";
import { normName, normText } from "./normalize";

export type CatStatus = "client" | "prospect_en_cours" | "perdu" | "a_qualifier";

export type CrmAccount = {
  name: string;
  name_norm: string;
  account_type: string | null;
  prospect_status: string | null;
  cat_status: CatStatus;
  sector: string | null;
  sub_sector: string | null;
  city: string | null;
  owner: string | null;
  won_amount: number | null;
  won_date: string | null;
  closed: boolean;
};

export type CrmContact = {
  account_name: string;
  name: string;
  title: string | null;
  department: string | null;
  email: string | null;
  mobile: string | null;
};

export type CrmImport = { accounts: CrmAccount[]; contacts: CrmContact[]; sheets: string[]; warnings: string[] };

export class CrmFormatError extends Error {}

type Row = Record<string, string>;
type Sheet = { name: string; rows: Row[] };

const YES = new Set(["1", "oui", "yes", "true", "vrai", "x", "y", "o"]);

/** Règle de statut CAT (section 8.5). */
export function computeCatStatus(input: {
  type?: string | null;
  prospectStatus?: string | null;
  closed?: boolean;
  activeContract?: boolean;
  lastWonDate?: Date | null;
  now?: Date;
}): CatStatus {
  const now = input.now ?? new Date();
  const type = normText(input.type);
  const ps = normText(input.prospectStatus);
  const threeYears = new Date(now);
  threeYears.setFullYear(now.getFullYear() - 3);
  if (input.activeContract) return "client";
  if (input.lastWonDate && input.lastWonDate >= threeYears) return "client";
  if (/\b(customer|client)\b/.test(type)) return "client";
  if (/^7/.test(ps)) return "client";
  if (input.closed) return "perdu";
  if (/^[89]/.test(ps)) return "perdu";
  if (/^[1-6]/.test(ps)) return "prospect_en_cours";
  return "a_qualifier";
}

function headerKey(h: string): string {
  return normText(h);
}

/** Récupère la valeur de la première colonne présente parmi des alias. */
function pick(row: Row, aliases: string[]): string | null {
  for (const a of aliases) {
    const v = row[normText(a)];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return null;
}

function parseDate(v: string | null): Date | null {
  if (!v) return null;
  const s = v.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) {
    const y = Number(m[3].length === 2 ? "20" + m[3] : m[3]);
    const d = new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[1])));
    return isNaN(+d) ? null : d;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const d = new Date(s);
  return isNaN(+d) ? null : d;
}

function parseAmount(v: string | null): number | null {
  if (!v) return null;
  const n = Number(v.replace(/[^\d,.-]/g, "").replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, ""));
  return isFinite(n) ? n : null;
}

/** Lecture CSV tolérante (séparateur ; ou , ou tabulation, guillemets). */
export function parseCsv(text: string): Row[] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const sep = [";", ",", "\t"].map((s) => [s, firstLine.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const records: string[][] = [];
  let cur: string[] = [], field = "", inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inQ) {
      if (c === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQ = false;
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === sep) { cur.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      cur.push(field); field = "";
      if (cur.some((x) => x.trim() !== "")) records.push(cur);
      cur = [];
    } else field += c;
  }
  cur.push(field);
  if (cur.some((x) => x.trim() !== "")) records.push(cur);
  if (records.length < 1) return [];
  const headers = records[0].map(headerKey);
  return records.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    if ("result" in o) return cellText(o.result as ExcelJS.CellValue);
    if ("text" in o) return String(o.text);
    if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((r) => r.text).join("");
    if ("hyperlink" in o) return String(o.hyperlink);
    return "";
  }
  return String(v);
}

export async function readWorkbook(buf: ArrayBuffer | Buffer): Promise<Sheet[]> {
  const wb = new ExcelJS.Workbook();
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(buf as any);
  } catch {
    throw new CrmFormatError("Fichier Excel illisible. Exportez les comptes depuis SugarCRM au format .xlsx ou .csv.");
  }
  const sheets: Sheet[] = [];
  wb.eachSheet((ws) => {
    let headerRow = 0;
    let headers: string[] = [];
    // L'en-tête est la première ligne contenant une colonne « Name » (ou « Nom »), sinon la première ligne non vide.
    for (let r = 1; r <= Math.min(ws.rowCount, 10); r++) {
      const vals = (ws.getRow(r).values as ExcelJS.CellValue[]).slice(1).map((v) => headerKey(cellText(v)));
      if (vals.some((v) => ["name", "nom", "account name", "first name", "last name"].includes(v))) { headerRow = r; headers = vals; break; }
      if (!headerRow && vals.some(Boolean)) { headerRow = r; headers = vals; }
    }
    const rows: Row[] = [];
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const vals = (ws.getRow(r).values as ExcelJS.CellValue[]).slice(1).map(cellText);
      if (!vals.some((v) => v.trim())) continue;
      rows.push(Object.fromEntries(headers.map((h, i) => [h, (vals[i] ?? "").trim()])));
    }
    sheets.push({ name: ws.name, rows });
  });
  return sheets;
}

function findSheet(sheets: Sheet[], keys: string[]): Sheet | undefined {
  return sheets.find((s) => keys.some((k) => normText(s.name).includes(k)));
}

/** Construit comptes + contacts depuis les feuilles lues. */
export function buildImport(sheets: Sheet[], now = new Date()): CrmImport {
  const warnings: string[] = [];
  if (!sheets.length) throw new CrmFormatError("Le fichier ne contient aucune feuille.");
  let accountsSheet = sheets.length === 1 ? sheets[0] : findSheet(sheets, ["account", "compte"]);
  if (!accountsSheet) accountsSheet = sheets.find((s) => s.rows[0] && "name" in s.rows[0]);
  if (!accountsSheet) throw new CrmFormatError("Feuille « Accounts » introuvable. Le classeur doit contenir une feuille des comptes avec une colonne « Name ».");
  if (!accountsSheet.rows.length || !accountsSheet.rows.some((r) => pick(r, ["Name", "Nom", "Account Name", "Nom du compte"]))) {
    throw new CrmFormatError("Colonne « Name » introuvable dans la feuille des comptes. Vérifiez l'export SugarCRM (colonne Name obligatoire).");
  }

  const contracts = sheets.length > 1 ? findSheet(sheets, ["contract", "contrat"]) : undefined;
  const opps = sheets.length > 1 ? findSheet(sheets, ["opportunit", "affaire"]) : undefined;
  const revenue = sheets.length > 1 ? findSheet(sheets, ["revenue", "chiffre"]) : undefined;
  const contactsSheet = sheets.length > 1 ? findSheet(sheets, ["contact"]) : undefined;

  const activeContract = new Set<string>();
  for (const r of contracts?.rows ?? []) {
    const acc = normName(pick(r, ["Account Name", "Account", "Compte", "Name"]));
    const st = normText(pick(r, ["Status", "Statut", "Contract Status"]));
    if (acc && /(signed|signe|in progress|en cours|active|actif|inprogress)/.test(st)) activeContract.add(acc);
  }
  const lastWon = new Map<string, { date: Date | null; amount: number | null }>();
  for (const r of [...(opps?.rows ?? []), ...(revenue?.rows ?? [])]) {
    const acc = normName(pick(r, ["Account Name", "Account", "Compte"]));
    const stage = normText(pick(r, ["Sales Stage", "Stage", "Status", "Statut", "Etape"]));
    if (!acc || !/(closed won|won|gagne|signed)/.test(stage)) continue;
    const date = parseDate(pick(r, ["Date Closed", "Expected Close Date", "Close Date", "Date de cloture", "Date"]));
    const amount = parseAmount(pick(r, ["Amount", "Opportunity Amount", "Montant", "Likely", "Revenue"]));
    const prev = lastWon.get(acc);
    if (!prev || (date && (!prev.date || date > prev.date))) lastWon.set(acc, { date, amount: (prev?.amount ?? 0) + (amount ?? 0) || amount });
    else if (amount) prev.amount = (prev.amount ?? 0) + amount;
  }

  const seen = new Map<string, CrmAccount>();
  for (const r of accountsSheet.rows) {
    const name = pick(r, ["Name", "Nom", "Account Name", "Nom du compte"]);
    if (!name) continue;
    const name_norm = normName(name);
    if (!name_norm) continue;
    const closedRaw = normText(pick(r, ["Account closed", "Closed", "Compte ferme", "Ferme"]));
    const closed = YES.has(closedRaw);
    const won = lastWon.get(name_norm);
    const acc: CrmAccount = {
      name,
      name_norm,
      account_type: pick(r, ["Type", "Account Type", "Type de compte"]),
      prospect_status: pick(r, ["Prospect Status", "Statut prospect", "Prospect status"]),
      cat_status: "a_qualifier",
      sector: pick(r, ["Sector", "Secteur", "Industry"]),
      sub_sector: pick(r, ["Sub-Sector", "Sub Sector", "Sous-secteur", "Sous secteur"]),
      city: pick(r, ["Billing Town/City", "Billing City", "Billing Town", "City", "Ville"]),
      owner: pick(r, ["Assigned to", "Assigned User", "Assigned User Name", "Commercial", "Assigné à"]),
      won_amount: won?.amount ?? null,
      won_date: won?.date ? won.date.toISOString().slice(0, 10) : null,
      closed,
    };
    acc.cat_status = computeCatStatus({
      type: acc.account_type,
      prospectStatus: acc.prospect_status,
      closed,
      activeContract: activeContract.has(name_norm),
      lastWonDate: won?.date ?? null,
      now,
    });
    const prev = seen.get(name_norm);
    // En cas de doublon, on garde le statut le plus fort (client > prospect > à qualifier > perdu).
    const rank = { client: 3, prospect_en_cours: 2, a_qualifier: 1, perdu: 0 } as const;
    if (!prev || rank[acc.cat_status] > rank[prev.cat_status]) seen.set(name_norm, acc);
  }

  const contacts: CrmContact[] = [];
  for (const r of contactsSheet?.rows ?? []) {
    const account_name = pick(r, ["Account Name", "Account", "Compte"]);
    const full = pick(r, ["Name", "Full Name", "Nom complet"]) ?? [pick(r, ["First Name", "Prénom", "Prenom"]), pick(r, ["Last Name", "Nom"])].filter(Boolean).join(" ");
    if (!account_name || !full) continue;
    contacts.push({
      account_name,
      name: full,
      title: pick(r, ["Title", "Fonction", "Job Title"]),
      department: pick(r, ["Department", "Service"]),
      email: pick(r, ["Email Address", "Email", "E-mail", "Any Email", "Primary Email"]),
      mobile: pick(r, ["Mobile", "Mobile Phone", "Portable", "Phone Mobile"]),
    });
  }
  if (sheets.length > 1 && !contracts && !opps) warnings.push("Aucune feuille Contracts ou Opportunities : le statut repose sur Type et Prospect Status.");

  return { accounts: [...seen.values()], contacts, sheets: sheets.map((s) => s.name), warnings };
}

export async function parseCrmFile(fileName: string, buf: ArrayBuffer): Promise<CrmImport> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(buf);
    const rows = parseCsv(text);
    return buildImport([{ name: "accounts", rows }]);
  }
  if (lower.endsWith(".xlsx")) return buildImport(await readWorkbook(buf));
  throw new CrmFormatError("Format non reconnu : importez un fichier .xlsx ou .csv exporté de SugarCRM.");
}

export const CAT_STATUS_LABEL: Record<CatStatus, string> = {
  client: "Client CAT",
  prospect_en_cours: "Prospect en cours",
  perdu: "Perdu",
  a_qualifier: "À qualifier",
};
