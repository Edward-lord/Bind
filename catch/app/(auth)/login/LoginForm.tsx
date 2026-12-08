"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/components/fetcher";
import { useT } from "@/components/I18n";

export default function LoginForm() {
  const t = useT();
  const params = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api(mode === "login" ? "/api/auth/login" : "/api/auth/signup", { method: "POST", json: { email, password, name, code } });
      const next = params.get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="tabs" role="tablist">
        <button className="tab" role="tab" aria-selected={mode === "login"} onClick={() => setMode("login")}>{t("Connexion")}</button>
        <button className="tab" role="tab" aria-selected={mode === "signup"} onClick={() => setMode("signup")}>{t("Créer un compte")}</button>
      </div>
      <form onSubmit={submit} noValidate>
        {err && <div className="alert error" role="alert">{err}</div>}
        {mode === "signup" && (
          <div className="field">
            <label htmlFor="name">{t("Nom (facultatif)")}</label>
            <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </div>
        )}
        <div className="field">
          <label htmlFor="email">{t("E-mail professionnel")}</label>
          <input id="email" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">{t("Mot de passe")}</label>
          <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required />
          {mode === "signup" && <small className="muted">{t("8 caractères minimum.")}</small>}
        </div>
        {mode === "signup" && (
          <div className="field">
            <label htmlFor="code">{t("Code d'accès équipe")}</label>
            <input id="code" className="input" type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
            <small className="muted">{t("Fourni par votre responsable. Inutile si votre domaine d'e-mail est autorisé.")}</small>
          </div>
        )}
        <button className="btn primary" type="submit" disabled={busy} style={{ width: "100%" }}>
          {busy ? t("Patientez…") : mode === "login" ? t("Se connecter") : t("Créer mon compte")}
        </button>
        {mode === "login" && <p className="small" style={{ marginTop: 14, textAlign: "center" }}><a href="/forgot">{t("Mot de passe oublié ?")}</a></p>}
      </form>
    </div>
  );
}
