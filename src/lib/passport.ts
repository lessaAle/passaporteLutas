import { createClient } from "@/lib/supabase/server";
import type { Athlete, AthleteModality, RecordEntry, RecordSummary } from "@/lib/domain";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface Passport {
  athlete: Athlete;
  modalities: AthleteModality[];
  records: RecordSummary[];
  recentFights: RecordEntry[];
  photoFaceUrl: string | null;
}

/**
 * Busca tudo que aparece no passaporte público.
 * A RLS do banco garante que só vem o que pode ser público.
 */
export async function getPassport(id: string): Promise<Passport | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();

  const { data: athlete } = await supabase
    .from("athletes")
    .select(
      "id, full_name, nickname, birth_date, sex, city, state, team, coach, stance, height_cm, reach_cm, current_weight_kg, photo_face_path, photo_body_path",
    )
    .eq("id", id)
    .maybeSingle<Athlete>();

  if (!athlete) return null;

  const [modalities, records, recentFights] = await Promise.all([
    supabase
      .from("athlete_modalities")
      .select("modality_id, level, training_since, grade_id, modalities(name)")
      .eq("athlete_id", id)
      .returns<AthleteModality[]>(),
    supabase.from("athlete_records").select("*").eq("athlete_id", id).returns<RecordSummary[]>(),
    supabase
      .from("record_entries")
      .select("id, modality_id, level, fight_date, event_name, opponent_name, result, method_id, end_round, verification")
      .eq("athlete_id", id)
      .order("fight_date", { ascending: false })
      .limit(10)
      .returns<RecordEntry[]>(),
  ]);

  const photoFaceUrl = athlete.photo_face_path
    ? supabase.storage.from("athlete-photos").getPublicUrl(athlete.photo_face_path).data.publicUrl
    : null;

  return {
    athlete,
    modalities: modalities.data ?? [],
    records: records.data ?? [],
    recentFights: recentFights.data ?? [],
    photoFaceUrl,
  };
}

/**
 * URL pública do site. Ordem: variável definida por você → domínio de produção
 * da Vercel (preenchido automaticamente) → localhost.
 */
export function siteUrl(): string {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "http://localhost:3000";
  return url.replace(/\/$/, "");
}

export function passportUrl(id: string): string {
  return `${siteUrl()}/p/${id}`;
}
