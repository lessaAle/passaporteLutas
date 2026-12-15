import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="container">
      <h1>Seu cartel, sua história, um link só.</h1>
      <p className="meta">
        Crie seu passaporte de luta uma vez e use em todos os eventos — sem mandar foto e cartel pelo WhatsApp a cada
        inscrição. Começando pelo muay thai.
      </p>
      <ul>
        <li>Cartel separado por nível: amador, semipro e pro.</li>
        <li>Lutas confirmadas pelo evento ganham selo de verificação.</li>
        <li>Compartilhe o link no WhatsApp ou baixe o PDF com QR code.</li>
        <li>Organizadores recebem as inscrições já padronizadas, com filtros por nível e categoria.</li>
        <li>Seus dados privados só aparecem para o organizador do evento em que você se inscrever.</li>
      </ul>
      <div className="actions">
        {user ? (
          <Link className="btn" href="/painel">
            Meu painel
          </Link>
        ) : (
          <Link className="btn" href="/entrar?next=/cadastro">
            Criar meu passaporte
          </Link>
        )}
        <Link className="btn secondary" href="/organizador">
          Sou organizador
        </Link>
      </div>
    </main>
  );
}
