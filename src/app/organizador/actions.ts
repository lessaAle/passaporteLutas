"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession, isOrganizer } from "@/lib/auth";
import { brtLocalToIso, dbErrorMessage, slugify, type EventRequirements, type RegistrationStatus } from "@/lib/events";
import { eventSchema, fieldErrors } from "@/lib/validation";

export type EventFormState = { errors: Record<string, string>; values?: Record<string, string | string[]> };

const formValues = (fd: FormData) => ({ ...Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])), niveis: fd.getAll("niveis").map(String) });

/** Cria um evento. O link de inscrição fica /e/{slug}. */
export async function createEvent(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  const { supabase, user, role } = await getSession();
  if (!user || !isOrganizer(role)) return { errors: { _: "Sem permissão de organizador." }, values: formValues(formData) };

  const parsed = eventSchema.safeParse({ ...Object.fromEntries(formData), niveis: formData.getAll("niveis") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: formValues(formData) };
  const d = parsed.data;

  const requirements: EventRequirements = {
    niveis: d.niveis,
    ...(d.idade_minima ? { idade_minima: d.idade_minima } : {}),
    ...(d.idade_maxima ? { idade_maxima: d.idade_maxima } : {}),
    ...(d.vagas ? { vagas: d.vagas } : {}),
    ...(d.observacoes ? { observacoes: d.observacoes } : {}),
  };

  // slug legível + sufixo aleatório curto (evita colisão e link "adivinhável")
  const slug = `${slugify(d.name)}-${crypto.randomUUID().slice(0, 6)}`;

  const { data, error } = await supabase
    .from("events")
    .insert({
      organizer_id: user.id,
      name: d.name,
      slug,
      modality_id: d.modality_id,
      weight_ruleset: d.weight_ruleset,
      event_date: d.event_date,
      city: d.city ?? null,
      state: d.state ?? null,
      venue: d.venue ?? null,
      registration_opens: brtLocalToIso(d.registration_opens),
      registration_closes: brtLocalToIso(d.registration_closes),
      requirements,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("createEvent", error);
    return { errors: { _: dbErrorMessage(error, "Não foi possível criar o evento.") }, values: formValues(formData) };
  }

  revalidatePath("/organizador");
  redirect(`/organizador/eventos/${data.id}?novo=1`);
}

/** Aprova, recusa ou volta para pendente uma inscrição; opcionalmente define a categoria. */
export async function decideRegistration(formData: FormData) {
  const { supabase, user, role } = await getSession();
  if (!user || !isOrganizer(role)) return;

  const id = String(formData.get("registration_id") ?? "");
  const eventId = String(formData.get("event_id") ?? "");
  const status = String(formData.get("status") ?? "") as RegistrationStatus;
  if (!["pendente", "aprovada", "recusada"].includes(status)) return;

  const update: Record<string, unknown> = { status };
  const notes = String(formData.get("organizer_notes") ?? "").trim();
  if (formData.has("organizer_notes")) update.organizer_notes = notes || null;
  const wc = String(formData.get("weight_class_id") ?? "");
  if (formData.has("weight_class_id")) update.weight_class_id = wc || null;

  // A RLS garante que só o organizador DESTE evento consegue atualizar
  const { error } = await supabase.from("event_registrations").update(update).eq("id", id).eq("event_id", eventId);
  if (error) console.error("decideRegistration", error);

  revalidatePath(`/organizador/eventos/${eventId}`);
}
