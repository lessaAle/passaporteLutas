import { getSession, isOrganizer } from "@/lib/auth";
import { ageFrom } from "@/lib/domain";
import { STATUS_LABEL, suggestWeightClass, type RegistrationStatus, type WeightClass } from "@/lib/events";
import { passportUrl } from "@/lib/passport";

/**
 * GET /organizador/eventos/{id}/csv — planilha dos inscritos (abre no Excel/Google Sheets).
 * Inclui contatos de emergência: só o organizador do evento consegue baixar (RLS).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, role } = await getSession();
  if (!user || !isOrganizer(role)) return new Response("Sem permissão", { status: 403 });

  const { data: ev } = await supabase
    .from("events")
    .select("id, name, slug, modality_id, weight_ruleset, event_date")
    .eq("id", id)
    .eq("organizer_id", user.id)
    .maybeSingle();
  if (!ev) return new Response("Evento não encontrado", { status: 404 });

  const [{ data: regs }, { data: classes }] = await Promise.all([
    supabase
      .from("event_registrations")
      .select("athlete_id, level, declared_weight_kg, weight_class_id, status, organizer_notes, snapshot, created_at, athletes(full_name, birth_date, sex)")
      .eq("event_id", ev.id)
      .order("created_at"),
    supabase
      .from("weight_classes")
      .select("id, name, min_kg, max_kg, sex")
      .eq("modality_id", ev.modality_id)
      .eq("ruleset", ev.weight_ruleset)
      .order("sort_order")
      .returns<WeightClass[]>(),
  ]);

  const ids = (regs ?? []).map((r) => r.athlete_id as string);
  const { data: privs } = ids.length
    ? await supabase
        .from("athlete_private")
        .select("athlete_id, emergency_contact_name, emergency_contact_phone, guardian_name, guardian_phone")
        .in("athlete_id", ids)
    : { data: [] };
  const priv = new Map((privs ?? []).map((p) => [p.athlete_id as string, p]));

  const header = [
    "Status", "Nome", "Apelido", "Idade", "Sexo", "Equipe", "Cidade", "Nível", "Cartel (V-D-E)",
    "Peso declarado (kg)", "Categoria", "Contato emergência", "Telefone emergência", "Responsável",
    "Telefone responsável", "Observação", "Inscrito em", "Passaporte",
  ];

  const rows = (regs ?? []).map((r) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const snap = (r.snapshot ?? {}) as any;
    const a = r.athletes as unknown as { full_name: string; birth_date: string; sex: "M" | "F" } | null;
    const rec = (snap.cartel ?? []).find((c: { nivel: string }) => c.nivel === r.level);
    const wc =
      (classes ?? []).find((c) => c.id === r.weight_class_id) ??
      suggestWeightClass(Number(r.declared_weight_kg), classes ?? [], a?.sex);
    const p = priv.get(r.athlete_id as string);
    return [
      STATUS_LABEL[r.status as RegistrationStatus],
      a?.full_name ?? snap.atleta?.nome,
      snap.atleta?.apelido,
      a?.birth_date ? ageFrom(a.birth_date) : "",
      a?.sex,
      snap.atleta?.equipe,
      [snap.atleta?.cidade, snap.atleta?.uf].filter(Boolean).join("/"),
      r.level,
      rec ? `${rec.v}-${rec.d}-${rec.e}` : "0-0-0",
      String(r.declared_weight_kg).replace(".", ","),
      wc?.name,
      p?.emergency_contact_name,
      p?.emergency_contact_phone,
      p?.guardian_name,
      p?.guardian_phone,
      r.organizer_notes,
      new Date(r.created_at as string).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }),
      passportUrl(r.athlete_id as string),
    ];
  });

  // ";" e BOM UTF-8: o Excel em português abre com acentos e colunas certas
  const cell = (v: unknown) => {
    const s = v == null ? "" : String(v);
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; // evita fórmulas injetadas
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const csv = "﻿" + [header, ...rows].map((row) => row.map(cell).join(";")).join("\r\n");

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="inscritos-${ev.slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
