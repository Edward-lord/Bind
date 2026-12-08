"use client";
import { useState } from "react";
import { api } from "@/components/fetcher";
import { useT } from "@/components/I18n";

export default function ForgotPage() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/auth/forgot", { method: "POST", json: { email } });
      setMsg({ ok: true, text: t(r.message) });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? t(err.message) : String(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card">
      <h2>{t("Mot de passe oublié")}</h2>
      <p className="muted small">{t("Indiquez votre e-mail : vous recevrez un lien valable 1 heure, utilisable une seule fois.")}</p>
      {msg && <div className={`alert ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</div>}
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">{t("E-mail professionnel")}</label>
          <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </div>
        <button className="btn primary" disabled={busy} style={{ width: "100%" }}>{t("Envoyer le lien")}</button>
      </form>
      <p className="small" style={{ marginTop: 14, textAlign: "center" }}><a href="/login">{t("Retour à la connexion")}</a></p>
    </div>
  );
}
