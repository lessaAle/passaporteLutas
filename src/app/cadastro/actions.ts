"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { athleteSchema, fieldErrors } from "@/lib/validation";

/** Versão do termo de consentimento (mude quando o texto do termo mudar). */
const CONSENT_VERSION = "2026-12-v1";

export type SaveResult = { ok: true; athleteId: string } | { ok: false; errors: Record<string, string> };

/**
 * Cria ou atualiza o passaporte do usuário logado:
 * athletes (público) + athlete_modalities (nível/experiência) + athlete_private (LGPD).
 * As fotos são enviadas depois, direto do navegador para o Storage.
 */
export async function saveAthlete(formData: FormData): Promise<SaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, errors: { _: "Sessão expirada. Entre novamente." } };

  const raw = Object.fromEntries(formData);
  const parsed = athleteSchema.safeParse({
    ...raw,
    is_public: formData.get("is_public") === "on",
    consent_lgpd: formData.get("consent_lgpd") === "on",
  });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const d = parsed.data;

  const { data: athlete, error } = await supabase
    .from("athletes")
    .upsert(
      {
        owner_id: user.id,
        full_name: d.full_name,
        nickname: d.nickname ?? null,
        birth_date: d.birth_date,
        sex: d.sex,
        city: d.city ?? null,
        state: d.state ?? null,
        team: d.team ?? null,
        coach: d.coach ?? null,
        stance: d.stance ?? null,
        height_cm: d.height_cm ?? null,
        reach_cm: d.reach_cm ?? null,
        current_weight_kg: d.current_weight_kg,
        is_public: d.is_public,
      },
      { onConflict: "owner_id" },
    )
    .select("id")
    .single();

  if (error || !athlete) {
    console.error("saveAthlete/athletes", error);
    return { ok: false, errors: { _: "Não foi possível salvar. Tente novamente." } };
  }

  const [mod, priv] = await Promise.all([
    supabase.from("athlete_modalities").upsert(
      {
        athlete_id: athlete.id,
        modality_id: d.modality_id,
        level: d.level,
        training_since: d.training_since ?? null,
      },
      { onConflict: "athlete_id,modality_id" },
    ),
    supabase.from("athlete_private").upsert(
      {
        athlete_id: athlete.id,
        emergency_contact_name: d.emergency_contact_name,
        emergency_contact_phone: d.emergency_contact_phone,
        guardian_name: d.guardian_name ?? null,
        guardian_phone: d.guardian_phone ?? null,
        consent_lgpd_at: new Date().toISOString(),
        consent_version: CONSENT_VERSION,
      },
      { onConflict: "athlete_id" },
    ),
  ]);

  if (mod.error || priv.error) {
    console.error("saveAthlete/extra", mod.error, priv.error);
    return { ok: false, errors: { _: "Dados principais salvos, mas houve erro no restante. Tente salvar de novo." } };
  }

  revalidatePath(`/p/${athlete.id}`);
  revalidatePath("/painel");
  return { ok: true, athleteId: athlete.id };
}

/**
 * Registra os caminhos das fotos já enviadas ao Storage e apaga as antigas.
 * O Storage só aceita arquivos em "{athlete_id}/..." do próprio dono (RLS).
 */
export async function setPhotos(
  athleteId: string,
  paths: { face?: string; body?: string },
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sessão expirada." };

  const valid = (p?: string) => !p || (p.startsWith(`${athleteId}/`) && !p.includes(".."));
  if (!valid(paths.face) || !valid(paths.body)) return { ok: false, error: "Caminho de foto inválido." };

  const { data: current } = await supabase
    .from("athletes")
    .select("photo_face_path, photo_body_path")
    .eq("id", athleteId)
    .eq("owner_id", user.id)
    .single();
  if (!current) return { ok: false, error: "Passaporte não encontrado." };

  const update: Record<string, string> = {};
  if (paths.face) update.photo_face_path = paths.face;
  if (paths.body) update.photo_body_path = paths.body;
  if (Object.keys(update).length === 0) return { ok: true };

  const { error } = await supabase.from("athletes").update(update).eq("id", athleteId);
  if (error) return { ok: false, error: "Não foi possível salvar as fotos." };

  const old = [
    paths.face && current.photo_face_path !== paths.face ? current.photo_face_path : null,
    paths.body && current.photo_body_path !== paths.body ? current.photo_body_path : null,
  ].filter((p): p is string => !!p);
  if (old.length) await supabase.storage.from("athlete-photos").remove(old);

  revalidatePath(`/p/${athleteId}`);
  revalidatePath("/painel");
  return { ok: true };
}
