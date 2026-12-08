"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./fetcher";
import { useT } from "./I18n";
import { IconSearch } from "./Icons";

type Item = { group: string; label: string; href: string };
const PAGES: [string, string][] = [["Tableau de bord", "/"], ["Fiche entreprise", "/recherche"], ["Clients", "/clients"], ["Concurrents", "/concurrents"], ["Signaux", "/signaux"], ["Veille secteur", "/secteur"], ["Export CRM", "/crm"], ["Paramètres", "/parametres"]];

/** Recherche rapide (Ctrl/Cmd + K) : pages, entreprises de la veille, « Fiche de « … » ». */
export function CommandPalette() {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [targets, setTargets] = useState<{ id: string; company: string }[]>([]);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (open) { setQ(""); setSel(0); setTimeout(() => input.current?.focus(), 10); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setTargets([]); return; }
    const id = setTimeout(() => api<{ targets: { id: string; company: string }[] }>(`/api/search?q=${encodeURIComponent(q)}`).then((r) => setTargets(r.targets)).catch(() => setTargets([])), 180);
    return () => clearTimeout(id);
  }, [q]);

  const items = useMemo<Item[]>(() => {
    const nq = q.trim().toLowerCase();
    const pages = PAGES.filter(([l]) => !nq || t(l).toLowerCase().includes(nq)).map(([l, h]) => ({ group: t("Pages"), label: t(l), href: h }));
    const ents = targets.map((x) => ({ group: t("Entreprises de la veille"), label: x.company, href: `/clients?id=${x.id}` }));
    const fiche = q.trim().length >= 2 ? [{ group: t("Recherche inverse"), label: t("Fiche de « {q} »", { q: q.trim() }), href: `/recherche?q=${encodeURIComponent(q.trim())}` }] : [];
    return [...fiche, ...ents, ...pages];
  }, [q, targets, t]);

  if (!open) return null;
  const go = (it: Item) => { setOpen(false); router.push(it.href); };
  let lastGroup = "";
  return (
    <div className="palette-backdrop" onMouseDown={() => setOpen(false)}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t("Recherche rapide")} onMouseDown={(e) => e.stopPropagation()}>
        <div className="row" style={{ paddingLeft: 14, gap: 0 }}>
          <IconSearch />
          <input
            ref={input}
            value={q}
            placeholder={t("Rechercher une page ou une entreprise…")}
            aria-label={t("Rechercher")}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              if (e.key === "Enter" && items[sel]) go(items[sel]);
            }}
          />
        </div>
        <ul role="listbox">
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <li key={it.group + it.href + i}>
                {head && <div className="grp">{head}</div>}
                <button role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => go(it)}>{it.label}</button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
