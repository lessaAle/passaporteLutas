import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession, isOrganizer } from "@/lib/auth";
import { LEVEL_LABEL, ageFrom, formatRecord, type FightLevel } from "@/lib/domain";
import {
  STATUS_LABEL,
  formatDate,
  formatDateTime,
  registrationWindow,
  suggestWeightClass,
  type EventRow,
  type RegistrationStatus,
  type WeightClass,
} from "@/lib/events";
import { siteUrl } from "@/lib/passport";
import { decideRegistration } from "../../actions";
import CopyButton from "./copy-button";

export const metadata = { title: "Inscritos do evento" };

type Snapshot = {
  atleta?: { nome?: string; apelido?: string; nascimento?: string; equipe?: string; cidade?: string; uf?: string; foto?: string };
  modalidade?: { nivel?: FightLevel; treina_desde?: string };
  cartel?: { nivel: FightLevel; v: number; d: number; e: number; sr: number; verificadas: number; total: number }[];
};

type Registration = {
  id: string;
  athlete_id: string;
  level: FightLevel;
  declared_weight_kg: number;
  weight_class_id: string | null;
  status: RegistrationStatus;
  organizer_notes: string | null;
  snapshot: Snapshot;
  created_at: string;
  athletes: { full_name: string; birth_date: string; sex: "M" | "F"; photo_face_path: string | null } | null;
};

type Private = {
  athlete_id: string;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; nivel?: string; categoria?: string; novo?: string }>;
};

export default async function EventoPainelPage({ params, searchParams }: Props) {
  const { id } = await params;
  const filters = await searchParams;
  const { supabase, user, role } = await getSession();
  if (!user) redirect(`/entrar?next=/organizador/eventos/${id}`);
  if (!isOrganizer(role)) redirect("/organizador");

  const { data: ev } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .eq("organizer_id", user.id)
    .maybeSingle<EventRow>();
  if (!ev) notFound();

  const [{ data: regsData }, { data: classesData }] = await Promise.all([
    supabase
      .from("event_registrations")
      .select(
        "id, athlete_id, level, declared_weight_kg, weight_class_id, status, organizer_notes, snapshot, created_at, athletes(full_name, birth_date, sex, photo_face_path)",
      )
      .eq("event_id", ev.id)
      .order("created_at")
      .returns<Registration[]>(),
    supabase
      .from("weight_classes")
      .select("id, name, min_kg, max_kg, sex")
      .eq("modality_id", ev.modality_id)
      .eq("ruleset", ev.weight_ruleset)
      .order("sort_order")
      .returns<WeightClass[]>(),
  ]);
  const regs = regsData ?? [];
  const classes = classesData ?? [];

  const athleteIds = regs.map((r) => r.athlete_id);
  const { data: privData } = athleteIds.length
    ? await supabase
        .from("athlete_private")
        .select("athlete_id, emergency_contact_name, emergency_contact_phone, guardian_name, guardian_phone")
        .in("athlete_id", athleteIds)
        .returns<Private[]>()
    : { data: [] as Private[] };
  const priv = new Map((privData ?? []).map((p) => [p.athlete_id, p]));

  // categoria efetiva: a definida pelo organizador ou a sugerida pelo peso declarado
  const classOf = (r: Registration) =>
    classes.find((c) => c.id === r.weight_class_id) ??
    suggestWeightClass(Number(r.declared_weight_kg), classes, r.athletes?.sex);

  const statusFilter = (filters.status ?? "ativas") as RegistrationStatus | "ativas" | "todas";
  const filtered = regs.filter((r) => {
    if (statusFilter === "ativas" && !["pendente", "aprovada"].includes(r.status)) return false;
    if (statusFilter !== "ativas" && statusFilter !== "todas" && r.status !== statusFilter) return false;
    if (filters.nivel && r.level !== filters.nivel) return false;
    if (filters.categoria && classOf(r)?.id !== filters.categoria) return false;
    return true;
  });

  const totals = {
    pendente: regs.filter((r) => r.status === "pendente").length,
    aprovada: regs.filter((r) => r.status === "aprovada").length,
    recusada: regs.filter((r) => r.status === "recusada").length,
    cancelada: regs.filter((r) => r.status === "cancelada").length,
  };

  const link = `${siteUrl()}/e/${ev.slug}`;
  const whatsText = `Inscrições abertas: ${ev.name} — ${formatDate(ev.event_date)}${ev.city ? `, ${ev.city}` : ""}.\nInscreva-se com seu passaporte de luta: ${link}`;
  const photoUrl = (p?: string | null) =>
    p ? supabase.storage.from("athlete-photos").getPublicUrl(p).data.publicUrl : null;
  const filterHref = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { status: filters.status, nivel: filters.nivel, categoria: filters.categoria, ...patch };
    Object.entries(merged).forEach(([k, val]) => val && q.set(k, val));
    const s = q.toString();
    return `/organizador/eventos/${ev.id}${s ? `?${s}` : ""}`;
  };

  return (
    <main className="container wide">
      <p>
        <Link href="/organizador" className="meta">
          ← Meus eventos
        </Link>
      </p>
      {filters.novo && <p className="success">Evento criado! Agora compartilhe o link de inscrição.</p>}
      <h1>{ev.name}</h1>
      <p className="meta">
        {formatDate(ev.event_date)}
        {ev.venue && ` · ${ev.venue}`}
        {ev.city && ` · ${ev.city}${ev.state ? `/${ev.state}` : ""}`}
      </p>

      <section className="card">
        <h2>Link de inscrição</h2>
        <p className="mono">{link}</p>
        <div className="actions">
          <CopyButton text={link} />
          <a className="btn secondary" href={`https://wa.me/?text=${encodeURIComponent(whatsText)}`}>
            Mandar no WhatsApp
          </a>
          <Link className="btn secondary" href={`/e/${ev.slug}`}>
            Ver página do evento
          </Link>
          <a className="btn secondary" href={`/organizador/eventos/${ev.id}/csv`}>
            Baixar planilha (CSV)
          </a>
        </div>
        <p className="meta">
          {registrationWindow(ev) === "aberta" ? "Inscrições abertas" : "Inscrições fechadas"}
          {ev.registration_closes && ` · fecham em ${formatDateTime(ev.registration_closes)}`}
          {ev.requirements.vagas && ` · ${totals.pendente + totals.aprovada}/${ev.requirements.vagas} vagas`}
        </p>
      </section>

      <section className="card">
        <h2>Inscritos</h2>
        <div className="chips">
          {(
            [
              ["ativas", `Ativas (${totals.pendente + totals.aprovada})`],
              ["pendente", `Pendentes (${totals.pendente})`],
              ["aprovada", `Aprovadas (${totals.aprovada})`],
              ["recusada", `Recusadas (${totals.recusada})`],
              ["cancelada", `Canceladas (${totals.cancelada})`],
              ["todas", `Todas (${regs.length})`],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              href={filterHref({ status: key === "ativas" ? undefined : key })}
              className={`chip ${statusFilter === key ? "active" : ""}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <form className="filters" method="get">
          {filters.status && <input type="hidden" name="status" value={filters.status} />}
          <select name="nivel" defaultValue={filters.nivel ?? ""}>
            <option value="">Todos os níveis</option>
            {(["amador", "semipro", "pro"] as const).map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
          <select name="categoria" defaultValue={filters.categoria ?? ""}>
            <option value="">Todas as categorias</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button className="btn secondary">Filtrar</button>
        </form>

        {filtered.length === 0 ? (
          <p className="meta">Nenhuma inscrição com esses filtros.</p>
        ) : (
          <ul className="reg-list">
            {filtered.map((r) => {
              const snap = r.snapshot ?? {};
              const rec = snap.cartel?.find((c) => c.nivel === r.level);
              const wc = classOf(r);
              const p = priv.get(r.athlete_id);
              const name = r.athletes?.full_name ?? snap.atleta?.nome ?? "Atleta";
              const birth = r.athletes?.birth_date ?? snap.atleta?.nascimento;
              const photo = photoUrl(r.athletes?.photo_face_path ?? snap.atleta?.foto);
              return (
                <li key={r.id} className={`reg status-${r.status}`}>
                  <div className="reg-main">
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="avatar" src={photo} alt="" />
                    ) : (
                      <div className="avatar" />
                    )}
                    <div className="reg-info">
                      <div>
                        <Link href={`/p/${r.athlete_id}`} target="_blank">
                          <strong>{name}</strong>
                        </Link>
                        {snap.atleta?.apelido && <span className="meta"> “{snap.atleta.apelido}”</span>}{" "}
                        <span className={`badge status ${r.status}`}>{STATUS_LABEL[r.status]}</span>
                      </div>
                      <div className="meta">
                        {birth && `${ageFrom(birth)} anos · `}
                        {snap.atleta?.equipe ?? "Sem equipe"}
                        {snap.atleta?.cidade && ` · ${snap.atleta.cidade}${snap.atleta.uf ? `/${snap.atleta.uf}` : ""}`}
                      </div>
                      <div className="reg-stats">
                        <span>{LEVEL_LABEL[r.level]}</span>
                        <span>
                          <b>{rec ? formatRecord({ wins: rec.v, losses: rec.d, draws: rec.e, no_contests: rec.sr }) : "0-0-0"}</b>
                          {rec && rec.verificadas > 0 && <span className="meta"> ({rec.verificadas} verif.)</span>}
                        </span>
                        <span>{Number(r.declared_weight_kg)} kg</span>
                        <span>{wc?.name ?? "Sem categoria"}</span>
                      </div>
                    </div>
                  </div>

                  <details>
                    <summary>Dados privados e decisão</summary>
                    <div className="private">
                      <div>
                        Emergência: {p?.emergency_contact_name ?? "—"}{" "}
                        {p?.emergency_contact_phone && <a href={`tel:${p.emergency_contact_phone}`}>{p.emergency_contact_phone}</a>}
                      </div>
                      {(p?.guardian_name || p?.guardian_phone) && (
                        <div>
                          Responsável: {p?.guardian_name ?? "—"}{" "}
                          {p?.guardian_phone && <a href={`tel:${p.guardian_phone}`}>{p.guardian_phone}</a>}
                        </div>
                      )}
                      <div className="meta">Inscrito em {formatDateTime(r.created_at)}</div>
                    </div>
                    {r.status !== "cancelada" && (
                      <form action={decideRegistration} className="decide">
                        <input type="hidden" name="registration_id" value={r.id} />
                        <input type="hidden" name="event_id" value={ev.id} />
                        <label>
                          Categoria
                          <select name="weight_class_id" defaultValue={r.weight_class_id ?? wc?.id ?? ""}>
                            <option value="">Sem categoria</option>
                            {classes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Observação (só você vê)
                          <input name="organizer_notes" defaultValue={r.organizer_notes ?? ""} />
                        </label>
                        <div className="actions">
                          {r.status !== "aprovada" && (
                            <button className="btn" name="status" value="aprovada">
                              Aprovar
                            </button>
                          )}
                          {r.status !== "recusada" && (
                            <button className="btn secondary danger" name="status" value="recusada">
                              Recusar
                            </button>
                          )}
                          {r.status !== "pendente" && (
                            <button className="btn secondary" name="status" value="pendente">
                              Voltar para pendente
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
