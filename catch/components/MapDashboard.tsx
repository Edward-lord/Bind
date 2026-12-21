"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Map as MlMap, GeoJSONSource } from "maplibre-gl";
import { api } from "./fetcher";
import { useT } from "./I18n";
import { CLASS_STYLE, MAP_CLASSES, SITE_LABEL, filterOptions, matches, summarize, type MapClass, type MapFilters, type MapPoint, type Shape } from "@/lib/map-data";

type Data = {
  points: MapPoint[];
  companies: { id: string; name: string; sector: string | null; cls: MapClass; competitors: { id: string; name: string }[]; divisions: string[]; located: boolean }[];
  pendingLinks: number;
};

// Fond de carte IGN (Géoplateforme, tuiles raster Plan IGN) : adresse à confirmer en conditions réelles.
const IGN_TILES = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

function glyph(shape: Shape, color: string, size = 28): ImageData {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const m = size / 2, r = size * 0.38;
  g.fillStyle = color; g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.lineJoin = "round";
  g.beginPath();
  if (shape === "circle") g.arc(m, m, r, 0, Math.PI * 2);
  else if (shape === "square") g.rect(m - r, m - r, r * 2, r * 2);
  else if (shape === "triangle") { g.moveTo(m, m - r * 1.1); g.lineTo(m + r * 1.1, m + r * 0.9); g.lineTo(m - r * 1.1, m + r * 0.9); g.closePath(); }
  else { const w = r * 0.45; g.moveTo(m - w, m - r); g.lineTo(m + w, m - r); g.lineTo(m + w, m - w); g.lineTo(m + r, m - w); g.lineTo(m + r, m + w); g.lineTo(m + w, m + w); g.lineTo(m + w, m + r); g.lineTo(m - w, m + r); g.lineTo(m - w, m + w); g.lineTo(m - r, m + w); g.lineTo(m - r, m - w); g.lineTo(m - w, m - w); g.closePath(); }
  g.stroke(); g.fill();
  return g.getImageData(0, 0, size, size);
}

function Legend() {
  const t = useT();
  return (
    <ul className="map-legend-list" style={{ listStyle: "none", padding: 0, display: "flex", gap: 16, flexWrap: "wrap" }} aria-label={t("Légende")}>
      {MAP_CLASSES.map((k) => {
        const s = CLASS_STYLE[k];
        return <li key={k}><span aria-hidden="true" style={{ color: `var(${s.cssVar})`, fontSize: 18 }}>{s.shape === "circle" ? "●" : s.shape === "square" ? "■" : s.shape === "triangle" ? "▲" : "✚"}</span> {t(s.colorName)} · {t(s.shapeName)} — {t(s.label)}</li>;
      })}
    </ul>
  );
}

export function MapDashboard() {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState<MapFilters>({});
  const [mapErr, setMapErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);

  useEffect(() => { api<Data>("/api/map").then(setData).catch((e) => setErr(e.message)); }, []);

  const opts = useMemo(() => (data ? filterOptions(data.companies) : null), [data]);
  const points = useMemo(() => (data ? data.points.filter((p) => matches(p, f)) : []), [data, f]);
  const shown = useMemo(() => (data ? data.companies.filter((c) => matches(c, f)) : []), [data, f]);
  const sum = useMemo(() => (data ? summarize(data.companies, f) : null), [data, f]);

  const geojson = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: points.map((p) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] }, properties: { id: p.id, companyId: p.companyId, name: p.name, cls: p.cls, site: SITE_LABEL[p.siteType] ?? p.siteType, city: p.city ?? "", rivals: p.competitors.map((c) => c.name).join(", ") } })),
  }), [points]);

  useEffect(() => {
    if (!data || !box.current || map.current) return;
    let dead = false;
    (async () => {
      try {
        const ml = await import("maplibre-gl");
        if (dead || !box.current) return;
        const css = getComputedStyle(document.documentElement);
        const m = new ml.Map({
          container: box.current,
          style: { version: 8, sources: { ign: { type: "raster", tiles: [IGN_TILES], tileSize: 256, attribution: "© IGN", maxzoom: 18 } }, layers: [{ id: "ign", type: "raster", source: "ign" }] },
          center: [2.4, 46.6], zoom: 4.8, attributionControl: { compact: true },
        });
        map.current = m;
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.on("load", () => {
          for (const k of MAP_CLASSES) m.addImage(k, glyph(CLASS_STYLE[k].shape, css.getPropertyValue(CLASS_STYLE[k].cssVar).trim() || "gray"), { pixelRatio: 1 });
          m.addSource("pts", { type: "geojson", data: geojson, cluster: true, clusterRadius: 40, clusterMaxZoom: 11 });
          m.addLayer({ id: "clusters", type: "circle", source: "pts", filter: ["has", "point_count"], paint: { "circle-color": css.getPropertyValue("--color-cat-duck").trim() || "gray", "circle-opacity": 0.85, "circle-stroke-color": "#fff", "circle-stroke-width": 2, "circle-radius": ["step", ["get", "point_count"], 12, 10, 16, 50, 22] } });
          m.addLayer({ id: "points", type: "symbol", source: "pts", filter: ["!", ["has", "point_count"]], layout: { "icon-image": ["get", "cls"], "icon-allow-overlap": true } });
          m.on("click", "clusters", async (e) => {
            const feat = e.features?.[0]; if (!feat) return;
            const z = await (m.getSource("pts") as GeoJSONSource).getClusterExpansionZoom(Number(feat.properties.cluster_id));
            m.easeTo({ center: (feat.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom: z });
          });
          m.on("click", "points", (e) => {
            const feat = e.features?.[0]; if (!feat) return;
            const p = feat.properties as { companyId: string; name: string; cls: MapClass; site: string; city: string; rivals: string };
            const el = document.createElement("div");
            const h = document.createElement("strong"); h.textContent = p.name; el.appendChild(h);
            const l1 = document.createElement("div"); l1.textContent = `${CLASS_STYLE[p.cls].label} · ${p.site}${p.city ? ` · ${p.city}` : ""}`; el.appendChild(l1);
            if (p.rivals) { const l2 = document.createElement("div"); l2.textContent = p.rivals; el.appendChild(l2); }
            const a = document.createElement("a"); a.href = `/entreprises/${p.companyId}`; a.textContent = "Voir la fiche"; el.appendChild(a);
            new ml.Popup({ offset: 12 }).setLngLat((feat.geometry as unknown as { coordinates: [number, number] }).coordinates).setDOMContent(el).addTo(m);
          });
          for (const l of ["clusters", "points"]) { m.on("mouseenter", l, () => { m.getCanvas().style.cursor = "pointer"; }); m.on("mouseleave", l, () => { m.getCanvas().style.cursor = ""; }); }
          ready.current = true;
        });
      } catch (e) { setMapErr(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => { if (ready.current) (map.current?.getSource("pts") as GeoJSONSource | undefined)?.setData(geojson); }, [geojson]);
  useEffect(() => () => { map.current?.remove(); map.current = null; ready.current = false; }, []);

  if (err) return <div className="alert error" role="alert">{err}</div>;
  if (!data || !opts || !sum) return <div aria-busy="true"><div className="skeleton" /><div className="skeleton" /></div>;
  const set = (k: keyof MapFilters, v: string) => setF((o) => ({ ...o, [k]: v || undefined }));

  return (
    <div>
      <section className="card" aria-label={t("Synthèse")}>
        <h2>{t("Synthèse")} <span className="badge grey">{sum.total} {t("entreprises")}</span></h2>
        <ul style={{ listStyle: "none", padding: 0, display: "flex", gap: 24, flexWrap: "wrap" }}>
          {MAP_CLASSES.map((k) => <li key={k}><strong>{sum.byClass[k]}</strong> {t(CLASS_STYLE[k].label)}</li>)}
          <li><strong>{data.pendingLinks}</strong> <Link href="/liens">{t("liens à valider")}</Link></li>
        </ul>
        {sum.withoutLocation > 0 && <p className="muted">{t("{n} entreprise(s) sans site localisé : absentes de la carte, présentes dans la liste.", { n: sum.withoutLocation })}</p>}
      </section>

      <form className="card" aria-label={t("Filtres")} onSubmit={(e) => e.preventDefault()} style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {([["division", "Division", opts.divisions.map((d) => [d, d])], ["sector", "Secteur", opts.sectors.map((d) => [d, d])], ["competitorId", "Concurrent", opts.competitors.map((c) => [c.id, c.name])], ["cls", "Statut", MAP_CLASSES.map((k) => [k, CLASS_STYLE[k].label])]] as [keyof MapFilters, string, string[][]][]).map(([key, label, list]) => (
          <div className="field" key={key}>
            <label htmlFor={`f-${key}`}>{t(label)}</label>
            <select id={`f-${key}`} className="input" value={f[key] ?? ""} onChange={(e) => set(key, e.target.value)}>
              <option value="">{t("Tous")}</option>
              {list.map(([v, l]) => <option key={v} value={v}>{key === "cls" ? t(l) : l}</option>)}
            </select>
          </div>
        ))}
        <button type="button" className="btn" onClick={() => setF({})}>{t("Réinitialiser")}</button>
      </form>

      {mapErr && <div className="alert error" role="alert">{t("La carte n'a pas pu se charger")} : {mapErr}</div>}
      <div className="map-wrap" role="region" aria-label={t("Carte de France des entreprises")}><div ref={box} style={{ height: "100%", width: "100%" }} /></div>
      <Legend />

      <section className="card" aria-labelledby="list-title">
        <h2 id="list-title">{t("Liste")}</h2>
        {shown.length === 0 && <p className="muted">{t("Aucune entreprise ne correspond aux filtres.")}</p>}
        <ul>{shown.map((c) => <li key={c.id}><Link href={`/entreprises/${c.id}`}>{c.name}</Link> — {t(CLASS_STYLE[c.cls].colorName)} · {t(CLASS_STYLE[c.cls].shapeName)}{c.competitors.length ? ` — ${c.competitors.map((k) => k.name).join(", ")}` : ""}{c.sector ? ` · ${c.sector}` : ""}{!c.located ? ` · ${t("non localisée")}` : ""}</li>)}</ul>
      </section>
    </div>
  );
}
