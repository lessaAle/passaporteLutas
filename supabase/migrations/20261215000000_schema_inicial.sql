-- =====================================================================
-- Passaporte de Luta — schema inicial
--
-- Princípios:
--   1. O passaporte é do ATLETA (permanente); a inscrição é do EVENTO.
--   2. Tudo que varia por modalidade (níveis, métodos de vitória,
--      categorias de peso, graduações) mora em tabelas de configuração,
--      não em colunas fixas. Muay thai é só o primeiro seed.
--   3. Dados públicos (athletes) separados de dados privados/sensíveis
--      (athlete_private, athlete_documents) — LGPD + RLS.
--   4. Cartel com nível de verificação: autodeclarado < com prova < evento.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.fight_level as enum ('amador', 'semipro', 'pro');
create type public.fight_result as enum ('vitoria', 'derrota', 'empate', 'sem_resultado');
create type public.verification_status as enum ('autodeclarado', 'com_prova', 'confirmado_evento');
create type public.stance as enum ('ortodoxo', 'canhoto', 'troca_base');
create type public.registration_status as enum ('pendente', 'aprovada', 'recusada', 'cancelada');
create type public.bout_status as enum ('agendada', 'realizada', 'cancelada');
create type public.corner as enum ('vermelho', 'azul');
create type public.document_type as enum ('identidade', 'atestado_medico', 'exame', 'autorizacao_responsavel', 'outro');
create type public.user_role as enum ('atleta', 'organizador', 'admin');

-- ---------------------------------------------------------------------
-- Usuários (espelho de auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  phone       text,
  role        public.user_role not null default 'atleta',
  created_at  timestamptz not null default now()
);

-- Cria o profile automaticamente quando alguém se cadastra
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.phone);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Configuração por modalidade
-- ---------------------------------------------------------------------
create table public.modalities (
  id          text primary key,              -- 'muay_thai', 'mma', 'jiu_jitsu'...
  name        text not null,
  active      boolean not null default true,
  -- regras flexíveis: rounds padrão, equipamentos por nível, etc.
  config      jsonb not null default '{}'::jsonb
);

-- Métodos de vitória variam: muay thai tem KO/TKO/decisão;
-- jiu-jitsu tem finalização/pontos/vantagens; MMA tem tudo isso.
create table public.victory_methods (
  id            text not null,
  modality_id   text not null references public.modalities (id) on delete cascade,
  label         text not null,
  sort_order    int  not null default 0,
  primary key (modality_id, id)
);

-- Categorias de peso — por modalidade e opcionalmente por federação/regra.
create table public.weight_classes (
  id            uuid primary key default gen_random_uuid(),
  modality_id   text not null references public.modalities (id) on delete cascade,
  ruleset       text not null default 'padrao',   -- ex.: 'pro_estilo_wbc', 'cbmt', 'evento_x'
  name          text not null,
  min_kg        numeric(5,2),
  max_kg        numeric(5,2),                     -- null = sem limite (pesado)
  sex           text check (sex in ('M', 'F')),   -- null = ambos
  sort_order    int not null default 0
);

-- Graduações (kruang no muay thai, faixa no jiu-jitsu...)
create table public.grades (
  id            text not null,
  modality_id   text not null references public.modalities (id) on delete cascade,
  label         text not null,
  sort_order    int not null default 0,
  primary key (modality_id, id)
);

-- ---------------------------------------------------------------------
-- Atleta — parte PÚBLICA do passaporte
-- O id (uuid) é o identificador público: /p/{id}
-- ---------------------------------------------------------------------
create table public.athletes (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null unique references public.profiles (id) on delete cascade,
  full_name          text not null,
  nickname           text,
  birth_date         date not null,
  sex                text not null check (sex in ('M', 'F')),
  city               text,
  state              char(2),
  team               text,                 -- academia / equipe
  coach              text,
  stance             public.stance,
  height_cm          smallint check (height_cm between 100 and 250),
  reach_cm           smallint check (reach_cm between 100 and 260),
  current_weight_kg  numeric(5,2) check (current_weight_kg between 20 and 250),
  photo_face_path    text,                 -- storage: athlete-photos
  photo_body_path    text,
  is_public          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Experiência do atleta em cada modalidade
create table public.athlete_modalities (
  athlete_id        uuid not null references public.athletes (id) on delete cascade,
  modality_id       text not null references public.modalities (id),
  level             public.fight_level not null default 'amador',
  training_since    date,                   -- tempo de experiência = now() - training_since
  grade_id          text,
  primary key (athlete_id, modality_id),
  foreign key (modality_id, grade_id) references public.grades (modality_id, id)
);

-- ---------------------------------------------------------------------
-- Atleta — parte PRIVADA (dados pessoais/sensíveis — LGPD)
-- Visível só ao dono e a organizadores de eventos em que ele se inscreveu.
-- ---------------------------------------------------------------------
create table public.athlete_private (
  athlete_id                uuid primary key references public.athletes (id) on delete cascade,
  document_number           text,
  emergency_contact_name    text,
  emergency_contact_phone   text,
  guardian_name             text,          -- obrigatório para menores (validado no app)
  guardian_phone            text,
  guardian_document         text,
  medical_notes             text,
  consent_lgpd_at           timestamptz,   -- quando o atleta aceitou o termo
  consent_version           text
);

create table public.athlete_documents (
  id            uuid primary key default gen_random_uuid(),
  athlete_id    uuid not null references public.athletes (id) on delete cascade,
  type          public.document_type not null,
  storage_path  text not null,             -- storage: athlete-docs (privado)
  issued_at     date,
  expires_at    date,                      -- atestados/exames vencem
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Eventos e inscrições
-- ---------------------------------------------------------------------
create table public.events (
  id                    uuid primary key default gen_random_uuid(),
  organizer_id          uuid not null references public.profiles (id),
  name                  text not null,
  slug                  text not null unique,      -- link de inscrição: /e/{slug}
  modality_id           text not null references public.modalities (id),
  weight_ruleset        text not null default 'padrao',
  event_date            date not null,
  city                  text,
  state                 char(2),
  venue                 text,
  registration_opens    timestamptz,
  registration_closes   timestamptz,
  -- o que o evento exige: { "documentos": ["atestado_medico"], "idade_minima": 16, ... }
  requirements          jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now()
);

create table public.event_registrations (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete cascade,
  athlete_id          uuid not null references public.athletes (id) on delete cascade,
  level               public.fight_level not null,
  declared_weight_kg  numeric(5,2) not null,
  weight_class_id     uuid references public.weight_classes (id),
  status              public.registration_status not null default 'pendente',
  organizer_notes     text,
  -- "foto" do passaporte no momento da inscrição (cartel, peso, academia...)
  snapshot            jsonb not null default '{}'::jsonb,
  -- autoriza o organizador deste evento a ver os dados privados
  consent_share_at    timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  unique (event_id, athlete_id)
);

-- Lutas montadas pelo organizador (o "card")
create table public.bouts (
  id                    uuid primary key default gen_random_uuid(),
  event_id              uuid not null references public.events (id) on delete cascade,
  bout_order            smallint,
  red_registration_id   uuid not null references public.event_registrations (id),
  blue_registration_id  uuid not null references public.event_registrations (id),
  level                 public.fight_level not null,
  weight_class_id       uuid references public.weight_classes (id),
  scheduled_rounds      smallint not null default 3,
  round_minutes         numeric(3,1) not null default 3,
  status                public.bout_status not null default 'agendada',
  winner                public.corner,                 -- null = empate/sem resultado
  is_draw               boolean not null default false,
  is_no_contest         boolean not null default false,
  method_id             text,
  end_round             smallint,
  end_time              interval,
  check (red_registration_id <> blue_registration_id)
);

-- ---------------------------------------------------------------------
-- Cartel — uma linha por luta, do ponto de vista do atleta.
-- Pode vir de autodeclaração (sem bout_id) ou de um evento da plataforma
-- (com bout_id, gerado automaticamente e marcado como confirmado_evento).
-- ---------------------------------------------------------------------
create table public.record_entries (
  id                  uuid primary key default gen_random_uuid(),
  athlete_id          uuid not null references public.athletes (id) on delete cascade,
  modality_id         text not null references public.modalities (id),
  level               public.fight_level not null,
  fight_date          date not null,
  event_name          text,
  event_id            uuid references public.events (id),
  bout_id             uuid references public.bouts (id) on delete set null,
  opponent_name       text,
  opponent_athlete_id uuid references public.athletes (id),
  result              public.fight_result not null,
  method_id           text,
  end_round           smallint,
  proof_url           text,                 -- vídeo, post oficial, Tapology...
  verification        public.verification_status not null default 'autodeclarado',
  created_at          timestamptz not null default now(),
  foreign key (modality_id, method_id) references public.victory_methods (modality_id, id),
  unique (athlete_id, bout_id)
);

create index on public.record_entries (athlete_id, modality_id, level);
create index on public.event_registrations (event_id, status);
create index on public.weight_classes (modality_id, ruleset, sort_order);

-- Resumo do cartel (V-D-E) por modalidade e nível
create view public.athlete_records
with (security_invoker = true) as
select
  athlete_id,
  modality_id,
  level,
  count(*) filter (where result = 'vitoria')        as wins,
  count(*) filter (where result = 'derrota')        as losses,
  count(*) filter (where result = 'empate')         as draws,
  count(*) filter (where result = 'sem_resultado')  as no_contests,
  count(*) filter (where verification = 'confirmado_evento') as verified_fights,
  count(*)                                          as total_fights
from public.record_entries
group by athlete_id, modality_id, level;

-- ---------------------------------------------------------------------
-- Quando o organizador lança o resultado de uma luta, o cartel dos dois
-- atletas é atualizado sozinho (e marcado como confirmado pelo evento).
-- ---------------------------------------------------------------------
create function public.sync_bout_to_records()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ev        public.events;
  red_ath   uuid;
  blue_ath  uuid;
  red_res   public.fight_result;
  blue_res  public.fight_result;
begin
  if new.status <> 'realizada' then
    delete from public.record_entries where bout_id = new.id;
    return new;
  end if;

  select * into ev from public.events where id = new.event_id;
  select athlete_id into red_ath  from public.event_registrations where id = new.red_registration_id;
  select athlete_id into blue_ath from public.event_registrations where id = new.blue_registration_id;

  if new.is_no_contest then
    red_res := 'sem_resultado'; blue_res := 'sem_resultado';
  elsif new.is_draw then
    red_res := 'empate'; blue_res := 'empate';
  elsif new.winner = 'vermelho' then
    red_res := 'vitoria'; blue_res := 'derrota';
  elsif new.winner = 'azul' then
    red_res := 'derrota'; blue_res := 'vitoria';
  else
    return new; -- resultado ainda incompleto
  end if;

  insert into public.record_entries
    (athlete_id, modality_id, level, fight_date, event_name, event_id, bout_id,
     opponent_athlete_id, opponent_name, result, method_id, end_round, verification)
  values
    (red_ath, ev.modality_id, new.level, ev.event_date, ev.name, ev.id, new.id,
     blue_ath, (select full_name from public.athletes where id = blue_ath),
     red_res, new.method_id, new.end_round, 'confirmado_evento'),
    (blue_ath, ev.modality_id, new.level, ev.event_date, ev.name, ev.id, new.id,
     red_ath, (select full_name from public.athletes where id = red_ath),
     blue_res, new.method_id, new.end_round, 'confirmado_evento')
  on conflict (athlete_id, bout_id) do update set
    result       = excluded.result,
    method_id    = excluded.method_id,
    end_round    = excluded.end_round,
    level        = excluded.level,
    verification = 'confirmado_evento';

  return new;
end $$;

create trigger bouts_sync_records
  after insert or update on public.bouts
  for each row execute function public.sync_bout_to_records();

create function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger athletes_touch before update on public.athletes
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Segurança (Row Level Security)
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.modalities          enable row level security;
alter table public.victory_methods     enable row level security;
alter table public.weight_classes      enable row level security;
alter table public.grades              enable row level security;
alter table public.athletes            enable row level security;
alter table public.athlete_modalities  enable row level security;
alter table public.athlete_private     enable row level security;
alter table public.athlete_documents   enable row level security;
alter table public.events              enable row level security;
alter table public.event_registrations enable row level security;
alter table public.bouts               enable row level security;
alter table public.record_entries      enable row level security;

-- Helpers
create function public.owns_athlete(a uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.athletes where id = a and owner_id = auth.uid());
$$;

create function public.organizes_event(e uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events where id = e and organizer_id = auth.uid());
$$;

-- O organizador vê dados privados de quem se inscreveu no evento dele
create function public.organizer_can_see_athlete(a uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.event_registrations r
    join public.events e on e.id = r.event_id
    where r.athlete_id = a
      and e.organizer_id = auth.uid()
      and r.status <> 'cancelada'
  );
$$;

-- Perfis: cada um vê e edita o seu (o papel só muda por admin — ver trigger abaixo)
create policy "perfil le o proprio" on public.profiles
  for select using (id = auth.uid());
create policy "perfil edita o proprio" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

create function public.guard_role_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role'
     and not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    new.role := old.role;  -- ignora tentativa de autopromoção
  end if;
  return new;
end $$;

create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_role_change();

-- Configuração: leitura pública
create policy "leitura publica" on public.modalities      for select using (true);
create policy "leitura publica" on public.victory_methods for select using (true);
create policy "leitura publica" on public.weight_classes  for select using (true);
create policy "leitura publica" on public.grades          for select using (true);

-- Atletas: público se is_public; dono faz tudo; organizador vê inscritos
create policy "atleta publico" on public.athletes
  for select using (is_public or owner_id = auth.uid() or public.organizer_can_see_athlete(id));
create policy "atleta dono insere" on public.athletes
  for insert with check (owner_id = auth.uid());
create policy "atleta dono edita" on public.athletes
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "atleta dono apaga" on public.athletes
  for delete using (owner_id = auth.uid());

create policy "modalidades publicas" on public.athlete_modalities
  for select using (exists (select 1 from public.athletes a where a.id = athlete_id and (a.is_public or a.owner_id = auth.uid()))
                    or public.organizer_can_see_athlete(athlete_id));
create policy "modalidades dono" on public.athlete_modalities
  for all using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id));

-- Privado: dono + organizador do evento inscrito (somente leitura)
create policy "privado dono" on public.athlete_private
  for all using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id));
create policy "privado organizador" on public.athlete_private
  for select using (public.organizer_can_see_athlete(athlete_id));

create policy "docs dono" on public.athlete_documents
  for all using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id));
create policy "docs organizador" on public.athlete_documents
  for select using (public.organizer_can_see_athlete(athlete_id));

-- Cartel: público junto com o atleta; dono só mexe nas lutas autodeclaradas
create policy "cartel publico" on public.record_entries
  for select using (exists (select 1 from public.athletes a where a.id = athlete_id and (a.is_public or a.owner_id = auth.uid()))
                    or public.organizer_can_see_athlete(athlete_id));
create policy "cartel dono insere" on public.record_entries
  for insert with check (public.owns_athlete(athlete_id) and bout_id is null and verification <> 'confirmado_evento');
create policy "cartel dono edita" on public.record_entries
  for update using (public.owns_athlete(athlete_id) and bout_id is null)
  with check (public.owns_athlete(athlete_id) and bout_id is null and verification <> 'confirmado_evento');
create policy "cartel dono apaga" on public.record_entries
  for delete using (public.owns_athlete(athlete_id) and bout_id is null);

-- Eventos: leitura pública; organizador gerencia os seus
create policy "eventos publicos" on public.events for select using (true);
create policy "eventos organizador" on public.events
  for all using (organizer_id = auth.uid()) with check (
    organizer_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('organizador', 'admin'))
  );

-- Inscrições: atleta vê/cria/cancela as suas; organizador vê e decide as do evento
create policy "inscricao atleta le" on public.event_registrations
  for select using (public.owns_athlete(athlete_id) or public.organizes_event(event_id));
create policy "inscricao atleta cria" on public.event_registrations
  for insert with check (public.owns_athlete(athlete_id) and status = 'pendente');
create policy "inscricao organizador decide" on public.event_registrations
  for update using (public.organizes_event(event_id)) with check (public.organizes_event(event_id));
create policy "inscricao atleta cancela" on public.event_registrations
  for update using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id) and status in ('pendente', 'cancelada'));

-- Card de lutas: público; só o organizador edita
create policy "lutas publicas" on public.bouts for select using (true);
create policy "lutas organizador" on public.bouts
  for all using (public.organizes_event(event_id)) with check (public.organizes_event(event_id));

-- =====================================================================
-- Storage
--   athlete-photos: público (fotos do passaporte)
--   athlete-docs:   privado (documentos, atestados, exames)
-- Convenção de caminho: {athlete_id}/{arquivo}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('athlete-photos', 'athlete-photos', true,  5242880,  array['image/jpeg', 'image/png', 'image/webp']),
  ('athlete-docs',   'athlete-docs',   false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "fotos leitura publica" on storage.objects
  for select using (bucket_id = 'athlete-photos');
create policy "fotos dono escreve" on storage.objects
  for insert with check (bucket_id = 'athlete-photos' and public.owns_athlete(((storage.foldername(name))[1])::uuid));
create policy "fotos dono atualiza" on storage.objects
  for update using (bucket_id = 'athlete-photos' and public.owns_athlete(((storage.foldername(name))[1])::uuid));
create policy "fotos dono apaga" on storage.objects
  for delete using (bucket_id = 'athlete-photos' and public.owns_athlete(((storage.foldername(name))[1])::uuid));

create policy "docs dono le" on storage.objects
  for select using (bucket_id = 'athlete-docs' and (
    public.owns_athlete(((storage.foldername(name))[1])::uuid)
    or public.organizer_can_see_athlete(((storage.foldername(name))[1])::uuid)
  ));
create policy "docs dono escreve" on storage.objects
  for insert with check (bucket_id = 'athlete-docs' and public.owns_athlete(((storage.foldername(name))[1])::uuid));
create policy "docs dono apaga" on storage.objects
  for delete using (bucket_id = 'athlete-docs' and public.owns_athlete(((storage.foldername(name))[1])::uuid));
