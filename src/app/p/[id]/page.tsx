import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPassport, passportUrl } from "@/lib/passport";
import {
  LEVEL_LABEL,
  STANCE_LABEL,
  VERIFICATION_LABEL,
  ageFrom,
  experienceFrom,
  formatRecord,
} from "@/lib/domain";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = await getPassport(id);
  if (!p) return { title: "Passaporte não encontrado" };
  const name = p.athlete.nickname ? `${p.athlete.full_name} "${p.athlete.nickname}"` : p.athlete.full_name;
  const main = p.records[0];
  return {
    title: name,
    description: main
      ? `Cartel ${formatRecord(main)} (${LEVEL_LABEL[main.level]}) · ${p.athlete.team ?? "Atleta"}`
      : `Passaporte de luta de ${p.athlete.full_name}`,
    // a imagem de prévia (WhatsApp/Instagram) vem de opengraph-image.tsx
  };
}

export default async function PassportPage({ params }: Props) {
  const { id } = await params;
  const p = await getPassport(id);
  if (!p) notFound();
  const { athlete: a } = p;

  return (
    <main className="container">
      <article className="passport">
        <header className="passport-header">
          {p.photoFaceUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="photo" src={p.photoFaceUrl} alt={`Foto de ${a.full_name}`} />
          ) : (
            <div className="photo" aria-hidden />
          )}
          <div>
            <h1 className="name">{a.full_name}</h1>
            {a.nickname && <p className="nickname">&ldquo;{a.nickname}&rdquo;</p>}
            <p className="meta">
              {ageFrom(a.birth_date)} anos
              {a.city && ` · ${a.city}${a.state ? `/${a.state}` : ""}`}
              {a.team && ` · ${a.team}`}
            </p>
          </div>
        </header>

        <section className="section">
          <h2>Cartel</h2>
          {p.records.length === 0 ? (
            <p className="meta">Nenhuma luta registrada ainda.</p>
          ) : (
            <div className="grid">
              {p.records.map((r) => (
                <div className="stat" key={`${r.modality_id}-${r.level}`}>
                  <div className="label">
                    {p.modalities.find((m) => m.modality_id === r.modality_id)?.modalities?.name ?? r.modality_id}
                    {" · "}
                    {LEVEL_LABEL[r.level]}
                  </div>
                  <div className="record">{formatRecord(r)}</div>
                  {r.verified_fights > 0 && (
                    <span className="badge ok">
                      {r.verified_fights}/{r.total_fights} verificadas
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <h2>Experiência</h2>
          <div className="grid">
            {p.modalities.map((m) => (
              <div className="stat" key={m.modality_id}>
                <div className="label">{m.modalities?.name ?? m.modality_id}</div>
                <div className="value">{LEVEL_LABEL[m.level]}</div>
                {m.training_since && <div className="meta">{experienceFrom(m.training_since)} de treino</div>}
              </div>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>Ficha</h2>
          <div className="grid">
            {a.current_weight_kg && <Stat label="Peso atual" value={`${a.current_weight_kg} kg`} />}
            {a.height_cm && <Stat label="Altura" value={`${a.height_cm} cm`} />}
            {a.reach_cm && <Stat label="Envergadura" value={`${a.reach_cm} cm`} />}
            {a.stance && <Stat label="Base" value={STANCE_LABEL[a.stance]} />}
            {a.coach && <Stat label="Treinador" value={a.coach} />}
          </div>
        </section>

        {p.recentFights.length > 0 && (
          <section className="section">
            <h2>Últimas lutas</h2>
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Resultado</th>
                  <th>Adversário</th>
                  <th>Evento</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {p.recentFights.map((f) => (
                  <tr key={f.id}>
                    <td>{new Date(f.fight_date + "T00:00:00").toLocaleDateString("pt-BR")}</td>
                    <td className={f.result === "vitoria" ? "win" : f.result === "derrota" ? "loss" : ""}>
                      {RESULT_SHORT[f.result]}
                      {f.end_round ? ` · R${f.end_round}` : ""}
                    </td>
                    <td>{f.opponent_name ?? "—"}</td>
                    <td>{f.event_name ?? "—"}</td>
                    <td>
                      <span className={`badge ${f.verification === "confirmado_evento" ? "ok" : ""}`}>
                        {VERIFICATION_LABEL[f.verification]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </article>

      <div className="actions">
        <a className="btn" href={`/p/${a.id}/pdf`}>
          Baixar PDF
        </a>
        <a
          className="btn secondary"
          href={`https://wa.me/?text=${encodeURIComponent(`Passaporte de luta: ${passportUrl(a.id)}`)}`}
        >
          Compartilhar no WhatsApp
        </a>
      </div>
    </main>
  );
}

const RESULT_SHORT = { vitoria: "V", derrota: "D", empate: "E", sem_resultado: "SR" } as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}
