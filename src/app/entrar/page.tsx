import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";
import LoginForm from "./login-form";

export const metadata = { title: "Entrar" };

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; erro?: string }>;
}) {
  const { next, erro } = await searchParams;
  const dest = safeNext(next);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(dest);

  return (
    <main className="container narrow">
      <h1>Entrar</h1>
      <p className="meta">Sem senha: você recebe um código de acesso por e-mail.</p>
      {erro === "link" && <p className="error">O link expirou ou já foi usado. Peça um novo código.</p>}
      <LoginForm next={dest} />
    </main>
  );
}
