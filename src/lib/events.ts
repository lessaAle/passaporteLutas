import type { FightLevel } from "@/lib/domain";

export type RegistrationStatus = "pendente" | "aprovada" | "recusada" | "cancelada";

export const STATUS_LABEL: Record<RegistrationStatus, string> = {
  pendente: "Pendente",
  aprovada: "Aprovada",
  recusada: "Recusada",
  cancelada: "Cancelada",
};

/** Exigências do evento (coluna events.requirements). */
export interface EventRequirements {
  idade_minima?: number;
  idade_maxima?: number;
  niveis?: FightLevel[];
  vagas?: number;
  observacoes?: string;
}

export interface EventRow {
  id: string;
  organizer_id: string;
  name: string;
  slug: string;
  modality_id: string;
  weight_ruleset: string;
  event_date: string;
  city: string | null;
  state: string | null;
  venue: string | null;
  registration_opens: string | null;
  registration_closes: string | null;
  requirements: EventRequirements;
}

export interface WeightClass {
  id: string;
  name: string;
  min_kg: number | null;
  max_kg: number | null;
  sex: "M" | "F" | null;
}

/** Categoria em que o peso declarado se encaixa (limite superior inclusivo). */
export function suggestWeightClass(weightKg: number, classes: WeightClass[], sex?: "M" | "F"): WeightClass | null {
  return (
    classes.find(
      (c) =>
        (!c.sex || !sex || c.sex === sex) &&
        (c.min_kg == null || weightKg > Number(c.min_kg)) &&
        (c.max_kg == null || weightKg <= Number(c.max_kg)),
    ) ?? null
  );
}

export type RegistrationWindow = "aberta" | "nao_abriu" | "encerrada" | "evento_passou";

export function registrationWindow(ev: Pick<EventRow, "event_date" | "registration_opens" | "registration_closes">, now = new Date()): RegistrationWindow {
  const today = new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 10); // data em Brasília
  if (ev.event_date < today) return "evento_passou";
  if (ev.registration_opens && now < new Date(ev.registration_opens)) return "nao_abriu";
  if (ev.registration_closes && now > new Date(ev.registration_closes)) return "encerrada";
  return "aberta";
}

export function formatDate(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "long", year: "numeric" });
}

export function formatDateTime(d: string) {
  return new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
}

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

/**
 * Converte o valor de um <input type="datetime-local"> (horário de Brasília)
 * para ISO com fuso. O Brasil não tem horário de verão desde 2019.
 */
export function brtLocalToIso(v: string | undefined | null): string | null {
  if (!v) return null;
  return new Date(`${v.length === 16 ? v + ":00" : v}-03:00`).toISOString();
}

/** Mensagens de regra do banco (raise exception ... errcode P0001) podem ir direto para o usuário. */
export function dbErrorMessage(error: { code?: string; message?: string } | null, fallback: string) {
  if (error?.code === "P0001" && error.message) return error.message;
  return fallback;
}
