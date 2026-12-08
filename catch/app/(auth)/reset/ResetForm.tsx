"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/components/fetcher";
import { useT } from "@/components/I18n";

export default function ResetForm() {
  const t = useT();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setErr(t("Les deux mots de passe ne correspondent pas."));
    try {
      await api("/api/auth/reset", { method: "POST", json: { token, password } });
      window.location.href = "/";
    } catch (e) {
      setErr(e instanceof Error ? t(e.message) : String(e));
    }
  };
  return (
    <div className="card">
      <h2>{t("Nouveau mot de passe")}</h2>
      {!token && <div className="alert error">{t("Lien incomplet : ouvrez le lien reçu par e-mail.")}</div>}
      {err && <div className="alert error" role="alert">{err}</div>}
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="pw">{t("Mot de passe")}</label>
          <input id="pw" className="input" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </div>
        <div className="field">
          <label htmlFor="pw2">{t("Confirmer le mot de passe")}</label>
          <input id="pw2" className="input" type="password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </div>
        <button className="btn primary" style={{ width: "100%" }} disabled={!token}>{t("Enregistrer")}</button>
      </form>
    </div>
  );
}
