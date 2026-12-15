"use client";

import { useActionState, useState } from "react";
import { LEVEL_LABEL, type FightLevel } from "@/lib/domain";
import { suggestWeightClass, type WeightClass } from "@/lib/events";
import { registerForEvent, type RegisterState } from "./actions";

const initial: RegisterState = { ok: false, errors: {} };

export default function RegisterForm({
  eventId,
  levels,
  defaultLevel,
  defaultWeight,
  sex,
  classes,
}: {
  eventId: string;
  levels: FightLevel[];
  defaultLevel: FightLevel;
  defaultWeight: number | null;
  sex: "M" | "F";
  classes: WeightClass[];
}) {
  const [state, action, pending] = useActionState(registerForEvent, initial);
  const v = (n: string) => state.values?.[n];
  const [weight, setWeight] = useState(v("declared_weight_kg") ?? (defaultWeight ? String(defaultWeight) : ""));
  const [classId, setClassId] = useState<string | null>(null); // null = seguir a sugestão

  const suggested = weight ? suggestWeightClass(Number(weight.replace(",", ".")), classes, sex) : null;
  const effectiveClass = classId ?? suggested?.id ?? "";
  const err = (n: string) => (state.errors[n] ? <span className="field-error">{state.errors[n]}</span> : null);

  return (
    <form action={action} className="form">
      {state.errors._ && <p className="error">{state.errors._}</p>}
      <input type="hidden" name="event_id" value={eventId} />
      <div className="row">
        <label>
          Nível *
          <select name="level" defaultValue={v("level") ?? (levels.includes(defaultLevel) ? defaultLevel : levels[0])}>
            {levels.map((l) => (
              <option key={l} value={l}>
                {LEVEL_LABEL[l]}
              </option>
            ))}
          </select>
          {err("level")}
        </label>
        <label>
          Peso para a luta (kg) *
          <input
            name="declared_weight_kg"
            type="number"
            step="0.1"
            inputMode="decimal"
            required
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
          {err("declared_weight_kg")}
        </label>
      </div>
      {classes.length > 0 && (
        <label>
          Categoria
          <select name="weight_class_id" value={effectiveClass} onChange={(e) => setClassId(e.target.value)}>
            <option value="">Não sei / deixar o organizador definir</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.id === suggested?.id ? " (sugerida pelo peso)" : ""}
              </option>
            ))}
          </select>
          {err("weight_class_id")}
        </label>
      )}
      <label className="check">
        <input type="checkbox" name="consent_share" required />
        Autorizo o organizador deste evento a ver meus dados de contato de emergência e do responsável (se houver).
      </label>
      {err("consent_share")}
      <button className="btn" disabled={pending}>
        {pending ? "Enviando..." : "Confirmar inscrição"}
      </button>
    </form>
  );
}
