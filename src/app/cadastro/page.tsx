import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";
import AthleteForm, { type AthleteDefaults } from "./athlete-form";

export const metadata = { title: "Meu passaporte" };

export default async function CadastroPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next ? `/cadastro?next=${next}` : "/cadastro")}`);

  // Se já existe passaporte, o formulário abre em modo edição
  const { data: athlete } = await supabase
    .from("athletes")
    .select(
      "id, full_name, nickname, birth_date, sex, city, state, team, coach, stance, height_cm, reach_cm, current_weight_kg, is_public, photo_face_path, photo_body_path",
    )
    .eq("owner_id", user.id)
    .maybeSingle();

  let defaults: AthleteDefaults | null = null;
  if (athlete) {
    const [{ data: mod }, { data: priv }] = await Promise.all([
      supabase
        .from("athlete_modalities")
        .select("level, training_since")
        .eq("athlete_id", athlete.id)
        .eq("modality_id", "muay_thai")
        .maybeSingle(),
      supabase
        .from("athlete_private")
        .select("emergency_contact_name, emergency_contact_phone, guardian_name, guardian_phone")
        .eq("athlete_id", athlete.id)
        .maybeSingle(),
    ]);
    const photoUrl = (p: string | null) =>
      p ? supabase.storage.from("athlete-photos").getPublicUrl(p).data.publicUrl : null;

    defaults = {
      ...athlete,
      level: mod?.level ?? "amador",
      training_since: mod?.training_since ?? null,
      emergency_contact_name: priv?.emergency_contact_name ?? "",
      emergency_contact_phone: priv?.emergency_contact_phone ?? "",
      guardian_name: priv?.guardian_name ?? "",
      guardian_phone: priv?.guardian_phone ?? "",
      photo_face_url: photoUrl(athlete.photo_face_path),
      photo_body_url: photoUrl(athlete.photo_body_path),
    };
  }

  return (
    <main className="container">
      <h1>{defaults ? "Editar passaporte" : "Criar meu passaporte"}</h1>
      <p className="meta">Muay thai · Os campos com * são obrigatórios.</p>
      <AthleteForm defaults={defaults} next={next ? safeNext(next) : null} />
    </main>
  );
}
