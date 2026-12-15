"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Login sem senha em 2 passos:
 *  1. o atleta informa o e-mail e recebe um código de 6 dígitos (e um link);
 *  2. digita o código aqui — ou clica no link no próprio celular.
 * O código evita o problema comum de o link abrir em outro navegador.
 */
export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    setLoading(false);
    if (error) {
      setError(
        error.status === 429
          ? "Muitas tentativas. Aguarde um minuto e tente de novo."
          : "Não foi possível enviar o código. Confira o e-mail.",
      );
      return;
    }
    setStep("code");
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "email",
    });
    setLoading(false);
    if (error) {
      setError("Código inválido ou expirado.");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  if (step === "email") {
    return (
      <form onSubmit={sendCode} className="form">
        <label>
          E-mail
          <input
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@email.com"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn" disabled={loading}>
          {loading ? "Enviando..." : "Receber código"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={verifyCode} className="form">
      <p>
        Enviamos um código para <strong>{email}</strong>. Digite abaixo ou toque no link do e-mail.
      </p>
      <label>
        Código
        <input
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6,8}"
          maxLength={8}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          placeholder="123456"
          className="code-input"
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={loading}>
        {loading ? "Verificando..." : "Entrar"}
      </button>
      <button type="button" className="link" onClick={() => setStep("email")}>
        Usar outro e-mail
      </button>
    </form>
  );
}
