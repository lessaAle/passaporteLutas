-- =====================================================================
-- Lado do organizador: regras de inscrição garantidas no banco.
--
--  * requirements do evento (jsonb), formato:
--      { "idade_minima": 16, "idade_maxima": 40,
--        "niveis": ["amador", "semipro"], "vagas": 40,
--        "observacoes": "Levar atestado médico na pesagem" }
--  * inscrição só dentro da janela do evento, respeitando idade/nível/vagas
--  * o snapshot (foto do passaporte no momento da inscrição) é montado
--    PELO BANCO — o atleta não consegue forjar cartel ou dados
--  * atleta só pode cancelar ou reativar; quem aprova/recusa é o organizador
-- =====================================================================

-- ---------------------------------------------------------------------
-- Ajuste: promover alguém a organizador pelo SQL Editor do Supabase.
-- No SQL Editor não há usuário logado (auth.uid() é null), então liberamos.
-- ---------------------------------------------------------------------
create or replace function public.guard_role_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and coalesce(auth.role(), '') <> 'service_role'
     and not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    new.role := old.role;  -- ignora tentativa de autopromoção
  end if;
  return new;
end $$;

-- Organizador precisa ver a página do evento mesmo sem ser dono de atleta
create index if not exists events_organizer_idx on public.events (organizer_id, event_date desc);

-- ---------------------------------------------------------------------
-- Snapshot do passaporte (montado no banco)
-- ---------------------------------------------------------------------
create or replace function public.build_athlete_snapshot(p_athlete uuid, p_modality text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'gerado_em', now(),
    'atleta', jsonb_build_object(
      'nome', a.full_name,
      'apelido', a.nickname,
      'nascimento', a.birth_date,
      'sexo', a.sex,
      'cidade', a.city,
      'uf', a.state,
      'equipe', a.team,
      'treinador', a.coach,
      'base', a.stance,
      'altura_cm', a.height_cm,
      'envergadura_cm', a.reach_cm,
      'peso_atual_kg', a.current_weight_kg,
      'foto', a.photo_face_path
    ),
    'modalidade', (
      select jsonb_build_object('nivel', m.level, 'treina_desde', m.training_since, 'graduacao', m.grade_id)
      from public.athlete_modalities m
      where m.athlete_id = a.id and m.modality_id = p_modality
    ),
    'cartel', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nivel', r.level, 'v', r.wins, 'd', r.losses, 'e', r.draws,
        'sr', r.no_contests, 'verificadas', r.verified_fights, 'total', r.total_fights))
      from public.athlete_records r
      where r.athlete_id = a.id and r.modality_id = p_modality
    ), '[]'::jsonb)
  )
  from public.athletes a
  where a.id = p_athlete;
$$;

-- ---------------------------------------------------------------------
-- Validação da inscrição (usada no insert e na reativação)
-- ---------------------------------------------------------------------
create or replace function public.validate_registration_row(r public.event_registrations)
returns public.event_registrations language plpgsql security definer set search_path = public as $$
declare
  ev    public.events;
  ath   public.athletes;
  req   jsonb;
  age   int;
  taken int;
begin
  select * into ev  from public.events   where id = r.event_id;
  select * into ath from public.athletes where id = r.athlete_id;
  req := coalesce(ev.requirements, '{}'::jsonb);

  if ev.event_date < current_date then
    raise exception 'Este evento já aconteceu.' using errcode = 'P0001';
  end if;
  if ev.registration_opens is not null and now() < ev.registration_opens then
    raise exception 'As inscrições ainda não abriram.' using errcode = 'P0001';
  end if;
  if ev.registration_closes is not null and now() > ev.registration_closes then
    raise exception 'As inscrições estão encerradas.' using errcode = 'P0001';
  end if;

  age := extract(year from age(ev.event_date, ath.birth_date));
  if req ? 'idade_minima' and age < (req ->> 'idade_minima')::int then
    raise exception 'Idade mínima para este evento: % anos.', req ->> 'idade_minima' using errcode = 'P0001';
  end if;
  if req ? 'idade_maxima' and age > (req ->> 'idade_maxima')::int then
    raise exception 'Idade máxima para este evento: % anos.', req ->> 'idade_maxima' using errcode = 'P0001';
  end if;
  if req ? 'niveis' and jsonb_array_length(req -> 'niveis') > 0
     and not (req -> 'niveis') ? r.level::text then
    raise exception 'Este evento não aceita o nível %.', r.level using errcode = 'P0001';
  end if;
  if req ? 'vagas' then
    select count(*) into taken from public.event_registrations
     where event_id = r.event_id and status in ('pendente', 'aprovada') and id <> r.id;
    if taken >= (req ->> 'vagas')::int then
      raise exception 'As vagas deste evento estão esgotadas.' using errcode = 'P0001';
    end if;
  end if;

  if r.weight_class_id is not null and not exists (
      select 1 from public.weight_classes w
       where w.id = r.weight_class_id and w.modality_id = ev.modality_id) then
    raise exception 'Categoria de peso inválida para este evento.' using errcode = 'P0001';
  end if;

  r.snapshot := public.build_athlete_snapshot(r.athlete_id, ev.modality_id);
  r.consent_share_at := now();
  r.status := 'pendente';
  r.organizer_notes := null;
  return r;
end $$;

create or replace function public.validate_registration()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  return public.validate_registration_row(new);
end $$;

create trigger registrations_validate_insert
  before insert on public.event_registrations
  for each row execute function public.validate_registration();

-- ---------------------------------------------------------------------
-- Quem pode mudar o quê numa inscrição
-- ---------------------------------------------------------------------
create or replace function public.guard_registration_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- ninguém troca o evento ou o atleta de uma inscrição
  new.event_id   := old.event_id;
  new.athlete_id := old.athlete_id;

  if auth.uid() is null or public.organizes_event(old.event_id) then
    -- organizador: decide status, categoria e observações; não mexe no snapshot
    new.snapshot := old.snapshot;
    new.consent_share_at := old.consent_share_at;
    return new;
  end if;

  -- atleta
  if old.status = 'recusada' then
    raise exception 'Inscrição recusada pelo organizador.' using errcode = 'P0001';
  end if;

  if new.status = 'cancelada' then
    new.level := old.level;
    new.declared_weight_kg := old.declared_weight_kg;
    new.weight_class_id := old.weight_class_id;
    new.snapshot := old.snapshot;
    new.organizer_notes := old.organizer_notes;
    new.consent_share_at := old.consent_share_at;
    return new;
  end if;

  if new.status = 'pendente' and old.status = 'cancelada' then
    -- reativação: passa pelas mesmas regras de uma inscrição nova
    return public.validate_registration_row(new);
  end if;

  raise exception 'Alteração não permitida.' using errcode = 'P0001';
end $$;

create trigger registrations_guard_update
  before update on public.event_registrations
  for each row execute function public.guard_registration_update();

-- As duas policies de update de inscrição ficam mais simples:
-- o trigger acima é quem decide o que cada um pode mudar.
drop policy if exists "inscricao atleta cancela" on public.event_registrations;
create policy "inscricao atleta atualiza" on public.event_registrations
  for update using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id));

-- Insert do atleta: o trigger força status 'pendente' e monta o snapshot
drop policy if exists "inscricao atleta cria" on public.event_registrations;
create policy "inscricao atleta cria" on public.event_registrations
  for insert with check (public.owns_athlete(athlete_id));

-- ---------------------------------------------------------------------
-- Contagem pública de inscritos (para mostrar vagas restantes no evento)
-- ---------------------------------------------------------------------
create or replace function public.event_registration_count(p_event uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.event_registrations
   where event_id = p_event and status in ('pendente', 'aprovada');
$$;
