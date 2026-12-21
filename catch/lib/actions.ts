// Actions commerciales (P4-3, F6) : titre, responsable et échéance obligatoires, statut suivi, suivi libre.
// Le commercial n'agit que pour lui-même (comme la RLS) ; l'administrateur peut désigner un autre responsable actif.
import { z } from "zod";

export const STATUSES = ["todo", "doing", "done", "cancelled"] as const;
export type ActionStatus = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<ActionStatus, string> = { todo: "À faire", doing: "En cours", done: "Terminée", cancelled: "Abandonnée" };

export class ActionError extends Error {
  constructor(public status: 403 | 404 | 422, message: string) { super(message); }
}

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Échéance invalide (format AAAA-MM-JJ).").refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d, "Échéance invalide.");

export const ActionInput = z.object({
  title: z.string().trim().min(3, "Le titre doit comporter au moins 3 caractères.").max(200, "Le titre est limité à 200 caractères."),
  dueDate: Day,
  ownerId: z.string().uuid().optional(),
  insightId: z.string().uuid().optional(),
  followUp: z.string().trim().max(1000).optional(),
});
export type ActionInput = z.infer<typeof ActionInput>;

export const ActionPatch = z.object({
  status: z.enum(STATUSES).optional(),
  followUp: z.string().trim().max(1000).optional(),
  dueDate: Day.optional(),
}).refine((p) => p.status !== undefined || p.followUp !== undefined || p.dueDate !== undefined, "Aucune modification demandée.");
export type ActionPatch = z.infer<typeof ActionPatch>;

export type ActionRow = { id: string; companyId: string; companyName: string; title: string; ownerId: string; ownerName: string | null; dueDate: string; status: ActionStatus; followUp: string | null; insightId: string | null };
export type ActionView = ActionRow & { overdue: boolean };

export interface ActionStore {
  company(id: string): Promise<{ id: string } | null>;
  /** Profil actif ou null. */
  profile(id: string): Promise<{ id: string } | null>;
  insight(id: string): Promise<{ companyId: string } | null>;
  insert(a: { companyId: string; title: string; ownerId: string; dueDate: string; insightId: string | null; followUp: string | null }): Promise<string>;
  get(id: string): Promise<{ id: string; ownerId: string; companyId: string; status: ActionStatus } | null>;
  update(id: string, patch: { status?: ActionStatus; follow_up?: string | null; due_date?: string }): Promise<void>;
  listByOwner(ownerId: string): Promise<ActionRow[]>;
  audit(e: { actorId: string; event: string; entityId: string; details: Record<string, unknown> }): Promise<void>;
}

type Actor = { id: string; role?: string };
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

export async function createAction(store: ActionStore, actor: Actor, companyId: string, input: ActionInput, now: Date = new Date()): Promise<{ id: string }> {
  if (!(await store.company(companyId))) throw new ActionError(404, "Entreprise introuvable.");
  if (input.dueDate < dayOf(now)) throw new ActionError(422, "L'échéance ne peut pas être dans le passé.");
  const ownerId = input.ownerId ?? actor.id;
  if (ownerId !== actor.id && actor.role !== "admin") throw new ActionError(403, "Vous ne pouvez créer une action que pour vous-même.");
  if (!(await store.profile(ownerId))) throw new ActionError(422, "Le responsable doit être un utilisateur actif.");
  if (input.insightId) {
    const i = await store.insight(input.insightId);
    if (!i || i.companyId !== companyId) throw new ActionError(422, "Ce risque ou cette opportunité n'appartient pas à cette entreprise.");
  }
  const id = await store.insert({ companyId, title: input.title, ownerId, dueDate: input.dueDate, insightId: input.insightId ?? null, followUp: input.followUp || null });
  await store.audit({ actorId: actor.id, event: "action.created", entityId: id, details: { companyId, ownerId, dueDate: input.dueDate } });
  return { id };
}

export async function updateAction(store: ActionStore, actor: Actor, id: string, patch: ActionPatch, now: Date = new Date()): Promise<{ id: string }> {
  const a = await store.get(id);
  if (!a) throw new ActionError(404, "Action introuvable.");
  if (a.ownerId !== actor.id && actor.role !== "admin") throw new ActionError(403, "Seul le responsable de l'action ou un administrateur peut la modifier.");
  if (patch.dueDate !== undefined && patch.dueDate < dayOf(now)) throw new ActionError(422, "L'échéance ne peut pas être dans le passé.");
  await store.update(id, {
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.followUp !== undefined ? { follow_up: patch.followUp || null } : {}),
    ...(patch.dueDate !== undefined ? { due_date: patch.dueDate } : {}),
  });
  await store.audit({ actorId: actor.id, event: "action.updated", entityId: id, details: { from: a.status, ...patch } });
  return { id };
}

/** « Mes actions » : ouvertes d'abord, par échéance ; une action ouverte dont l'échéance est passée est signalée en retard. */
export async function myActions(store: ActionStore, userId: string, now: Date = new Date()): Promise<ActionView[]> {
  const open = (s: ActionStatus) => s === "todo" || s === "doing";
  return (await store.listByOwner(userId))
    .map((a): ActionView => ({ ...a, overdue: open(a.status) && a.dueDate < dayOf(now) }))
    .sort((a, b) => Number(!open(a.status)) - Number(!open(b.status)) || a.dueDate.localeCompare(b.dueDate));
}
