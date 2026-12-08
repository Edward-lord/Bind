"use client";
import Link from "next/link";
import { useT } from "./I18n";
import { EvidenceBadge, PriorityBadge } from "./Badges";

type Item = { id: string; company: string; competitors: string[]; status: string; priority: string; score: number; cat_owner: string | null };

export function TopList({ title, items, empty, href }: { title: string; items: Item[]; empty: string; href: string }) {
  const t = useT();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <Link className="btn ghost small" href={href}>{t("Tout voir")}</Link>
      </div>
      {!items.length ? (
        <div className="empty">{empty}</div>
      ) : (
        <ul className="list">
          {items.map((x) => (
            <li key={x.id} className="list-item">
              <div>
                <Link className="company" href={`/clients?id=${x.id}`}>{x.company}</Link>
                <div className="small muted">{t("Chez")} {x.competitors.join(", ")}{x.cat_owner ? ` · ${x.cat_owner}` : ""}</div>
              </div>
              <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
                <EvidenceBadge status={x.status} />
                <PriorityBadge priority={x.priority} />
                <span className="mono small" title={t("Score d'intérêt")}>{x.score}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
