import PassportForm from "@/components/passport-form";

export default function Home() {
  return (
    <main className="container">
      <h1>Passaporte de Luta</h1>
      <p className="meta">
        Preencha seus dados, cartel e contatos de emergência e gere um PDF pronto para mandar na inscrição do evento.
      </p>
      <PassportForm />
    </main>
  );
}
