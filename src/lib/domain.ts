/**
 * Tipos e rótulos do domínio.
 * Tudo que é específico de modalidade vem do banco (modalities, victory_methods,
 * weight_classes, grades). Aqui ficam só os enums globais e helpers.
 */

export type FightLevel = "amador" | "semipro" | "pro";
export type FightResult = "vitoria" | "derrota" | "empate" | "sem_resultado";
export type Verification = "autodeclarado" | "com_prova" | "confirmado_evento";
export type Stance = "ortodoxo" | "canhoto" | "troca_base";

export const LEVEL_LABEL: Record<FightLevel, string> = {
  amador: "Amador",
  semipro: "Semiprofissional",
  pro: "Profissional",
};

export const STANCE_LABEL: Record<Stance, string> = {
  ortodoxo: "Ortodoxo",
  canhoto: "Canhoto",
  troca_base: "Troca de base",
};

export const VERIFICATION_LABEL: Record<Verification, string> = {
  autodeclarado: "Autodeclarada",
  com_prova: "Com prova",
  confirmado_evento: "Confirmada pelo evento",
};

export interface Athlete {
  id: string;
  full_name: string;
  nickname: string | null;
  birth_date: string;
  sex: "M" | "F";
  city: string | null;
  state: string | null;
  team: string | null;
  coach: string | null;
  stance: Stance | null;
  height_cm: number | null;
  reach_cm: number | null;
  current_weight_kg: number | null;
  photo_face_path: string | null;
  photo_body_path: string | null;
}

export interface AthleteModality {
  modality_id: string;
  level: FightLevel;
  training_since: string | null;
  grade_id: string | null;
  modalities: { name: string } | null;
}

export interface RecordSummary {
  modality_id: string;
  level: FightLevel;
  wins: number;
  losses: number;
  draws: number;
  no_contests: number;
  verified_fights: number;
  total_fights: number;
}

export interface RecordEntry {
  id: string;
  modality_id: string;
  level: FightLevel;
  fight_date: string;
  event_name: string | null;
  opponent_name: string | null;
  result: FightResult;
  method_id: string | null;
  end_round: number | null;
  verification: Verification;
}

export function ageFrom(birthDate: string, today = new Date()): number {
  const b = new Date(birthDate + "T00:00:00");
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

/** "3 anos e 4 meses" a partir da data de início dos treinos. */
export function experienceFrom(since: string | null, today = new Date()): string | null {
  if (!since) return null;
  const s = new Date(since + "T00:00:00");
  let months = (today.getFullYear() - s.getFullYear()) * 12 + (today.getMonth() - s.getMonth());
  if (today.getDate() < s.getDate()) months--;
  if (months < 1) return "menos de 1 mês";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} ano${y > 1 ? "s" : ""}`);
  if (m) parts.push(`${m} ${m > 1 ? "meses" : "mês"}`);
  return parts.join(" e ");
}

/** Cartel no formato tradicional V-D-E (e "SR" se houver lutas sem resultado). */
export function formatRecord(r: Pick<RecordSummary, "wins" | "losses" | "draws" | "no_contests">): string {
  const base = `${r.wins}-${r.losses}-${r.draws}`;
  return r.no_contests ? `${base} (${r.no_contests} SR)` : base;
}
