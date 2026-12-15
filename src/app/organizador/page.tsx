import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isOrganizer } from "@/lib/auth";
import { formatDate, registrationWindow, type EventRow } from "@/lib/events";

export const metadata = { title: "Área do organizador" };

const WINDOW_LABEL = {
  aberta: "Inscrições abertas",
  nao_abriu: "Inscrições ainda não abriram",
  encerrada: "Inscrições encerradas",
  evento_passou: "Realizado",
} as const;

export default async function OrganizadorPage() {
  const { supabase, user, role } = await getSession();
  if (!user) redirect("/entrar?next=/organizador");

  if (!isOrganizer(role)) {
    return (
      <main className="container narrow">
        <h1>Área do organizador</h1>
        <p>
          Sua conta ainda não tem acesso de organizador. Para liberar, envie ao administrador da plataforma o e-mail
          da sua conta:
        </p>
        <p className="mono">{user.email}</p>
        <p className="meta">Enquanto isso, você pode usar normalmente o seu passaporte de atleta.</p>
        <Link className="btn secondary" href="/painel">
          Voltar ao meu painel
        </Link>
      </main>
    );
  }

  const { data: events } = await supabase
    .from("events")
    .select("*")
    .eq("organizer_id", user.id)
    .order("event_date", { ascending: false })
    .returns<EventRow[]>();

  // contagem de inscrições por status
  const ids = (events ?? []).map((e) => e.id);
  const { data: regs } = ids.length
    ? await supabase.from("event_registrations").select("event_id, status").in("event_id", ids)
    : { data: [] as { event_id: string; status: string }[] };
  const count = (id: string, status: string) =>
    (regs ?? []).filter((r) => r.event_id === id && r.status === status).length;

  return (
    <main className="container">
      <div className="title-row">
        <h1>Meus eventos</h1>
        <Link className="btn" href="/organizador/eventos/novo">
          Novo evento
        </Link>
      </div>

      {(events ?? []).length === 0 ? (
        <section className="card">
          <p>Você ainda não criou eventos.</p>
          <p className="meta">
            Crie o evento, compartilhe o link de inscrição no grupo de WhatsApp e acompanhe os inscritos aqui.
          </p>
        </section>
      ) : (
        events!.map((ev) => (
          <Link key={ev.id} href={`/organizador/eventos/${ev.id}`} className="card event-card">
            <div>
              <strong>{ev.name}</strong>
              <div className="meta">
                {formatDate(ev.event_date)}
                {ev.city && ` · ${ev.city}${ev.state ? `/${ev.state}` : ""}`}
              </div>
              <span className="badge">{WINDOW_LABEL[registrationWindow(ev)]}</span>
            </div>
            <div className="counts">
              <span>
                <b>{count(ev.id, "pendente")}</b> pendentes
              </span>
              <span className="ok-text">
                <b>{count(ev.id, "aprovada")}</b> aprovadas
              </span>
            </div>
          </Link>
        ))
      )}
    </main>
  );
}
