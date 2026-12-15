"use client";

import { useActionState, useEffect, useRef } from "react";
import { addRecord, type RecordFormState } from "./actions";

const initial: RecordFormState = { ok: false, errors: {}, nonce: 0 };

export default function RecordForm({
  methods,
  defaultLevel,
}: {
  methods: { id: string; label: string }[];
  defaultLevel: string;
}) {
  const [state, action, pending] = useActionState(addRecord, initial);
  const formRef = useRef<HTMLFormElement>(null);

  // limpa o formulário depois de salvar
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  const v = (n: string) => state.values?.[n];
  const err = (n: string) => (state.errors[n] ? <span className="field-error">{state.errors[n]}</span> : null);

  return (
    <form ref={formRef} action={action} className="form compact">
      {state.errors._ && <p className="error">{state.errors._}</p>}
      {state.ok && <p className="success">Luta adicionada!</p>}
      <input type="hidden" name="modality_id" value="muay_thai" />
      <div className="row">
        <label>
          Data *
          <input type="date" name="fight_date" defaultValue={v("fight_date")} required />
          {err("fight_date")}
        </label>
        <label>
          Nível *
          <select name="level" defaultValue={v("level") ?? defaultLevel}>
            <option value="amador">Amador</option>
            <option value="semipro">Semipro</option>
            <option value="pro">Pro</option>
          </select>
        </label>
        <label>
          Resultado *
          <select name="result" defaultValue={v("result") ?? ""} required>
            <option value="" disabled>
              Selecione
            </option>
            <option value="vitoria">Vitória</option>
            <option value="derrota">Derrota</option>
            <option value="empate">Empate</option>
            <option value="sem_resultado">Sem resultado</option>
          </select>
          {err("result")}
        </label>
      </div>
      <div className="row">
        <label>
          Adversário *
          <input name="opponent_name" defaultValue={v("opponent_name")} required />
          {err("opponent_name")}
        </label>
        <label>
          Evento *
          <input name="event_name" defaultValue={v("event_name")} required />
          {err("event_name")}
        </label>
      </div>
      <div className="row">
        <label>
          Método
          <select name="method_id" defaultValue={v("method_id") ?? ""}>
            <option value="">Não informar</option>
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Round
          <input name="end_round" defaultValue={v("end_round")} type="number" min={1} max={12} inputMode="numeric" />
          {err("end_round")}
        </label>
      </div>
      <label>
        Link de prova (vídeo, post oficial, Tapology...)
        <input name="proof_url" defaultValue={v("proof_url")} type="url" placeholder="https://" />
        {err("proof_url")}
      </label>
      <button className="btn" disabled={pending}>
        {pending ? "Salvando..." : "Adicionar luta"}
      </button>
    </form>
  );
}
