import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isOrganizer } from "@/lib/auth";
import { STATUS_LABEL, formatDate, type RegistrationStatus } from "@/lib/events";
import { passportUrl } from "@/lib/passport";
import { LEVEL_LABEL, VERIFICATION_LABEL, formatRecord, type RecordEntry, type RecordSummary } from "@/lib/domain";
import { deleteRecord } from "./actions";
import RecordForm from "./record-form";

export const metadata = { title: "Meu painel" };

const RESULT = { vitoria: "V", derrota: "D", empate: "E", sem_resultado: "SR" } as const;

export default async function PainelPage({ searchParams }: { searchParams: Promise<{ salvo?: string }> }) {
  const { salvo } = await searchParams;
  const { supabase, user, role } = await getSession();
  if (!user) redirect("/entrar?next=/painel");
  const organizerLink = isOrganizer(role) && (
    <Link className="btn secondary" href="/organizador">
      Área do organizador
    </Link>
  );

  const { data: athlete } = await supabase
    .from("athletes")
    .select("id, full_name, is_public")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (!athlete) {
    return (
      <main className="container narrow">
        <h1>Bem-vindo!</h1>
        <p>Você ainda não tem um passaporte de luta.</p>
        <div className="actions">
          <Link className="btn" href="/cadastro">
            Criar meu passaporte
          </Link>
          {organizerLink}
        </div>
        <SignOut />
      </main>
    );
  }

  const [{ data: records }, { data: fights }, { data: methods }, { data: mod }, { data: regs }] = await Promise.all([
    supabase.from("athlete_records").select("*").eq("athlete_id", athlete.id).returns<RecordSummary[]>(),
    supabase
      .from("record_entries")
      .select("id, modality_id, level, fight_date, event_name, opponent_name, result, method_id, end_round, verification, bout_id")
      .eq("athlete_id", athlete.id)
      .order("fight_date", { ascending: false })
      .returns<(RecordEntry & { bout_id: string | null })[]>(),
    supabase.from("victory_methods").select("id, label").eq("modality_id", "muay_thai").order("sort_order"),
    supabase
      .from("athlete_modalities")
      .select("level")
      .eq("athlete_id", athlete.id)
      .eq("modality_id", "muay_thai")
      .maybeSingle(),
    supabase
      .from("event_registrations")
      .select("id, status, level, declared_weight_kg, events(name, slug, event_date)")
      .eq("athlete_id", athlete.id)
      .order("created_at", { ascending: false })
      .returns<
        {
          id: string;
          status: RegistrationStatus;
          level: string;
          declared_weight_kg: number;
          events: { name: string; slug: string; event_date: string } | null;
        }[]
      >(),
  ]);

  const methodLabel = new Map((methods ?? []).map((m) => [m.id as string, m.label as string]));
  const url = passportUrl(athlete.id);

  return (
    <main className="container">
      {salvo && <p className="success">Passaporte salvo!</p>}
      <h1>Olá, {athlete.full_name.split(" ")[0]}</h1>

      <section className="card">
        <h2>Seu passaporte</h2>
        <p className="mono">{url}</p>
        {!athlete.is_public && <p className="meta">Seu passaporte está privado: só você e organizadores veem.</p>}
        <div className="actions">
          <Link className="btn" href={`/p/${athlete.id}`}>
            Ver passaporte
          </Link>
          <a className="btn secondary" href={`/p/${athlete.id}/pdf`} target="_blank" rel="noopener">
            PDF
          </a>
          <a className="btn secondary" href={`https://wa.me/?text=${encodeURIComponent(`Meu passaporte de luta: ${url}`)}`}>
            WhatsApp
          </a>
          <Link className="btn secondary" href="/cadastro">
            Editar dados
          </Link>
        </div>
      </section>

      {organizerLink && <div className="actions">{organizerLink}</div>}

      {(regs ?? []).length > 0 && (
        <section className="card">
          <h2>Minhas inscrições</h2>
          <ul className="simple-list">
            {regs!.map((r) => (
              <li key={r.id}>
                <Link href={`/e/${r.events?.slug}`}>
                  <strong>{r.events?.name}</strong>
                </Link>
                <span className="meta"> · {r.events ? formatDate(r.events.event_date) : ""} · {Number(r.declared_weight_kg)} kg</span>{" "}
                <span className={`badge status ${r.status}`}>{STATUS_LABEL[r.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Cartel</h2>
        {(records ?? []).length === 0 ? (
          <p className="meta">Nenhuma luta ainda. Adicione abaixo.</p>
        ) : (
          <div className="grid">
            {records!.map((r) => (
              <div className="stat" key={`${r.modality_id}-${r.level}`}>
                <div className="label">Muay Thai · {LEVEL_LABEL[r.level]}</div>
                <div className="record">{formatRecord(r)}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Adicionar luta</h2>
        <RecordForm methods={(methods ?? []) as { id: string; label: string }[]} defaultLevel={mod?.level ?? "amador"} />
      </section>

      {(fights ?? []).length > 0 && (
        <section className="card">
          <h2>Minhas lutas</h2>
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Res.</th>
                <th>Adversário</th>
                <th>Evento</th>
                <th>Verificação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {fights!.map((f) => (
                <tr key={f.id}>
                  <td>{new Date(f.fight_date + "T00:00:00").toLocaleDateString("pt-BR")}</td>
                  <td className={f.result === "vitoria" ? "win" : f.result === "derrota" ? "loss" : ""}>
                    {RESULT[f.result]}
                    {f.method_id ? ` · ${methodLabel.get(f.method_id) ?? f.method_id}` : ""}
                  </td>
                  <td>{f.opponent_name ?? "—"}</td>
                  <td>{f.event_name ?? "—"}</td>
                  <td>
                    <span className={`badge ${f.verification === "confirmado_evento" ? "ok" : ""}`}>
                      {VERIFICATION_LABEL[f.verification]}
                    </span>
                  </td>
                  <td>
                    {!f.bout_id && (
                      <form action={deleteRecord.bind(null, f.id)}>
                        <button className="link danger" aria-label="Remover luta">
                          Remover
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <SignOut />
    </main>
  );
}

function SignOut() {
  return (
    <form action="/auth/sair" method="post" style={{ marginTop: 32 }}>
      <button className="link">Sair</button>
    </form>
  );
}
