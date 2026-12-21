import { describe, expect, it } from "vitest";
import { findColumn, isForbiddenHeader, readSugarCsv, SugarCsvError } from "../lib/crm-csv";

// Données entièrement fictives.
const CONTACTS = [
  '"ID";"First Name";"Last Name";"Department";"Email Address";"Birthdate";"Password";"Portal Active";"Account ID";"Department"',
  '"c-1";"Alice";"Exemple";"Achats";"alice@example.test";"1980-01-01";"s3cret";"1";"a-1";"Logistique"',
  '"c-2";"Bob";"Fictif";"";"";"";"";"0";"a-1";""',
  '"c-3";"Camille";"Test";"Flotte";"camille@example.test";"1975-05-05";"x";"1";"a-2";"Direction"',
  '"";"Aide : saisir le nom";"";"";"";"";"";"";"";""',
  '"";"";"";"";"";"";"";"";"";""',
].join("\r\n");

describe("lecture des exports SugarCRM", () => {
  it("garde les en-têtes dans l'ordre, doublon « Department » compris", () => {
    const t = readSugarCsv(CONTACTS);
    expect(t.headers).toEqual(["ID", "First Name", "Last Name", "Department", "Email Address", "Account ID", "Department"]);
    expect(t.separator).toBe(";");
  });

  it("écarte mot de passe, date de naissance et accès portail, des en-têtes ET des valeurs", () => {
    const t = readSugarCsv(CONTACTS);
    expect(t.dropped).toEqual(["Birthdate", "Password", "Portal Active"]);
    const all = JSON.stringify(t);
    for (const secret of ["s3cret", "1980-01-01", "1975-05-05"]) expect(all).not.toContain(secret);
    expect(t.rows[0]).toEqual(["c-1", "Alice", "Exemple", "Achats", "alice@example.test", "a-1", "Logistique"]);
    expect(t.rows.every((r) => r.length === t.headers.length)).toBe(true);
  });

  it("ignore les lignes d'aide et vides en fin de fichier, et les compte", () => {
    const t = readSugarCsv(CONTACTS);
    expect(t.rows.map((r) => r[0])).toEqual(["c-1", "c-2", "c-3"]);
    expect(t.ignoredTrailing).toBe(2); // ligne d'aide + ligne vide entre guillemets, toutes deux sans identifiant
  });

  it("garde une ligne sans identifiant au milieu du fichier (elle sera rejetée avec motif, pas perdue)", () => {
    const t = readSugarCsv('"ID";"Name"\n"a";"Un"\n"";"Sans id"\n"b";"Deux"\n');
    expect(t.rows.map((r) => r[1])).toEqual(["Un", "Sans id", "Deux"]);
  });

  it("lit les champs sur plusieurs lignes, guillemets doublés et BOM", () => {
    const t = readSugarCsv('\uFEFF"ID";"Name";"Description"\n"a-1";"Société ""Alpha""";"ligne 1\nligne 2; avec point-virgule"\n');
    expect(t.rows).toEqual([["a-1", 'Société "Alpha"', "ligne 1\nligne 2; avec point-virgule"]]);
  });

  it("conserve zéros initiaux et identifiants en texte", () => {
    const t = readSugarCsv('"ID";"Zip";"Phone"\n"0007";"01000";"+33 1 23 45 67 89"\n');
    expect(t.rows[0]).toEqual(["0007", "01000", "+33 1 23 45 67 89"]);
  });

  it("accepte virgule et tabulation en secours", () => {
    expect(readSugarCsv("ID,Name\na,Un\n").separator).toBe(",");
    expect(readSugarCsv("ID\tName\na\tUn\n").separator).toBe("\t");
  });

  it("refuse un fichier vide, sans en-têtes ou avec un guillemet non refermé", () => {
    expect(() => readSugarCsv("  \n")).toThrow(SugarCsvError);
    expect(() => readSugarCsv("seulement\n")).toThrow(SugarCsvError);
    expect(() => readSugarCsv('"ID";"Name"\n"a;Un\n')).toThrow(/guillemet/);
  });

  it("repère les colonnes interdites quelle que soit la casse ou la langue", () => {
    for (const h of ["password", "Mot de passe", "user_hash", "Date de naissance", "Birthdate", "portal_name", "Portail actif"]) {
      expect(isForbiddenHeader(h), h).toBe(true);
    }
    for (const h of ["Department", "Name", "Email Address", "Account Type", "Industry"]) expect(isForbiddenHeader(h), h).toBe(false);
  });

  it("retrouve une colonne par alias sans tenir compte de la casse ni des accents", () => {
    const h = ["ID", "Nom du compte", "Type"];
    expect(findColumn(h, ["name", "nom du compte"])).toBe(1);
    expect(findColumn(h, ["siren"])).toBe(-1);
  });
});
