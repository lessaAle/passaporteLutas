import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  LEVEL_LABEL,
  RESULT_LABEL,
  STANCE_LABEL,
  ageFrom,
  experienceFrom,
  formatDateBR,
  recordOf,
  type PassportData,
} from "@/lib/domain";

const RED = "#c8102e";
const s = StyleSheet.create({
  page: { padding: 28, paddingBottom: 40, fontSize: 9.5, fontFamily: "Helvetica", color: "#111" },
  header: { flexDirection: "row", borderBottomWidth: 4, borderBottomColor: RED, paddingBottom: 12, marginBottom: 10 },
  photo: { width: 100, height: 125, objectFit: "cover", marginRight: 14, backgroundColor: "#e5e5e5" },
  photoBody: { width: 70, height: 105, objectFit: "cover", marginLeft: 10, backgroundColor: "#e5e5e5" },
  kicker: { fontSize: 7.5, letterSpacing: 2, color: "#666", textTransform: "uppercase" },
  name: { fontSize: 19, fontFamily: "Helvetica-Bold", textTransform: "uppercase", marginTop: 3 },
  nick: { fontSize: 11, color: "#8a6a00", fontFamily: "Helvetica-Oblique", marginTop: 1 },
  meta: { color: "#444", marginTop: 3 },
  recordBox: { alignItems: "flex-end", justifyContent: "center", marginLeft: 10 },
  record: { fontSize: 30, fontFamily: "Helvetica-Bold" },
  recordLabel: { fontSize: 7, color: "#666", textTransform: "uppercase", letterSpacing: 1 },
  h2: { fontSize: 7.5, letterSpacing: 2, color: "#666", textTransform: "uppercase", marginTop: 10, marginBottom: 5, fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", flexWrap: "wrap" },
  box: { borderWidth: 1, borderColor: "#ddd", paddingVertical: 5, paddingHorizontal: 7, marginRight: 6, marginBottom: 6, minWidth: 82 },
  boxLabel: { fontSize: 6.5, color: "#666", textTransform: "uppercase" },
  boxValue: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 1 },
  emergency: { borderWidth: 2, borderColor: RED, padding: 9, marginTop: 4 },
  emergencyTitle: { color: RED, fontFamily: "Helvetica-Bold", fontSize: 10, marginBottom: 5, textTransform: "uppercase", letterSpacing: 1 },
  line: { flexDirection: "row", marginBottom: 2.5 },
  lineLabel: { width: 140, color: "#555" },
  lineValue: { flex: 1, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#eee", paddingVertical: 3 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 7, color: "#666", textTransform: "uppercase" },
  footer: { position: "absolute", bottom: 18, left: 28, right: 28, borderTopWidth: 1, borderTopColor: "#ddd", paddingTop: 5, fontSize: 7, color: "#777", flexDirection: "row", justifyContent: "space-between" },
});

const COLS = [58, 138, 118, 60, 128, 37];

export function PassportPdf({ d }: { d: PassportData }) {
  const age = ageFrom(d.birthDate);
  const rec = recordOf(d);
  const exp = experienceFrom(d.trainingSince);
  const fights = d.fights.filter((f) => f.date || f.opponent || f.event || f.result);
  const isMinor = age != null && age < 18;
  const place = [d.city, d.state.toUpperCase()].filter(Boolean).join("/");
  const health = [
    ["Tipo sanguíneo", d.bloodType],
    ["Alergias", d.allergies],
    ["Medicamentos em uso", d.medications],
    ["Condições de saúde", d.medicalNotes],
    ["Plano de saúde", d.healthPlan],
  ].filter(([, v]) => v.trim());

  return (
    <Document title={`Passaporte de Luta - ${d.fullName}`} author={d.fullName} creator="Passaporte de Luta">
      <Page size="A4" style={s.page}>
        {/* Cabeçalho */}
        <View style={s.header}>
          {d.photoFace ? <Image style={s.photo} src={d.photoFace} /> : <View style={s.photo} />}
          <View style={{ flex: 1, justifyContent: "center" }}>
            <Text style={s.kicker}>Passaporte de Luta · {d.modality}</Text>
            <Text style={s.name}>{d.fullName}</Text>
            {d.nickname ? <Text style={s.nick}>“{d.nickname}”</Text> : null}
            <Text style={s.meta}>
              {age != null ? `${age} anos` : ""}
              {d.birthDate ? ` (${formatDateBR(d.birthDate)})` : ""}
              {d.sex ? ` · ${d.sex === "M" ? "Masculino" : "Feminino"}` : ""}
              {place ? ` · ${place}` : ""}
            </Text>
            <Text style={s.meta}>
              {[d.team && `Equipe: ${d.team}`, d.coach && `Treinador: ${d.coach}${d.coachPhone ? ` · tel. ${d.coachPhone}` : ""}`]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            {d.document || d.phone ? (
              <Text style={s.meta}>{[d.document && `Documento: ${d.document}`, d.phone && `Telefone: ${d.phone}`].filter(Boolean).join(" · ")}</Text>
            ) : null}
          </View>
          <View style={s.recordBox}>
            <Text style={s.recordLabel}>Cartel {LEVEL_LABEL[d.level]}</Text>
            <Text style={s.record}>
              {rec.wins}-{rec.losses}-{rec.draws}
            </Text>
            <Text style={s.recordLabel}>V - D - E</Text>
          </View>
          {d.photoBody ? <Image style={s.photoBody} src={d.photoBody} /> : null}
        </View>

        {/* Ficha */}
        <Text style={s.h2}>Ficha</Text>
        <View style={s.row}>
          <Box label="Nível" value={LEVEL_LABEL[d.level]} />
          {exp ? <Box label="Tempo de treino" value={exp} /> : null}
          {d.grade ? <Box label="Graduação" value={d.grade} /> : null}
          {d.weightKg ? <Box label="Peso" value={`${d.weightKg.replace(".", ",")} kg`} /> : null}
          {d.weightClass ? <Box label="Categoria" value={d.weightClass} /> : null}
          {d.heightCm ? <Box label="Altura" value={`${d.heightCm} cm`} /> : null}
          {d.reachCm ? <Box label="Envergadura" value={`${d.reachCm} cm`} /> : null}
          {d.stance ? <Box label="Base" value={STANCE_LABEL[d.stance]} /> : null}
        </View>

        {/* Emergência e saúde */}
        <View style={s.emergency} wrap={false}>
          <Text style={s.emergencyTitle}>Em caso de emergência</Text>
          <Line label="Contato" value={`${d.emergencyName}${d.emergencyRelation ? ` (${d.emergencyRelation})` : ""}`} />
          <Line label="Telefone" value={d.emergencyPhone} />
          {health.map(([label, value]) => (
            <Line key={label} label={label} value={value} />
          ))}
          {isMinor || d.guardianName ? (
            <>
              <Line label="Responsável legal" value={d.guardianName} />
              <Line label="Telefone do responsável" value={d.guardianPhone} />
              {d.guardianDocument ? <Line label="Documento do responsável" value={d.guardianDocument} /> : null}
            </>
          ) : null}
        </View>

        {/* Lutas */}
        {fights.length > 0 && (
          <>
            <Text style={s.h2}>Histórico de lutas ({fights.length})</Text>
            <View style={s.tr} fixed>
              {["Data", "Evento", "Adversário", "Resultado", "Método", "Round"].map((h, i) => (
                <Text key={h} style={[s.th, { width: COLS[i] }]}>
                  {h}
                </Text>
              ))}
            </View>
            {fights.map((f) => (
              <View style={s.tr} key={f.id} wrap={false}>
                <Text style={{ width: COLS[0] }}>{formatDateBR(f.date)}</Text>
                <Text style={{ width: COLS[1] }}>{f.event}</Text>
                <Text style={{ width: COLS[2] }}>{f.opponent}</Text>
                <Text
                  style={{
                    width: COLS[3],
                    fontFamily: "Helvetica-Bold",
                    color: f.result === "vitoria" ? "#15803d" : f.result === "derrota" ? RED : "#111",
                  }}
                >
                  {f.result ? RESULT_LABEL[f.result] : ""}
                </Text>
                <Text style={{ width: COLS[4] }}>{f.method}</Text>
                <Text style={{ width: COLS[5] }}>{f.round}</Text>
              </View>
            ))}
          </>
        )}

        <View style={s.footer} fixed>
          <Text>Informações declaradas pelo atleta. Emitido em {new Date().toLocaleDateString("pt-BR")}.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber}/${totalPages}`} />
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

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.line}>
      <Text style={s.lineLabel}>{label}:</Text>
      <Text style={s.lineValue}>{value || "—"}</Text>
    </View>
  );
}

export function pdfFileName(d: PassportData) {
  const slug = d.fullName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `passaporte-${slug || "lutador"}.pdf`;
}
