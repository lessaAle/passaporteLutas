"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, recordEntrySchema } from "@/lib/validation";

export type RecordFormState = { ok: boolean; errors: Record<string, string>; nonce: number; values?: Record<string, string> };

async function myAthleteId() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, athleteId: null };
  const { data } = await supabase.from("athletes").select("id").eq("owner_id", user.id).maybeSingle();
  return { supabase, athleteId: (data?.id as string | undefined) ?? null };
}

/** Adiciona uma luta autodeclarada ao cartel. */
export async function addRecord(_prev: RecordFormState, formData: FormData): Promise<RecordFormState> {
  const { supabase, athleteId } = await myAthleteId();
  if (!athleteId) return { ok: false, errors: { _: "Crie seu passaporte primeiro." }, nonce: Date.now() };

  const parsed = recordEntrySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success)
    return { ok: false, errors: fieldErrors(parsed.error), nonce: Date.now(), values: Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)])) };
  const d = parsed.data;

  const { error } = await supabase.from("record_entries").insert({
    athlete_id: athleteId,
    modality_id: d.modality_id,
    level: d.level,
    fight_date: d.fight_date,
    event_name: d.event_name,
    opponent_name: d.opponent_name,
    result: d.result,
    method_id: d.method_id ?? null,
    end_round: d.end_round ?? null,
    proof_url: d.proof_url ?? null,
    // com link de prova, a luta sobe um nível de verificação
    verification: d.proof_url ? "com_prova" : "autodeclarado",
  });
  if (error) {
    console.error("addRecord", error);
    return { ok: false, errors: { _: "Não foi possível salvar a luta." }, nonce: Date.now() };
  }

  revalidatePath("/painel");
  revalidatePath(`/p/${athleteId}`);
  return { ok: true, errors: {}, nonce: Date.now() };
}

/** Remove uma luta autodeclarada (lutas confirmadas por evento não podem ser removidas — RLS). */
export async function deleteRecord(id: string) {
  const { supabase, athleteId } = await myAthleteId();
  if (!athleteId) return;
  await supabase.from("record_entries").delete().eq("id", id).eq("athlete_id", athleteId).is("bout_id", null);
  revalidatePath("/painel");
  revalidatePath(`/p/${athleteId}`);
}
