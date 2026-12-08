import { describe, it, expect } from "vitest";
import { classifySignal, titleCitesCompetitor } from "@/lib/signals";
import { parseFeedDate, parseRss, selectNewsAbout } from "@/lib/rss";
import { isPrivateIp, parseRobots } from "@/lib/fetcher";

describe("signaux", () => {
  it("classe avec ou sans accents", () => {
    expect(classifySignal("Gefco rachète un transporteur lyonnais")).toBe("acquisition");
    expect(classifySignal("GEFCO RACHETE UN TRANSPORTEUR")).toBe("acquisition");
    expect(classifySignal("Marie Durand nommée directrice générale")).toBe("nomination");
    expect(classifySignal("Inauguration d'un nouvel entrepôt à Lyon")).toBe("site");
    expect(classifySignal("Le transporteur décroche un contrat avec Stellantis")).toBe("contrat");
    expect(classifySignal("Présent au salon Solutrans")).toBe("salon");
    expect(classifySignal("Résultats trimestriels")).toBe("actualite");
  });
  it("ne garde que les titres qui citent le concurrent", () => {
    expect(titleCitesCompetitor("Gefco ouvre un site", "", "GEFCO")).toBe(true);
    expect(titleCitesCompetitor("Un transporteur ouvre un site", "", "Gefco")).toBe(false);
  });
});

describe("actualités", () => {
  it("lit les dates RSS", () => {
    expect(parseFeedDate("Tue, 03 Jun 2025 08:15:00 GMT")).toBe("2025-06-03T08:15:00.000Z");
    expect(parseFeedDate("n'importe quoi")).toBeNull();
    expect(parseFeedDate(null)).toBeNull();
  });
  it("sélectionne les actualités qui nomment l'entreprise, sans doublon, triées", () => {
    const xml = `<rss><channel>
      <item><title>Iveco ouvre une usine - Le Monde</title><link>https://a/1</link><pubDate>Mon, 02 Jun 2025 10:00:00 GMT</pubDate><source>Le Monde</source></item>
      <item><title>Iveco et Gefco signent - L'Usine</title><link>https://a/2</link><pubDate>Tue, 03 Jun 2025 10:00:00 GMT</pubDate><source>L'Usine</source></item>
      <item><title>Iveco et Gefco signent - L'Usine</title><link>https://a/2</link><pubDate>Tue, 03 Jun 2025 10:00:00 GMT</pubDate></item>
      <item><title>Renault annonce</title><link>https://a/3</link><pubDate>Wed, 04 Jun 2025 10:00:00 GMT</pubDate></item>
    </channel></rss>`;
    const items = parseRss(xml);
    expect(items.length).toBeGreaterThanOrEqual(3);
    const sel = selectNewsAbout(items, "Iveco", ["Gefco"]);
    expect(sel).toHaveLength(2);
    expect(sel[0].url).toBe("https://a/2");
    expect(sel[0].competitors).toEqual(["Gefco"]);
  });
});

describe("collecte sûre", () => {
  it("bloque les adresses internes", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.16.5.4", "169.254.169.254", "::1", "fd00::1", "0.0.0.0"]) expect(isPrivateIp(ip)).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);
  });
  it("lit robots.txt pour tous les agents", () => {
    const d = parseRobots("User-agent: Googlebot\nDisallow: /g\n\nUser-agent: *\nDisallow: /prive\nDisallow:\n");
    expect(d).toContain("/prive");
    expect(d).not.toContain("/g");
  });
});

import { frError } from "@/lib/fetcher-text";
describe("erreurs lisibles", () => {
  it("remplace les erreurs réseau techniques par un message français", () => {
    expect(frError(new TypeError("fetch failed"), "BOAMP indisponible.")).toBe("BOAMP indisponible.");
    expect(frError(new Error("BOAMP a répondu HTTP 500."), "x")).toBe("BOAMP a répondu HTTP 500.");
  });
});
