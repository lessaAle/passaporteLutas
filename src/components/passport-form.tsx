"use client";

import { useEffect, useRef, useState } from "react";
import {
  EMPTY_PASSPORT,
  LEVEL_LABEL,
  METHODS,
  MODALITIES,
  RESULT_LABEL,
  ageFrom,
  recordOf,
  validate,
  type Fight,
  type FightLevel,
  type PassportData,
} from "@/lib/domain";
import { PHOTO_FORMATS, preparePhoto, type PhotoKind } from "@/lib/image";
import { POSTER_FORMATS, type PosterFormat } from "@/lib/poster";

const STORAGE_KEY = "passaporte-lutador:v1";

/** Rascunho salvo só neste aparelho (localStorage). */
function loadDraft(): PassportData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...EMPTY_PASSPORT, ...JSON.parse(raw) };
  } catch {
    /* navegador sem storage: segue vazio */
  }
  return EMPTY_PASSPORT;
}

export default function PassportForm() {
  const [d, setD] = useState<PassportData>(EMPTY_PASSPORT);
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pdf, setPdf] = useState<{ url: string; file: File } | null>(null);
  const [posterFormat, setPosterFormat] = useState<PosterFormat>("story");
  const [poster, setPoster] = useState<{ url: string; file: File } | null>(null);
  const [posterError, setPosterError] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // carrega o rascunho depois de montar (evita divergência com o HTML do servidor)
  useEffect(() => {
    setD(loadDraft());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
      /* cheio ou bloqueado: ignora */
    }
  }, [d, loaded]);

  const set = <K extends keyof PassportData>(k: K, v: PassportData[K]) => {
    setD((prev) => ({ ...prev, [k]: v }));
    if (errors[k as string]) setErrors((e) => ({ ...e, [k]: "" }));
    if (pdf) setPdf(null); // dados mudaram: o PDF antigo fica desatualizado
    if (poster) setPoster(null);
  };
  const bind = (k: keyof PassportData) => ({
    name: k,
    value: d[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      set(k, e.target.value as never),
  });
  const err = (k: string) => (errors[k] ? <span className="field-error">{errors[k]}</span> : null);

  const age = ageFrom(d.birthDate);
  const isMinor = age != null && age < 18;
  const rec = recordOf(d);

  async function onPhoto(kind: PhotoKind, file?: File) {
    if (!file) return;
    const key = kind === "face" ? "photoFace" : "photoBody";
    try {
      setBusy("Processando foto...");
      set(key, await preparePhoto(file, kind));
      setErrors((e) => ({ ...e, [key]: "" }));
    } catch (e) {
      setErrors((prev) => ({ ...prev, [key]: (e as Error).message }));
    } finally {
      setBusy(null);
    }
  }

  // ----- lutas -----
  const addFight = () =>
    set("fights", [
      ...d.fights,
      { id: crypto.randomUUID(), date: "", event: "", opponent: "", result: "", method: "", round: "" },
    ]);
  const updateFight = (id: string, patch: Partial<Fight>) =>
    set(
      "fights",
      d.fights.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    );
  const removeFight = (id: string) =>
    set(
      "fights",
      d.fights.filter((f) => f.id !== id),
    );

  // ----- PDF -----
  async function generate(e: React.FormEvent) {
    e.preventDefault();
    const v = validate(d);
    setErrors(v);
    if (Object.keys(v).length) {
      document.getElementsByName(Object.keys(v)[0])[0]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy("Gerando PDF...");
    try {
      // carrega o gerador só quando precisa (deixa a página leve)
      const [{ pdf: render }, { PassportPdf, pdfFileName }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/lib/passport-pdf"),
      ]);
      const sorted = { ...d, fights: [...d.fights].sort((a, b) => (b.date || "").localeCompare(a.date || "")) };
      const blob = await render(<PassportPdf d={sorted} />).toBlob();
      const file = new File([blob], pdfFileName(d), { type: "application/pdf" });
      if (pdf) URL.revokeObjectURL(pdf.url);
      setPdf({ url: URL.createObjectURL(blob), file });
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    } catch (err) {
      console.error(err);
      setErrors({ _: "Não foi possível gerar o PDF. Tente novamente." });
    } finally {
      setBusy(null);
    }
  }

  async function share(item: { url: string; file: File } | null) {
    if (!item) return;
    const data = { files: [item.file], title: "Passaporte de Luta" };
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
      } catch {
        /* usuário cancelou */
      }
    } else {
      window.open(item.url, "_blank");
    }
  }

  // ----- arte para redes sociais -----
  async function generatePoster(format: PosterFormat = posterFormat) {
    setPosterError(null);
    if (d.fullName.trim().length < 3) {
      setPosterError("Preencha o nome completo para gerar a arte.");
      return;
    }
    if (!d.photoBody && !d.photoFace) {
      setPosterError("Adicione a foto de corpo inteiro (lá em cima, em Fotos) para gerar a arte.");
      document.getElementById("photoBody")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy("Gerando arte...");
    try {
      const { drawPoster, posterFileName } = await import("@/lib/poster");
      const blob = await drawPoster(d, format);
      if (poster) URL.revokeObjectURL(poster.url);
      setPoster({ url: URL.createObjectURL(blob), file: new File([blob], posterFileName(d, format), { type: "image/png" }) });
    } catch (e) {
      console.error(e);
      setPosterError("Não foi possível gerar a arte. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  function clearAll() {
    if (!confirm("Apagar todos os dados preenchidos neste aparelho?")) return;
    setD(EMPTY_PASSPORT);
    setErrors({});
    setPdf(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }

  const canShareFiles = typeof navigator !== "undefined" && "canShare" in navigator;

  return (
    <form onSubmit={generate} className="form" noValidate>
      {/* FOTOS */}
      <fieldset>
        <legend>Fotos</legend>
        <p className="meta">Fundo neutro e boa luz. O recorte é automático.</p>
        <div className="photo-row">
          {(["face", "body"] as const).map((kind) => {
            const key = kind === "face" ? "photoFace" : "photoBody";
            return (
              <label key={kind} className="photo-picker" id={key}>
                <span>{PHOTO_FORMATS[kind].label}</span>
                <span className={`photo-slot ${kind}`}>
                  {d[key] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d[key]} alt="" />
                  ) : (
                    <span className="meta">Toque para escolher</span>
                  )}
                </span>
                <input type="file" accept="image/*" hidden onChange={(e) => onPhoto(kind, e.target.files?.[0])} />
                {d[key] && (
                  <button type="button" className="link" onClick={() => set(key, "")}>
                    Remover
                  </button>
                )}
                {err(key)}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* IDENTIFICAÇÃO */}
      <fieldset>
        <legend>Identificação</legend>
        <label>
          Nome completo *
          <input {...bind("fullName")} autoComplete="name" />
          {err("fullName")}
        </label>
        <label>
          Apelido de luta
          <input {...bind("nickname")} />
        </label>
        <div className="row">
          <label>
            Data de nascimento *
            <input type="date" {...bind("birthDate")} />
            {age != null && age >= 0 && <span className="meta">{age} anos</span>}
            {err("birthDate")}
          </label>
          <label>
            Sexo *
            <select {...bind("sex")}>
              <option value="">Selecione</option>
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </select>
            {err("sex")}
          </label>
        </div>
        <div className="row">
          <label>
            RG ou CPF
            <input {...bind("document")} />
          </label>
          <label>
            Telefone
            <input type="tel" inputMode="tel" {...bind("phone")} placeholder="(00) 00000-0000" />
          </label>
        </div>
        <div className="row">
          <label>
            Cidade
            <input {...bind("city")} />
          </label>
          <label className="uf">
            UF
            <input {...bind("state")} maxLength={2} />
          </label>
        </div>
      </fieldset>

      {/* EQUIPE E EXPERIÊNCIA */}
      <fieldset>
        <legend>Equipe e experiência</legend>
        <div className="row">
          <label>
            Academia / equipe
            <input {...bind("team")} />
          </label>
          <label>
            Treinador
            <input {...bind("coach")} />
          </label>
          <label>
            Telefone do treinador
            <input type="tel" inputMode="tel" {...bind("coachPhone")} />
          </label>
        </div>
        <div className="row">
          <label>
            Modalidade
            <select {...bind("modality")}>
              {MODALITIES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Nível
            <select {...bind("level")}>
              {(Object.keys(LEVEL_LABEL) as FightLevel[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row">
          <label>
            Treina desde
            <input type="date" {...bind("trainingSince")} />
          </label>
          <label>
            Graduação
            <input {...bind("grade")} placeholder="Ex.: prajied azul, faixa roxa" />
          </label>
        </div>
      </fieldset>

      {/* FÍSICO */}
      <fieldset>
        <legend>Ficha física</legend>
        <div className="row">
          <label>
            Peso (kg) *
            <input type="number" step="0.1" inputMode="decimal" {...bind("weightKg")} />
            {err("weightKg")}
          </label>
          <label>
            Altura (cm)
            <input type="number" inputMode="numeric" {...bind("heightCm")} />
          </label>
          <label>
            Envergadura (cm)
            <input type="number" inputMode="numeric" {...bind("reachCm")} />
          </label>
        </div>
        <div className="row">
          <label>
            Base
            <select {...bind("stance")}>
              <option value="">Não informar</option>
              <option value="ortodoxo">Ortodoxo</option>
              <option value="canhoto">Canhoto</option>
              <option value="troca_base">Troca de base</option>
            </select>
          </label>
          <label>
            Categoria
            <input {...bind("weightClass")} placeholder="Ex.: Leve (-61 kg)" />
          </label>
        </div>
      </fieldset>

      {/* CARTEL */}
      <fieldset>
        <legend>
          Cartel: {rec.wins}-{rec.losses}-{rec.draws}
        </legend>
        {d.fights.length === 0 ? (
          <>
            <p className="meta">Digite o cartel ou adicione as lutas uma a uma (aí ele é contado sozinho).</p>
            <div className="row">
              <label>
                Vitórias
                <input type="number" min={0} inputMode="numeric" {...bind("wins")} />
              </label>
              <label>
                Derrotas
                <input type="number" min={0} inputMode="numeric" {...bind("losses")} />
              </label>
              <label>
                Empates
                <input type="number" min={0} inputMode="numeric" {...bind("draws")} />
              </label>
            </div>
          </>
        ) : (
          <p className="meta">O cartel é contado pelas lutas abaixo.</p>
        )}

        {d.fights.map((f, i) => (
          <div key={f.id} className="fight">
            <div className="fight-head">
              <strong>Luta {i + 1}</strong>
              <button type="button" className="link danger" onClick={() => removeFight(f.id)}>
                Remover
              </button>
            </div>
            <div className="row">
              <label>
                Data
                <input type="date" value={f.date} onChange={(e) => updateFight(f.id, { date: e.target.value })} />
              </label>
              <label>
                Resultado
                <select
                  value={f.result}
                  onChange={(e) => updateFight(f.id, { result: e.target.value as Fight["result"] })}
                >
                  <option value="">—</option>
                  {Object.entries(RESULT_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="row">
              <label>
                Evento
                <input value={f.event} onChange={(e) => updateFight(f.id, { event: e.target.value })} />
              </label>
              <label>
                Adversário
                <input value={f.opponent} onChange={(e) => updateFight(f.id, { opponent: e.target.value })} />
              </label>
            </div>
            <div className="row">
              <label>
                Método
                <input
                  list="methods"
                  value={f.method}
                  onChange={(e) => updateFight(f.id, { method: e.target.value })}
                />
              </label>
              <label className="uf">
                Round
                <input
                  inputMode="numeric"
                  value={f.round}
                  onChange={(e) => updateFight(f.id, { round: e.target.value })}
                />
              </label>
            </div>
          </div>
        ))}
        <datalist id="methods">
          {(METHODS[d.modality] ?? []).map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <button type="button" className="btn secondary" onClick={addFight}>
          + Adicionar luta
        </button>
      </fieldset>

      {/* EMERGÊNCIA E SAÚDE */}
      <fieldset className="emergency-fs">
        <legend>Emergência e saúde</legend>
        <div className="row">
          <label>
            Contato de emergência *
            <input {...bind("emergencyName")} />
            {err("emergencyName")}
          </label>
          <label>
            Parentesco
            <input {...bind("emergencyRelation")} placeholder="Ex.: mãe, esposa" />
          </label>
          <label>
            Telefone *
            <input type="tel" inputMode="tel" {...bind("emergencyPhone")} placeholder="(00) 00000-0000" />
            {err("emergencyPhone")}
          </label>
        </div>
        <div className="row">
          <label>
            Tipo sanguíneo
            <select {...bind("bloodType")}>
              <option value="">Não sei</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Plano de saúde
            <input {...bind("healthPlan")} placeholder="Nome e número da carteirinha" />
          </label>
        </div>
        <label>
          Alergias
          <input {...bind("allergies")} placeholder="Medicamentos, alimentos..." />
        </label>
        <label>
          Medicamentos em uso
          <input {...bind("medications")} />
        </label>
        <label>
          Condições de saúde / observações
          <textarea rows={2} {...bind("medicalNotes")} placeholder="Ex.: asma, cirurgias recentes, lesões" />
        </label>
      </fieldset>

      {/* RESPONSÁVEL */}
      {(isMinor || d.guardianName) && (
        <fieldset className="highlight-fs">
          <legend>Responsável legal{isMinor ? " (obrigatório para menores)" : ""}</legend>
          <div className="row">
            <label>
              Nome {isMinor && "*"}
              <input {...bind("guardianName")} />
              {err("guardianName")}
            </label>
            <label>
              Telefone {isMinor && "*"}
              <input type="tel" inputMode="tel" {...bind("guardianPhone")} />
              {err("guardianPhone")}
            </label>
            <label>
              RG ou CPF
              <input {...bind("guardianDocument")} />
            </label>
          </div>
        </fieldset>
      )}

      {errors._ && <p className="error">{errors._}</p>}
      {Object.values(errors).some(Boolean) && !errors._ && (
        <p className="error">Confira os campos marcados em vermelho.</p>
      )}

      <div className="actions sticky">
        <button className="btn" disabled={!!busy}>
          {busy ?? "Gerar PDF"}
        </button>
        <button type="button" className="link" onClick={clearAll}>
          Limpar tudo
        </button>
      </div>

      {pdf && (
        <div className="card result" ref={resultRef}>
          <h2>PDF pronto ✓</h2>
          <div className="actions">
            <a className="btn" href={pdf.url} download={pdf.file.name}>
              Baixar PDF
            </a>
            {canShareFiles && (
              <button type="button" className="btn secondary" onClick={() => share(pdf)}>
                Enviar (WhatsApp…)
              </button>
            )}
            <a className="btn secondary" href={pdf.url} target="_blank" rel="noopener">
              Abrir
            </a>
          </div>
        </div>
      )}

      <section className="card poster-card">
        <h2>Arte para Instagram e WhatsApp</h2>
        <p className="meta">
          Usa a foto de corpo inteiro, o nome, a equipe, o cartel e a ficha.
          {!d.photoBody && d.photoFace && " Sem foto de corpo inteiro, usamos a de rosto."}
        </p>
        <div className="chips">
          {(Object.keys(POSTER_FORMATS) as PosterFormat[]).map((f) => (
            <button
              key={f}
              type="button"
              className={`chip ${posterFormat === f ? "active" : ""}`}
              onClick={() => {
                setPosterFormat(f);
                if (poster) generatePoster(f);
              }}
            >
              {POSTER_FORMATS[f].label}
            </button>
          ))}
        </div>
        {posterError && <p className="error">{posterError}</p>}
        {poster && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={`poster-preview ${posterFormat}`} src={poster.url} alt="Prévia da arte" />
        )}
        <div className="actions">
          <button type="button" className="btn" disabled={!!busy} onClick={() => generatePoster()}>
            {poster ? "Gerar de novo" : "Gerar arte"}
          </button>
          {poster && (
            <>
              <a className="btn secondary" href={poster.url} download={poster.file.name}>
                Baixar imagem
              </a>
              {canShareFiles && (
                <button type="button" className="btn secondary" onClick={() => share(poster)}>
                  Enviar
                </button>
              )}
            </>
          )}
        </div>
      </section>

      <p className="meta privacy">
        🔒 Seus dados ficam só neste aparelho: nada é enviado para servidor. O rascunho fica salvo aqui para você
        atualizar e gerar de novo depois.
      </p>
    </form>
  );
}
