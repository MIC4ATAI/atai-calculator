-- Panel właściciela organizacji: ochrona ostatniego właściciela, dziennik dostępu, lista członków.

-- ---------------------------------------------------------------------------
-- Organizacja nie może zostać bez właściciela
-- ---------------------------------------------------------------------------
-- Obowiązuje każdego (także operatora, service role i SQL poza aplikacją). Blokada wiersza organizacji
-- serializuje równoległe zmiany: dwie osoby nie usuną sobie nawzajem roli w tym samym momencie. FOR NO KEY UPDATE
-- nie blokuje zapisów, które tylko wskazują organizację kluczem obcym (np. nowych sesji).
create function private.protect_last_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner' or new.org_id <> old.org_id) then
    perform 1 from public.organizations o where o.id = old.org_id for no key update;
    -- Brak wiersza = usuwana jest cała organizacja (kaskada), więc nie ma czego chronić.
    if found and not exists (
      select 1 from public.memberships m
      where m.org_id = old.org_id and m.role = 'owner' and m.id <> old.id
    ) then
      raise exception 'Organizacja musi mieć co najmniej jednego właściciela' using errcode = 'AT010';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger memberships_protect_last_owner
  before update or delete on public.memberships
  for each row execute function private.protect_last_owner();

-- ---------------------------------------------------------------------------
-- Dziennik dostępu: kto, komu, kiedy i co zmienił. Tylko dopisywanie; wpisy tworzy wyłącznie trigger.
-- ---------------------------------------------------------------------------
-- Celowo bez kluczy obcych: wpis ma przeżyć usunięcie organizacji lub konta, a tabela tylko do dopisywania
-- nie pozwala na kaskadę. Bez adresów e-mail i nazwisk (tylko identyfikatory).
create table public.access_events (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  user_id uuid not null,  -- czyj dostęp się zmienił
  actor_id uuid,          -- kto zmienił; null = poza aplikacją (SQL, service role)
  action text not null check (action in ('member_added', 'role_changed', 'member_removed')),
  old_role text,
  new_role text,
  created_at timestamptz not null default now()
);
create index access_events_org_created_idx on public.access_events (org_id, created_at);

create function private.log_membership_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'UPDATE' and new.org_id = old.org_id and new.user_id = old.user_id then
    if new.role is distinct from old.role then
      insert into public.access_events (org_id, user_id, actor_id, action, old_role, new_role)
      values (new.org_id, new.user_id, v_actor, 'role_changed', old.role, new.role);
    end if;
    return null;
  end if;
  -- Zmiana organizacji lub osoby w istniejącym wierszu to w praktyce odebranie i nadanie dostępu.
  if tg_op in ('UPDATE', 'DELETE') then
    insert into public.access_events (org_id, user_id, actor_id, action, old_role)
    values (old.org_id, old.user_id, v_actor, 'member_removed', old.role);
  end if;
  if tg_op in ('UPDATE', 'INSERT') then
    insert into public.access_events (org_id, user_id, actor_id, action, new_role)
    values (new.org_id, new.user_id, v_actor, 'member_added', new.role);
  end if;
  return null;
end $$;

create trigger memberships_log_change
  after insert or update or delete on public.memberships
  for each row execute function private.log_membership_change();

create trigger access_events_append_only
  before update or delete on public.access_events
  for each row execute function private.forbid_mutation();
create trigger access_events_no_truncate
  before truncate on public.access_events
  for each statement execute function private.forbid_mutation();

grant select on public.access_events to authenticated;
alter table public.access_events enable row level security;

create policy access_events_select on public.access_events for select to authenticated
  using (private.is_org_owner(org_id));

-- ---------------------------------------------------------------------------
-- Lista członków dla właściciela (adresy e-mail są w auth.users, niedostępnym dla klienta)
-- ---------------------------------------------------------------------------
create function public.list_org_members(p_org_id uuid)
returns table (membership_id uuid, user_id uuid, email text, full_name text, role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_org_owner(p_org_id) then
    raise exception 'Listę członków widzi tylko właściciel organizacji' using errcode = '42501';
  end if;
  return query
    select m.id, m.user_id, u.email::text, p.full_name, m.role, m.created_at
    from public.memberships m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.user_id = m.user_id
    where m.org_id = p_org_id
    order by m.created_at, u.email;
end $$;

-- Dla Edge Function dodającej członka (API administracyjne Auth nie wyszukuje po adresie). Tylko serwer:
-- z przeglądarki nie można sprawdzać, czy dany adres ma konto.
create function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
  where lower(u.email) = lower(btrim(p_email)) and not u.is_sso_user
  limit 1
$$;

revoke execute on function public.list_org_members(uuid) from public, anon;
grant execute on function public.list_org_members(uuid) to authenticated;
revoke execute on function public.find_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.find_user_id_by_email(text) to service_role;

revoke execute on all functions in schema private from public, anon;
