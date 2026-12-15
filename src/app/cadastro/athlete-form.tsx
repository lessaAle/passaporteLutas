"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ageFrom } from "@/lib/domain";
import { preparePhoto, PHOTO_FORMATS, type PhotoKind } from "@/lib/image";
import { saveAthlete, setPhotos } from "./actions";

export interface AthleteDefaults {
  id: string;
  full_name: string;
  nickname: string | null;
  birth_date: string;
  sex: "M" | "F";
  city: string | null;
  state: string | null;
  team: string | null;
  coach: string | null;
  stance: string | null;
  height_cm: number | null;
  reach_cm: number | null;
  current_weight_kg: number | null;
  is_public: boolean;
  level: string;
  training_since: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  guardian_name: string;
  guardian_phone: string;
  photo_face_url: string | null;
  photo_body_url: string | null;
}

type Photo = { blob: Blob; preview: string } | null;

export default function AthleteForm({ defaults: d, next }: { defaults: AthleteDefaults | null; next: string | null }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [birth, setBirth] = useState(d?.birth_date ?? "");
  const [photos, setPhotosState] = useState<Record<PhotoKind, Photo>>({ face: null, body: null });

  const isMinor = birth ? ageFrom(birth) < 18 : false;

  async function onPhoto(kind: PhotoKind, file: File | undefined) {
    if (!file) return;
    setErrors((e) => ({ ...e, [`photo_${kind}`]: "" }));
    try {
      const blob = await preparePhoto(file, kind);
      setPhotosState((p) => {
        if (p[kind]) URL.revokeObjectURL(p[kind]!.preview);
        return { ...p, [kind]: { blob, preview: URL.createObjectURL(blob) } };
      });
    } catch (err) {
      setErrors((e) => ({ ...e, [`photo_${kind}`]: (err as Error).message }));
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!d?.photo_face_url && !photos.face) {
      setErrors({ photo_face: "A foto de rosto é obrigatória." });
      document.getElementById("photo_face")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSaving(true);
    setErrors({});
    setStatus("Salvando dados...");

    const result = await saveAthlete(new FormData(e.currentTarget));
    if (!result.ok) {
      setErrors(result.errors);
      setStatus(null);
      setSaving(false);
      const first = Object.keys(result.errors)[0];
      document.getElementsByName(first)[0]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    // Upload das fotos (direto do navegador para o Storage)
    const uploaded: { face?: string; body?: string } = {};
    const supabase = createClient();
    for (const kind of ["face", "body"] as const) {
      const photo = photos[kind];
      if (!photo) continue;
      setStatus(`Enviando ${kind === "face" ? "foto de rosto" : "foto de corpo"}...`);
      const ext = photo.blob.type === "image/webp" ? "webp" : "jpg";
      const path = `${result.athleteId}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("athlete-photos")
        .upload(path, photo.blob, { contentType: photo.blob.type, cacheControl: "31536000", upsert: false });
      if (error) {
        setErrors({ [`photo_${kind}`]: "Falha no envio da foto. Tente novamente." });
        setStatus(null);
        setSaving(false);
        return;
      }
      uploaded[kind] = path;
    }

    if (uploaded.face || uploaded.body) {
      const r = await setPhotos(result.athleteId, uploaded);
      if (!r.ok) {
        setErrors({ _: r.error ?? "Erro ao salvar as fotos." });
        setStatus(null);
        setSaving(false);
        return;
      }
    }

    setStatus("Pronto!");
    router.push(next ?? "/painel?salvo=1");
    router.refresh();
  }

  const err = (name: string) => (errors[name] ? <span className="field-error">{errors[name]}</span> : null);

  return (
    <form onSubmit={onSubmit} className="form" noValidate>
      {errors._ && <p className="error">{errors._}</p>}

      <fieldset>
        <legend>Fotos</legend>
        <p className="meta">
          Fundo neutro, boa luz. A foto de rosto aparece no passaporte e na prévia do WhatsApp. O recorte é feito
          automaticamente.
        </p>
        <div className="photo-row">
          {(["face", "body"] as const).map((kind) => {
            const preview = photos[kind]?.preview ?? (kind === "face" ? d?.photo_face_url : d?.photo_body_url);
            return (
              <label key={kind} className="photo-picker" id={`photo_${kind}`}>
                <span>
                  {PHOTO_FORMATS[kind].label}
                  {kind === "face" && " *"}
                </span>
                <span className={`photo-slot ${kind}`}>
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt="" />
                  ) : (
                    <span className="meta">Toque para escolher</span>
                  )}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => onPhoto(kind, e.target.files?.[0])}
                />
                {err(`photo_${kind}`)}
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend>Identificação</legend>
        <Field label="Nome completo *" name="full_name" defaultValue={d?.full_name} error={err("full_name")} autoComplete="name" />
        <Field label="Apelido de luta" name="nickname" defaultValue={d?.nickname} error={err("nickname")} />
        <div className="row">
          <label>
            Data de nascimento *
            <input type="date" name="birth_date" value={birth} onChange={(e) => setBirth(e.target.value)} required />
            {err("birth_date")}
          </label>
          <label>
            Sexo *
            <select name="sex" defaultValue={d?.sex ?? ""} required>
              <option value="" disabled>
                Selecione
              </option>
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </select>
            {err("sex")}
          </label>
        </div>
        <div className="row">
          <Field label="Cidade" name="city" defaultValue={d?.city} error={err("city")} />
          <Field label="UF" name="state" defaultValue={d?.state} error={err("state")} maxLength={2} className="uf" />
        </div>
      </fieldset>

      <fieldset>
        <legend>Equipe e experiência</legend>
        <div className="row">
          <Field label="Academia / equipe" name="team" defaultValue={d?.team} error={err("team")} />
          <Field label="Treinador" name="coach" defaultValue={d?.coach} error={err("coach")} />
        </div>
        <input type="hidden" name="modality_id" value="muay_thai" />
        <div className="row">
          <label>
            Nível no muay thai *
            <select name="level" defaultValue={d?.level ?? "amador"}>
              <option value="amador">Amador</option>
              <option value="semipro">Semiprofissional</option>
              <option value="pro">Profissional</option>
            </select>
            {err("level")}
          </label>
          <label>
            Treina desde
            <input type="date" name="training_since" defaultValue={d?.training_since ?? ""} />
            {err("training_since")}
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Ficha física</legend>
        <div className="row">
          <Field label="Peso atual (kg) *" name="current_weight_kg" type="number" step="0.1" inputMode="decimal" defaultValue={d?.current_weight_kg} error={err("current_weight_kg")} />
          <Field label="Altura (cm)" name="height_cm" type="number" inputMode="numeric" defaultValue={d?.height_cm} error={err("height_cm")} />
          <Field label="Envergadura (cm)" name="reach_cm" type="number" inputMode="numeric" defaultValue={d?.reach_cm} error={err("reach_cm")} />
        </div>
        <label>
          Base
          <select name="stance" defaultValue={d?.stance ?? ""}>
            <option value="">Não informar</option>
            <option value="ortodoxo">Ortodoxo</option>
            <option value="canhoto">Canhoto</option>
            <option value="troca_base">Troca de base</option>
          </select>
        </label>
      </fieldset>

      <fieldset>
        <legend>Dados privados</legend>
        <p className="meta">Não aparecem no passaporte público. Só o organizador de um evento em que você se inscrever pode ver.</p>
        <div className="row">
          <Field label="Contato de emergência *" name="emergency_contact_name" defaultValue={d?.emergency_contact_name} error={err("emergency_contact_name")} />
          <Field label="Telefone do contato *" name="emergency_contact_phone" type="tel" inputMode="tel" defaultValue={d?.emergency_contact_phone} error={err("emergency_contact_phone")} placeholder="(11) 99999-9999" />
        </div>
        {isMinor && (
          <div className="row highlight">
            <Field label="Nome do responsável legal *" name="guardian_name" defaultValue={d?.guardian_name} error={err("guardian_name")} />
            <Field label="Telefone do responsável *" name="guardian_phone" type="tel" inputMode="tel" defaultValue={d?.guardian_phone} error={err("guardian_phone")} />
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend>Privacidade</legend>
        <label className="check">
          <input type="checkbox" name="is_public" defaultChecked={d?.is_public ?? true} />
          Deixar meu passaporte visível para quem tiver o link
        </label>
        <label className="check">
          <input type="checkbox" name="consent_lgpd" required />
          Autorizo o uso dos meus dados para gerar o passaporte e para inscrições em eventos, conforme o termo de uso de
          dados. *
        </label>
        {err("consent_lgpd")}
      </fieldset>

      <button className="btn" disabled={saving}>
        {saving ? status ?? "Salvando..." : d ? "Salvar alterações" : "Criar passaporte"}
      </button>
    </form>
  );
}

function Field({
  label,
  error,
  defaultValue,
  className,
  ...props
}: {
  label: string;
  error: React.ReactNode;
  defaultValue?: string | number | null;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue">) {
  return (
    <label className={className}>
      {label}
      <input {...props} defaultValue={defaultValue ?? ""} />
      {error}
    </label>
  );
}
