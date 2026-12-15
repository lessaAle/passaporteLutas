import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LEVEL_LABEL, type FightLevel } from "@/lib/domain";
import {
  STATUS_LABEL,
  formatDate,
  formatDateTime,
  registrationWindow,
  type EventRow,
  type RegistrationStatus,
  type WeightClass,
} from "@/lib/events";
import { cancelRegistration } from "./actions";
import RegisterForm from "./register-form";

type Props = { params: Promise<{ slug: string }> };

async function getEvent(slug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*").eq("slug", slug).maybeSingle<EventRow>();
  return { supabase, ev: data };
}

// Título e descrição que aparecem na prévia do link no WhatsApp
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { ev } = await getEvent(slug);
  if (!ev) return { title: "Evento não encontrado" };
  const where = [ev.venue, ev.city && `${ev.city}${ev.state ? `/${ev.state}` : ""}`].filter(Boolean).join(" · ");
  return {
    title: `Inscrições: ${ev.name}`,
    description: `${formatDate(ev.event_date)}${where ? ` · ${where}` : ""}. Inscreva-se com seu passaporte de luta.`,
  };
}

const WINDOW_MSG = {
  nao_abriu: "As inscrições ainda não abriram.",
  encerrada: "As inscrições estão encerradas.",
  evento_passou: "Este evento já aconteceu.",
} as const;

export default async function EventoPublicoPage({ params }: Props) {
  const { slug } = await params;
  const { supabase, ev } = await getEvent(slug);
  if (!ev) notFound();

  const req = ev.requirements ?? {};
  const levels: FightLevel[] = req.niveis?.length ? req.niveis : ["amador", "semipro", "pro"];
  const win = registrationWindow(ev);

  const [{ data: countData }, { data: classes }, { data: modality }, { data: auth }] = await Promise.all([
    supabase.rpc("event_registration_count", { p_event: ev.id }),
    supabase
      .from("weight_classes")
      .select("id, name, min_kg, max_kg, sex")
      .eq("modality_id", ev.modality_id)
      .eq("ruleset", ev.weight_ruleset)
      .order("sort_order")
      .returns<WeightClass[]>(),
    supabase.from("modalities").select("name").eq("id", ev.modality_id).maybeSingle(),
    supabase.auth.getUser(),
  ]);
  const taken = (countData as number | null) ?? 0;
  const soldOut = req.vagas != null && taken >= req.vagas;
  const user = auth.user;

  // Situação do atleta logado
  let athlete: { id: string; sex: "M" | "F"; current_weight_kg: number | null } | null = null;
  let level: FightLevel = levels[0];
  let registration: { id: string; status: RegistrationStatus; level: FightLevel; declared_weight_kg: number } | null = null;
  if (user) {
    const { data } = await supabase
      .from("athletes")
      .select("id, sex, current_weight_kg")
      .eq("owner_id", user.id)
      .maybeSingle();
    athlete = data;
    if (athlete) {
      const [{ data: mod }, { data: reg }] = await Promise.all([
        supabase
          .from("athlete_modalities")
          .select("level")
          .eq("athlete_id", athlete.id)
          .eq("modality_id", ev.modality_id)
          .maybeSingle(),
        supabase
          .from("event_registrations")
          .select("id, status, level, declared_weight_kg")
          .eq("event_id", ev.id)
          .eq("athlete_id", athlete.id)
          .maybeSingle(),
      ]);
      if (mod?.level) level = mod.level as FightLevel;
      registration = reg;
    }
  }

  const here = `/e/${ev.slug}`;
  const active = registration && ["pendente", "aprovada"].includes(registration.status);

  return (
    <main className="container">
      <article className="passport">
        <header className="event-header">
          <div className="kicker">{modality?.name ?? ev.modality_id}</div>
          <h1 className="name">{ev.name}</h1>
          <p className="meta">
            {formatDate(ev.event_date)}
            {ev.venue && ` · ${ev.venue}`}
            {ev.city && ` · ${ev.city}${ev.state ? `/${ev.state}` : ""}`}
          </p>
        </header>
        <section className="section">
          <h2>Regras de inscrição</h2>
          <div className="grid">
            <div className="stat">
              <div className="label">Níveis</div>
              <div className="value">{levels.map((l) => LEVEL_LABEL[l]).join(", ")}</div>
            </div>
            {(req.idade_minima || req.idade_maxima) && (
              <div className="stat">
                <div className="label">Idade</div>
                <div className="value">
                  {req.idade_minima && req.idade_maxima
                    ? `${req.idade_minima} a ${req.idade_maxima} anos`
                    : req.idade_minima
                      ? `A partir de ${req.idade_minima} anos`
                      : `Até ${req.idade_maxima} anos`}
                </div>
              </div>
            )}
            {req.vagas != null && (
              <div className="stat">
                <div className="label">Vagas</div>
                <div className="value">{Math.max(req.vagas - taken, 0)} restantes</div>
              </div>
            )}
            {ev.registration_closes && (
              <div className="stat">
                <div className="label">Inscrições até</div>
                <div className="value">{formatDateTime(ev.registration_closes)}</div>
              </div>
            )}
          </div>
          {req.observacoes && <p className="notes">{req.observacoes}</p>}
        </section>

        <section className="section">
          <h2>Inscrição</h2>
          {registration && (
            <div className={`reg-status status-${registration.status}`}>
              <p>
                Sua inscrição: <span className={`badge status ${registration.status}`}>{STATUS_LABEL[registration.status]}</span>
              </p>
              {registration.status === "pendente" && <p className="meta">Aguardando a análise do organizador.</p>}
              {registration.status === "aprovada" && <p className="meta">Você está confirmado. Bom treino!</p>}
              {registration.status === "recusada" && <p className="meta">O organizador recusou esta inscrição.</p>}
              {active && (
                <form action={cancelRegistration}>
                  <input type="hidden" name="registration_id" value={registration.id} />
                  <button className="link danger">Cancelar minha inscrição</button>
                </form>
              )}
            </div>
          )}

          {!active && registration?.status !== "recusada" && (
            <>
              {win !== "aberta" ? (
                <p className="meta">{WINDOW_MSG[win]}</p>
              ) : soldOut ? (
                <p className="meta">As vagas deste evento estão esgotadas.</p>
              ) : !user ? (
                <>
                  <p>Para se inscrever, entre com seu e-mail. Se ainda não tem passaporte de luta, você cria na hora.</p>
                  <Link className="btn" href={`/entrar?next=${encodeURIComponent(here)}`}>
                    Entrar e me inscrever
                  </Link>
                </>
              ) : !athlete ? (
                <>
                  <p>Você ainda não tem passaporte de luta. Crie o seu (leva 2 minutos) e volte para concluir.</p>
                  <Link className="btn" href={`/cadastro?next=${encodeURIComponent(here)}`}>
                    Criar meu passaporte
                  </Link>
                </>
              ) : (
                <>
                  {registration?.status === "cancelada" && <p className="meta">Quer se inscrever de novo?</p>}
                  <RegisterForm
                    eventId={ev.id}
                    levels={levels}
                    defaultLevel={level}
                    defaultWeight={athlete.current_weight_kg}
                    sex={athlete.sex}
                    classes={classes ?? []}
                  />
                  <p className="meta">
                    O organizador recebe uma cópia do seu passaporte (fotos, cartel, equipe) no momento da inscrição.{" "}
                    <Link href={`/p/${athlete.id}`}>Conferir meu passaporte</Link>
                  </p>
                </>
              )}
            </>
          )}
        </section>
      </article>
    </main>
  );
}
