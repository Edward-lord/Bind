"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./fetcher";

export type JobView = { id: string; kind: string; subject: string | null; status: "en_attente" | "en_cours" | "terminee" | "erreur"; result: unknown; error: string | null; attempts: number };
export type WorkerView = { connected: boolean; last_seen: string | null };

/** Interroge une tâche IA toutes les 3 s ; arrêt après 3 min avec un message clair. */
export function useJob(jobId: string | null, onDone?: (job: JobView) => void) {
  const [job, setJob] = useState<JobView | null>(null);
  const [worker, setWorker] = useState<WorkerView | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!jobId) return;
    let stop = false;
    const started = Date.now();
    setTimedOut(false);
    setError(null);
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const r = await api<{ job: JobView; worker: WorkerView }>(`/api/ai/jobs/${jobId}`);
        if (stop) return;
        setJob(r.job);
        setWorker(r.worker);
        if (r.job.status === "terminee") { done.current?.(r.job); return; }
        if (r.job.status === "erreur") return;
      } catch (e) {
        if (!stop) setError(e instanceof Error ? e.message : String(e));
      }
      if (Date.now() - started > 180_000) { setTimedOut(true); return; }
      timer = setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [jobId, tick]);

  return { job, worker, timedOut, error, restart: () => setTick((x) => x + 1) };
}
