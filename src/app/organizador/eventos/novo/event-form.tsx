"use client";

import { useActionState } from "react";
import { createEvent, type EventFormState } from "../../actions";

const initial: EventFormState = { errors: {} };

const RULESET_LABEL: Record<string, string> = {
  pro_libras: "Profissional (limites em libras)",
};

export default function EventForm({ rulesets }: { rulesets: string[] }) {
  const [state, action, pending] = useActionState(createEvent, initial);
  const v = (n: string) => (typeof state.values?.[n] === "string" ? (state.values[n] as string) : undefined);
  const lvl = (n: string) => (state.values ? (state.values.niveis as string[]).includes(n) : n === "amador");
  const err = (n: string) => (state.errors[n] ? <span className="field-error">{state.errors[n]}</span> : null);

  return (
    <form action={action} className="form">
      {state.errors._ && <p className="error">{state.errors._}</p>}
      <input type="hidden" name="modality_id" value="muay_thai" />

      <fieldset>
        <legend>Evento</legend>
        <label>
          Nome do evento *
          <input name="name" defaultValue={v("name")} required placeholder="Ex.: Copa Floripa de Muay Thai" />
          {err("name")}
        </label>
        <div className="row">
          <label>
            Data *
            <input type="date" name="event_date" defaultValue={v("event_date")} required />
            {err("event_date")}
          </label>
          <label>
            Cidade
            <input name="city" defaultValue={v("city")} />
            {err("city")}
          </label>
          <label className="uf">
            UF
            <input name="state" defaultValue={v("state")} maxLength={2} />
            {err("state")}
          </label>
        </div>
        <label>
          Local
          <input name="venue" defaultValue={v("venue")} placeholder="Ginásio, endereço" />
        </label>
      </fieldset>

      <fieldset>
        <legend>Inscrições</legend>
        <div className="row">
          <label>
            Abrem em
            <input type="datetime-local" name="registration_opens" defaultValue={v("registration_opens")} />
            <span className="meta">Vazio = abre agora</span>
          </label>
          <label>
            Fecham em
            <input type="datetime-local" name="registration_closes" defaultValue={v("registration_closes")} />
            {err("registration_closes")}
            <span className="meta">Horário de Brasília. Vazio = até a véspera do evento</span>
          </label>
        </div>
        <div className="row">
          <label>
            Vagas
            <input type="number" name="vagas" defaultValue={v("vagas")} min={1} inputMode="numeric" />
            {err("vagas")}
          </label>
          <label>
            Idade mínima
            <input type="number" name="idade_minima" defaultValue={v("idade_minima")} min={5} max={80} inputMode="numeric" />
            {err("idade_minima")}
          </label>
          <label>
            Idade máxima
            <input type="number" name="idade_maxima" defaultValue={v("idade_maxima")} min={5} max={80} inputMode="numeric" />
            {err("idade_maxima")}
          </label>
        </div>
        <div>
          <span>Níveis aceitos *</span>
          <div className="row checks">
            <label className="check">
              <input type="checkbox" name="niveis" value="amador" defaultChecked={lvl("amador")} /> Amador
            </label>
            <label className="check">
              <input type="checkbox" name="niveis" value="semipro" defaultChecked={lvl("semipro")} /> Semipro
            </label>
            <label className="check">
              <input type="checkbox" name="niveis" value="pro" defaultChecked={lvl("pro")} /> Profissional
            </label>
          </div>
          {err("niveis")}
        </div>
        <label>
          Categorias de peso
          <select name="weight_ruleset" defaultValue={v("weight_ruleset") ?? rulesets[0]}>
            {rulesets.map((r) => (
              <option key={r} value={r}>
                {RULESET_LABEL[r] ?? r}
              </option>
            ))}
          </select>
        </label>
        <label>
          Observações para os atletas
          <textarea name="observacoes" defaultValue={v("observacoes")} rows={3} placeholder="Ex.: pesagem na véspera às 18h; levar atestado médico." />
          {err("observacoes")}
        </label>
      </fieldset>

      <button className="btn" disabled={pending}>
        {pending ? "Criando..." : "Criar evento"}
      </button>
    </form>
  );
}
