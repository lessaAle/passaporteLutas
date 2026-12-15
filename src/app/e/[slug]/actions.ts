"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/events";
import { fieldErrors, registrationSchema } from "@/lib/validation";

export type RegisterState = { ok: boolean; errors: Record<string, string>; values?: Record<string, string> };

/**
 * Inscreve o atleta logado no evento (ou reativa uma inscrição cancelada).
 * Janela, idade, nível, vagas e o snapshot do passaporte são garantidos no banco.
 */
export async function registerForEvent(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, errors: { _: "Entre na sua conta para se inscrever." }, values };

  const { data: athlete } = await supabase.from("athletes").select("id").eq("owner_id", user.id).maybeSingle();
  if (!athlete) return { ok: false, errors: { _: "Crie seu passaporte antes de se inscrever." }, values };

  const parsed = registrationSchema.safeParse({ ...values, consent_share: formData.get("consent_share") === "on" });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), values };
  const d = parsed.data;

  const fields = {
    level: d.level,
    declared_weight_kg: d.declared_weight_kg,
    weight_class_id: d.weight_class_id ?? null,
  };

  const { data: existing } = await supabase
    .from("event_registrations")
    .select("id, status")
    .eq("event_id", d.event_id)
    .eq("athlete_id", athlete.id)
    .maybeSingle();

  const { error } = existing
    ? existing.status === "cancelada"
      ? await supabase.from("event_registrations").update({ ...fields, status: "pendente" }).eq("id", existing.id)
      : { error: { code: "P0001", message: "Você já está inscrito neste evento." } }
    : await supabase.from("event_registrations").insert({ event_id: d.event_id, athlete_id: athlete.id, ...fields });

  if (error) {
    console.error("registerForEvent", error);
    return { ok: false, errors: { _: dbErrorMessage(error, "Não foi possível concluir a inscrição.") }, values };
  }

  revalidatePath("/e/[slug]", "page");
  revalidatePath("/painel");
  return { ok: true, errors: {} };
}

/** Atleta cancela a própria inscrição. */
export async function cancelRegistration(formData: FormData) {
  const id = String(formData.get("registration_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("event_registrations").update({ status: "cancelada" }).eq("id", id);
  if (error) console.error("cancelRegistration", error);
  revalidatePath("/e/[slug]", "page");
  revalidatePath("/painel");
}
