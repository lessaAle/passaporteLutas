import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import QRCode from "qrcode";
import { getPassport, passportUrl, type Passport } from "@/lib/passport";
import { LEVEL_LABEL, STANCE_LABEL, VERIFICATION_LABEL, ageFrom, experienceFrom, formatRecord } from "@/lib/domain";

export const runtime = "nodejs";

/**
 * GET /p/{id}/pdf — gera o PDF do passaporte na hora.
 * O PDF é um espelho: o QR code aponta para a página online, que é a fonte da verdade.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPassport(id);
  if (!p) return new Response("Passaporte não encontrado", { status: 404 });

  const url = passportUrl(p.athlete.id);
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 300 });
  const buffer = await renderToBuffer(<PassportPdf p={p} qr={qr} url={url} />);

  const filename = `passaporte-${slugify(p.athlete.full_name)}.pdf`;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

const RED = "#d4161d";
const s = StyleSheet.create({
  page: { padding: 32, fontSize: 10, fontFamily: "Helvetica", color: "#111" },
  header: { flexDirection: "row", borderBottomWidth: 4, borderBottomColor: RED, paddingBottom: 14, marginBottom: 14 },
  photo: { width: 96, height: 120, objectFit: "cover", marginRight: 16, backgroundColor: "#ddd" },
  kicker: { fontSize: 8, letterSpacing: 2, color: "#666", textTransform: "uppercase" },
  name: { fontSize: 20, fontFamily: "Helvetica-Bold", textTransform: "uppercase", marginTop: 4 },
  nick: { fontSize: 12, color: "#9a7a12", fontFamily: "Helvetica-Oblique", marginTop: 2 },
  meta: { color: "#555", marginTop: 6 },
  h2: { fontSize: 8, letterSpacing: 2, color: "#666", textTransform: "uppercase", marginTop: 14, marginBottom: 6 },
  row: { flexDirection: "row", flexWrap: "wrap" },
  box: { borderWidth: 1, borderColor: "#ddd", padding: 8, marginRight: 8, marginBottom: 8, minWidth: 110 },
  boxLabel: { fontSize: 7, color: "#666", textTransform: "uppercase" },
  boxValue: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 2 },
  record: { fontSize: 22, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#eee", paddingVertical: 4 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8, color: "#666" },
  footer: { position: "absolute", bottom: 28, left: 32, right: 32, flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "#ddd", paddingTop: 10 },
  qr: { width: 72, height: 72, marginRight: 12 },
  small: { fontSize: 8, color: "#555" },
});

const COLS = [70, 60, 140, 150, 100];
const RESULT = { vitoria: "Vitória", derrota: "Derrota", empate: "Empate", sem_resultado: "Sem resultado" } as const;

function PassportPdf({ p, qr, url }: { p: Passport; qr: string; url: string }) {
  const a = p.athlete;
  return (
    <Document title={`Passaporte de Luta — ${a.full_name}`} author="Passaporte de Luta">
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          {p.photoFaceUrl ? <Image style={s.photo} src={p.photoFaceUrl} /> : <View style={s.photo} />}
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Text style={s.kicker}>Passaporte de Luta</Text>
            <Text style={s.name}>{a.full_name}</Text>
            {a.nickname ? <Text style={s.nick}>“{a.nickname}”</Text> : null}
            <Text style={s.meta}>
              {ageFrom(a.birth_date)} anos
              {a.city ? ` · ${a.city}${a.state ? `/${a.state}` : ""}` : ""}
              {a.team ? ` · ${a.team}` : ""}
              {a.coach ? ` · Treinador: ${a.coach}` : ""}
            </Text>
          </View>
        </View>

        <Text style={s.h2}>Cartel</Text>
        <View style={s.row}>
          {p.records.length === 0 ? (
            <Text style={s.small}>Nenhuma luta registrada.</Text>
          ) : (
            p.records.map((r) => (
              <View style={s.box} key={`${r.modality_id}-${r.level}`}>
                <Text style={s.boxLabel}>
                  {modalityName(p, r.modality_id)} · {LEVEL_LABEL[r.level]}
                </Text>
                <Text style={s.record}>{formatRecord(r)}</Text>
                <Text style={s.small}>
                  {r.verified_fights}/{r.total_fights} verificadas
                </Text>
              </View>
            ))
          )}
        </View>

        <Text style={s.h2}>Experiência e ficha</Text>
        <View style={s.row}>
          {p.modalities.map((m) => (
            <Box
              key={m.modality_id}
              label={modalityName(p, m.modality_id)}
              value={`${LEVEL_LABEL[m.level]}${m.training_since ? ` · ${experienceFrom(m.training_since)}` : ""}`}
            />
          ))}
          {a.current_weight_kg ? <Box label="Peso atual" value={`${a.current_weight_kg} kg`} /> : null}
          {a.height_cm ? <Box label="Altura" value={`${a.height_cm} cm`} /> : null}
          {a.reach_cm ? <Box label="Envergadura" value={`${a.reach_cm} cm`} /> : null}
          {a.stance ? <Box label="Base" value={STANCE_LABEL[a.stance]} /> : null}
        </View>

        {p.recentFights.length > 0 && (
          <>
            <Text style={s.h2}>Últimas lutas</Text>
            <View style={s.tr}>
              {["Data", "Resultado", "Adversário", "Evento", "Verificação"].map((h, i) => (
                <Text key={h} style={[s.th, { width: COLS[i] }]}>
                  {h}
                </Text>
              ))}
            </View>
            {p.recentFights.map((f) => (
              <View style={s.tr} key={f.id}>
                <Text style={{ width: COLS[0] }}>{new Date(f.fight_date + "T00:00:00").toLocaleDateString("pt-BR")}</Text>
                <Text style={{ width: COLS[1] }}>{RESULT[f.result]}</Text>
                <Text style={{ width: COLS[2] }}>{f.opponent_name ?? "—"}</Text>
                <Text style={{ width: COLS[3] }}>{f.event_name ?? "—"}</Text>
                <Text style={{ width: COLS[4] }}>{VERIFICATION_LABEL[f.verification]}</Text>
              </View>
            ))}
          </>
        )}

        <View style={s.footer} fixed>
          <Image style={s.qr} src={qr} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>Confira a autenticidade online</Text>
            <Text style={s.small}>{url}</Text>
            <Text style={s.small}>
              Emitido em {new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}. Este PDF é uma cópia; a
              versão válida é a do link.
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.box}>
      <Text style={s.boxLabel}>{label}</Text>
      <Text style={s.boxValue}>{value}</Text>
    </View>
  );
}

function modalityName(p: Passport, id: string) {
  return p.modalities.find((m) => m.modality_id === id)?.modalities?.name ?? id;
}

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
