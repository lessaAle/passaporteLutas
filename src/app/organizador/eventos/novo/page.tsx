import { redirect } from "next/navigation";
import { getSession, isOrganizer } from "@/lib/auth";
import EventForm from "./event-form";

export const metadata = { title: "Novo evento" };

export default async function NovoEventoPage() {
  const { supabase, user, role } = await getSession();
  if (!user) redirect("/entrar?next=/organizador/eventos/novo");
  if (!isOrganizer(role)) redirect("/organizador");

  // regras de categoria de peso disponíveis para o muay thai
  const { data } = await supabase.from("weight_classes").select("ruleset").eq("modality_id", "muay_thai");
  const rulesets = [...new Set((data ?? []).map((r) => r.ruleset as string))];

  return (
    <main className="container">
      <h1>Novo evento</h1>
      <p className="meta">Muay thai · Depois de criar, você recebe o link de inscrição para mandar no WhatsApp.</p>
      <EventForm rulesets={rulesets.length ? rulesets : ["pro_libras"]} />
    </main>
  );
}
