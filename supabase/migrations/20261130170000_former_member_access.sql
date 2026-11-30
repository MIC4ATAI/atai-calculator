-- Utrata członkostwa odbiera dostęp do własnych sesji.
--
-- Dotąd polityki calc_sessions i patch_calc_session_inputs() przepuszczały autora sesji bez sprawdzenia, czy nadal
-- należy do organizacji. Osoba usunięta z memberships (z działającym kontem) zachowywała więc dostęp do swoich sesji
-- i wszystkiego, co dziedziczy z nich widoczność: snapshotów, dziennika, firm, leadów, dostaw i wizyt. Dostawała też
-- powiadomienia o klientach. Właściciel i admin nadal widzą wszystkie sesje organizacji.

-- Tabele podrzędne i companies filtrują przez podzapytanie na calc_sessions, więc obejmuje je ta sama zmiana.
alter policy calc_sessions_select on public.calc_sessions
  using (
    private.is_org_admin(org_id)
    or (consultant_id = (select auth.uid()) and private.is_org_member(org_id))
  );

alter policy calc_sessions_update on public.calc_sessions
  using (consultant_id = (select auth.uid()) and private.is_org_member(org_id))
  with check (consultant_id = (select auth.uid()) and private.is_org_member(org_id));

-- SECURITY DEFINER omija RLS, więc warunek członkostwa musi być także tutaj.
create or replace function public.patch_calc_session_inputs(p_session_id uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Wymagane logowanie' using errcode = '42501';
  end if;

  update public.calc_sessions s
  set inputs = s.inputs || private.filter_inputs(p_patch)
  where s.id = p_session_id
    and s.consultant_id = (select auth.uid())
    and private.is_org_member(s.org_id)
    and s.status <> 'archived';

  if not found then
    raise exception 'Brak dostępu do sesji' using errcode = '42501';
  end if;
end $$;

-- Powiadomienia: autor, który nie należy już do organizacji, nie ma adresata. Wpis jest nadal przejmowany,
-- a dyspozytor zamyka go jako „skipped” (brak adresata), więc nie zalega w outboxie.
create or replace function public.claim_notifications(p_session_id uuid default null, p_limit integer default 20)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
begin
  with picked as (
    select o.id
    from public.notification_outbox o
    where o.status = 'pending'
      and o.attempts < 5
      and (o.claimed_until is null or o.claimed_until < now())
      and (p_session_id is null or o.session_id = p_session_id)
    order by o.created_at, o.id
    limit least(greatest(p_limit, 1), 100)
    for update skip locked
  ),
  claimed as (
    update public.notification_outbox o
    set attempts = o.attempts + 1, claimed_until = now() + interval '60 seconds'
    from picked
    where o.id = picked.id
    returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'kind', c.kind,
    'new_visit', c.new_visit,
    'created_at', c.created_at,
    'session_id', c.session_id,
    'organization', org.name,
    'consultant_name', prof.full_name,
    'notify_channel', case when m.user_id is not null then prof.notify_channel end,
    'notify_target', case when m.user_id is not null then prof.notify_target end,
    'changed_fields', case when c.kind = 'client_changed' then (
      select count(distinct e.field)::int from public.calc_events e
      join public.session_visits v on v.id = c.visit_id
      where e.session_id = c.session_id and e.actor = 'guest' and e.created_at >= v.started_at
        and e.field not in ('company_id')
    ) end
  ) order by c.id), '[]'::jsonb)
  into v_result
  from claimed c
  join public.organizations org on org.id = c.org_id
  left join public.profiles prof on prof.user_id = c.consultant_id
  left join public.memberships m on m.org_id = c.org_id and m.user_id = c.consultant_id;

  return v_result;
end $$;
