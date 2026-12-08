// Poste Claude de CATch.
// Interroge l'application (GET /api/jobs/next), exécute chaque tâche avec Claude Code en mode non interactif
// (claude -p … --output-format json) sur l'abonnement de l'utilisateur (claude login), vérifie que la réponse est
// du JSON, puis la renvoie (POST /api/jobs/:id/result). Aucun SDK Anthropic, aucune clé API, aucun appel à
// api.anthropic.com depuis ce script : seul le binaire officiel « claude » est utilisé.
import { spawn } from "node:child_process";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir, hostname } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "1.0.0";
const here = dirname(fileURLToPath(import.meta.url));

// --- Configuration (.env du dossier worker/, puis variables d'environnement) ---
function loadEnv(file: string): void {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv(join(here, ".env"));

const APP_URL = (process.env.APP_URL ?? "").replace(/\/$/, "");
const TOKEN = process.env.WORKER_TOKEN ?? "";
const CLAUDE_BIN = process.env.CLAUDE_BIN ?? "claude";
const MODELS: Record<string, string> = { light: process.env.MODEL_LIGHT ?? "haiku", capable: process.env.MODEL_CAPABLE ?? "sonnet" };
const POLL_MS = Math.max(2, Number(process.env.POLL_SECONDS ?? 5)) * 1000;
const ONCE = process.argv.includes("--once");
const CLAUDE_TIMEOUT_MS = 6 * 60_000;

if (!APP_URL || !TOKEN) {
  console.error("Configuration incomplète : définissez APP_URL et WORKER_TOKEN dans worker/.env (voir .env.example).");
  process.exit(1);
}

const workdir = mkdtempSync(join(tmpdir(), "catch-worker-")); // dossier vide : aucun contexte de projet

type Job = { id: string; kind: string; model: "light" | "capable"; allow_web: boolean; prompt: string; attempts: number };

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${APP_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(60_000),
  });
}

async function heartbeat(): Promise<void> {
  try {
    const r = await call("/api/jobs/heartbeat", { method: "POST", body: JSON.stringify({ version: VERSION, host: hostname().slice(0, 60) }) });
    if (r.status === 401) { console.error("Jeton refusé (401) : vérifiez WORKER_TOKEN."); process.exit(2); }
  } catch (e) {
    console.warn(`Signal de présence impossible : ${(e as Error).message}`);
  }
}

/** Exécute « claude -p » (prompt sur l'entrée standard) et renvoie le texte de la réponse. */
function runClaude(prompt: string, model: string, allowWeb: boolean): Promise<string> {
  const args = ["-p", "--output-format", "json", "--model", model];
  // Outils web uniquement pour la collecte ; sinon aucun outil (Claude ne fait que lire les données fournies).
  if (allowWeb) args.push("--allowedTools", "WebSearch,WebFetch");
  else args.push("--disallowedTools", "Bash,Edit,Write,Read,Glob,Grep,NotebookEdit,WebSearch,WebFetch,Task");
  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, args, { cwd: workdir, stdio: ["pipe", "pipe", "pipe"], shell: process.platform === "win32" });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill("SIGTERM"); reject(new Error("Claude n'a pas répondu dans le délai imparti (6 min).")); }, CLAUDE_TIMEOUT_MS);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => { clearTimeout(timer); reject(new Error(`Impossible de lancer « ${CLAUDE_BIN} » : ${e.message}. Claude Code est-il installé ?`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0 && !out) return reject(new Error(`claude a échoué (code ${code}) : ${err.slice(0, 500)}`));
      try {
        const env = JSON.parse(out) as { result?: string; is_error?: boolean; subtype?: string };
        if (env.is_error) return reject(new Error(`Claude a renvoyé une erreur : ${String(env.result ?? env.subtype).slice(0, 500)}`));
        resolve(String(env.result ?? ""));
      } catch {
        resolve(out); // format texte brut
      }
    });
    child.stdin.end(prompt);
  });
}

/** Extrait l'objet JSON d'une réponse (tolère des balises ```json). */
function extractJson(text: string): unknown {
  const t = text.trim();
  try { return JSON.parse(t); } catch { /* continue */ }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* continue */ } }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("La réponse ne contient pas d'objet JSON.");
}

async function postResult(id: string, body: Record<string, unknown>): Promise<{ status: number; error?: string }> {
  const r = await call(`/api/jobs/${id}/result`, { method: "POST", body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { error?: string };
  return { status: r.status, error: j.error };
}

async function processJob(job: Job): Promise<void> {
  const model = MODELS[job.model] ?? MODELS.light;
  const started = Date.now();
  console.log(`→ ${job.kind} (${job.id.slice(0, 8)}) avec ${model}…`);
  let prompt = job.prompt;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const final = attempt === 2;
    let parsed: unknown;
    try {
      parsed = extractJson(await runClaude(prompt, model, job.allow_web));
    } catch (e) {
      const msg = (e as Error).message;
      if (!final && /JSON/.test(msg)) {
        prompt = `${job.prompt}\n\nTa réponse précédente n'était pas un objet JSON valide. Renvoie UNIQUEMENT l'objet JSON demandé.`;
        continue;
      }
      await postResult(job.id, { error: msg });
      console.error(`✗ ${job.kind} : ${msg}`);
      return;
    }
    const r = await postResult(job.id, { result: parsed, final });
    if (r.status === 200) { console.log(`✓ ${job.kind} terminée en ${Math.round((Date.now() - started) / 1000)} s`); return; }
    if (r.status === 422 && !final) {
      // Format refusé par l'application : une seule nouvelle tentative, avec le motif.
      prompt = `${job.prompt}\n\nTa réponse précédente a été refusée par l'application : ${r.error}\nCorrige et renvoie UNIQUEMENT l'objet JSON conforme.`;
      console.warn(`… format refusé, nouvelle tentative : ${r.error}`);
      continue;
    }
    console.error(`✗ ${job.kind} : ${r.error ?? `HTTP ${r.status}`}`);
    return;
  }
}

async function main(): Promise<void> {
  console.log(`Poste Claude CATch ${VERSION} — ${APP_URL}${ONCE ? " (traitement de la file puis arrêt)" : ""}`);
  await heartbeat();
  const hb = setInterval(heartbeat, 30_000);
  let idleSince = Date.now();
  for (;;) {
    let job: Job | null = null;
    try {
      const r = await call("/api/jobs/next");
      if (r.status === 401) { console.error("Jeton refusé (401) : vérifiez WORKER_TOKEN."); process.exit(2); }
      if (r.ok) job = ((await r.json()) as { job: Job | null }).job;
      else console.warn(`File indisponible (HTTP ${r.status}).`);
    } catch (e) {
      console.warn(`Application injoignable : ${(e as Error).message}`);
    }
    if (job) {
      idleSince = Date.now();
      try { await processJob(job); } catch (e) { console.error(`Erreur inattendue : ${(e as Error).message}`); }
      continue;
    }
    if (ONCE) break;
    if (Date.now() - idleSince > 60_000) idleSince = Date.now();
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  clearInterval(hb);
  console.log("File vide : arrêt.");
}

main();
