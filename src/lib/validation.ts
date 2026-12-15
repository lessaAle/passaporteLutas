import { z } from "zod";
import { ageFrom } from "@/lib/domain";

/** Campo de formulário vazio ("") vira undefined antes de validar. */
const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optText = (max = 120) => z.preprocess(blank, z.string().trim().max(max).optional());
const optInt = (min: number, max: number, msg: string) =>
  z.preprocess(blank, z.coerce.number({ message: msg }).int(msg).min(min, msg).max(max, msg).optional());
const optDate = z.preprocess(blank, z.iso.date("Data inválida").optional());

const today = () => new Date().toISOString().slice(0, 10);

/** Validação do cadastro do passaporte (usada na Server Action). */
export const athleteSchema = z
  .object({
    full_name: z.string().trim().min(3, "Informe o nome completo").max(120),
    nickname: optText(40),
    birth_date: z.iso.date("Data de nascimento inválida").refine((d) => d < today(), "Data no futuro"),
    sex: z.enum(["M", "F"], { message: "Selecione o sexo" }),
    city: optText(80),
    state: z.preprocess(blank, z.string().trim().toUpperCase().length(2, "UF com 2 letras").optional()),
    team: optText(),
    coach: optText(),
    stance: z.preprocess(blank, z.enum(["ortodoxo", "canhoto", "troca_base"]).optional()),
    height_cm: optInt(100, 250, "Altura entre 100 e 250 cm"),
    reach_cm: optInt(100, 260, "Envergadura entre 100 e 260 cm"),
    current_weight_kg: z.coerce
      .number({ message: "Informe o peso" })
      .min(20, "Peso inválido")
      .max(250, "Peso inválido"),
    is_public: z.boolean(),

    modality_id: z.string().default("muay_thai"),
    level: z.enum(["amador", "semipro", "pro"], { message: "Selecione o nível" }),
    training_since: optDate.refine((d) => !d || d <= today(), "Data no futuro"),

    emergency_contact_name: z.string().trim().min(3, "Informe um contato de emergência"),
    emergency_contact_phone: z.string().trim().min(10, "Telefone com DDD"),
    guardian_name: optText(),
    guardian_phone: optText(20),

    consent_lgpd: z.literal(true, { message: "É preciso aceitar o termo de uso de dados" }),
  })
  .superRefine((d, ctx) => {
    if (ageFrom(d.birth_date) < 18) {
      if (!d.guardian_name)
        ctx.addIssue({ code: "custom", path: ["guardian_name"], message: "Obrigatório para menores de idade" });
      if (!d.guardian_phone)
        ctx.addIssue({ code: "custom", path: ["guardian_phone"], message: "Obrigatório para menores de idade" });
    }
  });

export type AthleteInput = z.infer<typeof athleteSchema>;

/** Uma luta autodeclarada no cartel. */
export const recordEntrySchema = z.object({
  modality_id: z.string().default("muay_thai"),
  level: z.enum(["amador", "semipro", "pro"], { message: "Selecione o nível" }),
  fight_date: z.iso.date("Data inválida").refine((d) => d <= today(), "Data no futuro"),
  event_name: z.string().trim().min(2, "Informe o evento").max(120),
  opponent_name: z.string().trim().min(2, "Informe o adversário").max(120),
  result: z.enum(["vitoria", "derrota", "empate", "sem_resultado"], { message: "Selecione o resultado" }),
  method_id: z.preprocess(blank, z.string().optional()),
  end_round: optInt(1, 12, "Round entre 1 e 12"),
  proof_url: z.preprocess(blank, z.url("Link inválido").optional()),
});

export type RecordEntryInput = z.infer<typeof recordEntrySchema>;

/** Erros do zod no formato { campo: "mensagem" } para mostrar no formulário. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    out[key] ??= issue.message;
  }
  return out;
}

/** Imagens: formatos e tamanho aceitos (iguais aos limites do bucket). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const LEVELS = ["amador", "semipro", "pro"] as const;

/** Criação/edição de evento pelo organizador. */
export const eventSchema = z
  .object({
    name: z.string().trim().min(3, "Informe o nome do evento").max(120),
    modality_id: z.string().default("muay_thai"),
    weight_ruleset: z.string().default("pro_libras"),
    event_date: z.iso.date("Data inválida").refine((d) => d >= today(), "A data já passou"),
    city: optText(80),
    state: z.preprocess(blank, z.string().trim().toUpperCase().length(2, "UF com 2 letras").optional()),
    venue: optText(160),
    registration_opens: z.preprocess(blank, z.string().optional()),
    registration_closes: z.preprocess(blank, z.string().optional()),
    idade_minima: optInt(5, 80, "Idade entre 5 e 80"),
    idade_maxima: optInt(5, 80, "Idade entre 5 e 80"),
    vagas: optInt(1, 2000, "Vagas entre 1 e 2000"),
    niveis: z.array(z.enum(LEVELS)).min(1, "Marque pelo menos um nível"),
    observacoes: optText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.idade_minima && d.idade_maxima && d.idade_minima > d.idade_maxima)
      ctx.addIssue({ code: "custom", path: ["idade_maxima"], message: "Menor que a idade mínima" });
    if (d.registration_opens && d.registration_closes && d.registration_opens > d.registration_closes)
      ctx.addIssue({ code: "custom", path: ["registration_closes"], message: "Fecha antes de abrir" });
    if (d.registration_closes && d.registration_closes.slice(0, 10) > d.event_date)
      ctx.addIssue({ code: "custom", path: ["registration_closes"], message: "Fecha depois do evento" });
  });

export type EventInput = z.infer<typeof eventSchema>;

/** Inscrição do atleta num evento. */
export const registrationSchema = z.object({
  event_id: z.uuid(),
  level: z.enum(LEVELS, { message: "Selecione o nível" }),
  declared_weight_kg: z.coerce.number({ message: "Informe o peso" }).min(20, "Peso inválido").max(250, "Peso inválido"),
  weight_class_id: z.preprocess(blank, z.uuid().optional()),
  consent_share: z.literal(true, { message: "É preciso autorizar o organizador a ver seus dados" }),
});
