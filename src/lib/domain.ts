/**
 * Dados do passaporte do lutador.
 * Tudo fica no aparelho do atleta (navegador): nada é enviado a servidor.
 */

export type FightLevel = "amador" | "semipro" | "pro";
export type FightResult = "vitoria" | "derrota" | "empate" | "sem_resultado";

export const LEVEL_LABEL: Record<FightLevel, string> = {
  amador: "Amador",
  semipro: "Semiprofissional",
  pro: "Profissional",
};

export const RESULT_LABEL: Record<FightResult, string> = {
  vitoria: "Vitória",
  derrota: "Derrota",
  empate: "Empate",
  sem_resultado: "Sem resultado",
};

/** Muay thai primeiro; as outras já ficam prontas. */
export const MODALITIES = ["Muay Thai", "Kickboxing", "MMA", "Boxe", "Jiu-Jitsu", "K-1"] as const;

/** Sugestões de método de vitória por modalidade (o campo aceita texto livre). */
export const METHODS: Record<string, string[]> = {
  "Muay Thai": ["Nocaute (KO)", "Nocaute técnico (TKO)", "Decisão unânime", "Decisão dividida", "Decisão majoritária", "Interrupção médica", "Desqualificação", "W.O."],
  Kickboxing: ["Nocaute (KO)", "Nocaute técnico (TKO)", "Decisão unânime", "Decisão dividida", "Interrupção médica", "Desqualificação"],
  "K-1": ["Nocaute (KO)", "Nocaute técnico (TKO)", "Decisão unânime", "Decisão dividida", "Desqualificação"],
  MMA: ["Nocaute (KO)", "Nocaute técnico (TKO)", "Finalização", "Decisão unânime", "Decisão dividida", "Interrupção médica", "Desqualificação"],
  Boxe: ["Nocaute (KO)", "Nocaute técnico (TKO)", "Decisão unânime", "Decisão dividida", "Abandono", "Desqualificação"],
  "Jiu-Jitsu": ["Finalização", "Pontos", "Vantagens", "Decisão do árbitro", "Desqualificação"],
};

export interface Fight {
  id: string;
  date: string;
  event: string;
  opponent: string;
  result: FightResult | "";
  method: string;
  round: string;
}

export interface PassportData {
  // identificação
  fullName: string;
  nickname: string;
  birthDate: string;
  sex: "M" | "F" | "";
  document: string; // RG ou CPF
  city: string;
  state: string;
  phone: string;
  // equipe e experiência
  team: string;
  coach: string;
  coachPhone: string;
  modality: string;
  level: FightLevel;
  trainingSince: string;
  grade: string; // graduação (kruang, faixa...)
  // físico
  weightKg: string;
  heightCm: string;
  reachCm: string;
  stance: "" | "ortodoxo" | "canhoto" | "troca_base";
  weightClass: string;
  // cartel
  wins: string;
  losses: string;
  draws: string;
  fights: Fight[];
  // saúde e emergência
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  bloodType: string;
  allergies: string;
  medications: string;
  medicalNotes: string;
  healthPlan: string;
  // responsável (menores)
  guardianName: string;
  guardianPhone: string;
  guardianDocument: string;
  // fotos (data URL JPEG)
  photoFace: string;
  photoBody: string;
}

export const EMPTY_PASSPORT: PassportData = {
  fullName: "", nickname: "", birthDate: "", sex: "", document: "", city: "", state: "", phone: "",
  team: "", coach: "", coachPhone: "", modality: "Muay Thai", level: "amador", trainingSince: "", grade: "",
  weightKg: "", heightCm: "", reachCm: "", stance: "", weightClass: "",
  wins: "", losses: "", draws: "", fights: [],
  emergencyName: "", emergencyRelation: "", emergencyPhone: "", bloodType: "", allergies: "", medications: "",
  medicalNotes: "", healthPlan: "",
  guardianName: "", guardianPhone: "", guardianDocument: "",
  photoFace: "", photoBody: "",
};

export const STANCE_LABEL = { ortodoxo: "Ortodoxo", canhoto: "Canhoto", troca_base: "Troca de base" } as const;

export function ageFrom(birthDate: string, today = new Date()): number | null {
  if (!birthDate) return null;
  const b = new Date(birthDate + "T00:00:00");
  if (Number.isNaN(b.getTime())) return null;
  let age = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) age--;
  return age;
}

/** "3 anos e 4 meses" a partir da data de início dos treinos. */
export function experienceFrom(since: string, today = new Date()): string | null {
  if (!since) return null;
  const s = new Date(since + "T00:00:00");
  if (Number.isNaN(s.getTime())) return null;
  let months = (today.getFullYear() - s.getFullYear()) * 12 + (today.getMonth() - s.getMonth());
  if (today.getDate() < s.getDate()) months--;
  if (months < 1) return "menos de 1 mês";
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts: string[] = [];
  if (y) parts.push(`${y} ano${y > 1 ? "s" : ""}`);
  if (m) parts.push(`${m} ${m > 1 ? "meses" : "mês"}`);
  return parts.join(" e ");
}

/**
 * Cartel: se o atleta listou as lutas, conta pela lista;
 * se não listou, usa os números digitados.
 */
export function recordOf(d: Pick<PassportData, "fights" | "wins" | "losses" | "draws">) {
  const listed = d.fights.filter((f) => f.result);
  if (listed.length > 0) {
    return {
      wins: listed.filter((f) => f.result === "vitoria").length,
      losses: listed.filter((f) => f.result === "derrota").length,
      draws: listed.filter((f) => f.result === "empate").length,
      fromList: true,
    };
  }
  const n = (v: string) => Math.max(0, parseInt(v, 10) || 0);
  return { wins: n(d.wins), losses: n(d.losses), draws: n(d.draws), fromList: false };
}

export const formatDateBR = (d: string) => (d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR") : "");

/** Campos obrigatórios para gerar o PDF. Retorna { campo: mensagem }. */
export function validate(d: PassportData): Record<string, string> {
  const e: Record<string, string> = {};
  if (d.fullName.trim().length < 3) e.fullName = "Informe o nome completo";
  const age = ageFrom(d.birthDate);
  if (age == null || age < 4 || age > 90) e.birthDate = "Data de nascimento inválida";
  if (!d.sex) e.sex = "Selecione";
  const w = Number(d.weightKg.replace(",", "."));
  if (!w || w < 20 || w > 250) e.weightKg = "Peso inválido";
  if (d.emergencyName.trim().length < 2) e.emergencyName = "Informe o contato de emergência";
  if (d.emergencyPhone.replace(/\D/g, "").length < 10) e.emergencyPhone = "Telefone com DDD";
  if (age != null && age < 18) {
    if (d.guardianName.trim().length < 3) e.guardianName = "Obrigatório para menores de idade";
    if (d.guardianPhone.replace(/\D/g, "").length < 10) e.guardianPhone = "Telefone com DDD";
  }
  return e;
}
