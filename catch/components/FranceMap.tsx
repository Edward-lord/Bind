"use client";
import { useEffect } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import { FRANCE_VIEW, REGIONS } from "@/lib/regions";
import { useT } from "./I18n";
import type { TargetLite } from "./ClientsView";

function FlyTo({ region }: { region: string }) {
  const map = useMap();
  useEffect(() => {
    const r = REGIONS.find((x) => x.id === region);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [c, z] = r ? [r.center, r.zoom] : [FRANCE_VIEW.center, FRANCE_VIEW.zoom];
    if (reduce) map.setView(c, z); else map.flyTo(c, z, { duration: 0.8 });
  }, [region, map]);
  return null;
}

const RADIUS: Record<string, number> = { haute: 11, moyenne: 8, basse: 5.5 };

export default function FranceMap({ targets, region, onSelect }: { targets: TargetLite[]; region: string; onSelect: (id: string) => void; lang: string }) {
  const t = useT();
  const pts = targets.filter((x) => typeof x.registry?.lat === "number" && typeof x.registry?.lon === "number");
  return (
    <div className="map-wrap" aria-label={t("Carte de France des entreprises identifiées")}>
      <MapContainer center={FRANCE_VIEW.center} zoom={FRANCE_VIEW.zoom} scrollWheelZoom style={{ height: "100%" }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FlyTo region={region} />
        {pts.map((p) => {
          const color = p.kind === "risque" ? "var(--color-cat-ochre)" : "var(--color-cat-blue)";
          return (
            <CircleMarker key={p.id} center={[p.registry!.lat as number, p.registry!.lon as number]} radius={RADIUS[p.priority] ?? 6} pathOptions={{ color, fillColor: color, fillOpacity: 0.75, weight: 1.5 }}>
              <Popup>
                <strong>{p.company}</strong>
                <div>{p.kind === "risque" ? t("Client commun") : t("Opportunité")} · {t("priorité")} {t(p.priority)}</div>
                <div>{t("Chez")} {p.competitors.join(", ")}</div>
                <div style={{ color: "#6b6b6b" }}>{p.registry?.ville}</div>
                <button className="btn small primary" style={{ marginTop: 6 }} onClick={() => onSelect(p.id)}>{t("Voir la fiche")}</button>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}
