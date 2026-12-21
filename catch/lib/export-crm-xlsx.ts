// Écriture du classeur : toutes les cellules sont du texte (format « @ »), pour que Excel ne convertisse ni SIREN, ni téléphones, ni dates.
// Les en-têtes sont écrits tels quels (le double « Department » du CRM est conservé : aucune clé unique n'est exigée).
import ExcelJS from "exceljs";
import type { Table } from "./export-prospecting";

export async function tableToXlsx(sheetName: string, t: Table): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  const head = ws.addRow(t.headers.map(String));
  head.font = { bold: true };
  t.headers.forEach((h, i) => { ws.getColumn(i + 1).width = Math.min(40, Math.max(12, h.length + 2)); });
  for (const r of t.rows) ws.addRow(r.map(String));
  ws.eachRow({ includeEmpty: false }, (row) => row.eachCell({ includeEmpty: true }, (cell) => { cell.numFmt = "@"; }));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
