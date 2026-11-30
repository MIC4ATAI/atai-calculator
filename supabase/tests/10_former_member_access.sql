-- Utrata członkostwa odbiera dostęp do WŁASNYCH sesji i wszystkiego, co dziedziczy z nich widoczność
-- (snapshoty, dziennik, firmy, leady, dostawy, wizyty), zapisy, RPC i powiadomienia.
--   marek=...02 (owner MITAX, konsultant AT AI)  ola=...03 (konsultant MITAX)  admin MITAX=...04
--   wspolnik=...05 (owner AT AI)   MITAX=10..01  AT AI=10..02
begin;
create extension if not exists pgtap with schema extensions;

create schema tests;
grant usage on schema tests to service_role;
create function tests.login_as(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  set local role authenticated;
end $$;
create function tests.login_as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role service_role;
end $$;
grant execute on all functions in schema tests to public;

select plan(27);

-- Dane: s1 Ola/MITAX (pełny komplet), s2 Marek/AT AI, s3 Marek/MITAX.
insert into public.calc_sessions (id, org_id, consultant_id) values
  ('2a000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003'),
  ('2a000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002'),
  ('2a000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');

insert into public.companies (id, org_id, nip, name)
values ('3a000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '5260250274', 'Biuro Testowe');
update public.calc_sessions set company_id = '3a000000-0000-4000-8000-000000000001', revealed = true
  where id = '2a000000-0000-4000-8000-000000000001';

insert into public.calc_snapshots (id, org_id, session_id, inputs, params, result, mix, calc_version)
values ('4a000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '2a000000-0000-4000-8000-000000000001', '{}', '{}', '{}', '{}', '1.0.0');
insert into public.leads (id, org_id, session_id, consultant_id, company_id, snapshot_id, email)
values ('5a000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '2a000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003',
        '3a000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001', 'klient@firma.test');
insert into public.lead_deliveries (org_id, lead_id, status, provider)
values ('10000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001', 'sent', 'mailpit');

insert into public.session_visits (id, org_id, session_id)
values ('6a000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
        '2a000000-0000-4000-8000-000000000001');
insert into public.notification_outbox (org_id, session_id, consultant_id, visit_id, kind)
values ('10000000-0000-4000-8000-000000000001', '2a000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000003', '6a000000-0000-4000-8000-000000000001', 'client_returned');
update public.profiles set notify_channel = 'telegram', notify_target = '123456789'
  where user_id = '00000000-0000-4000-8000-000000000003';

-- Widoczne dla zalogowanej osoby wiersze związane z sesją s1.
create function pg_temp.visible() returns table (tabela text, n integer) language sql as $$
  select 'calc_sessions', count(*)::int from public.calc_sessions where id = '2a000000-0000-4000-8000-000000000001'
  union all select 'calc_snapshots', count(*)::int from public.calc_snapshots where session_id = '2a000000-0000-4000-8000-000000000001'
  union all select 'calc_events', least(count(*), 1)::int from public.calc_events where session_id = '2a000000-0000-4000-8000-000000000001'
  union all select 'companies', count(*)::int from public.companies where id = '3a000000-0000-4000-8000-000000000001'
  union all select 'leads', count(*)::int from public.leads where session_id = '2a000000-0000-4000-8000-000000000001'
  union all select 'lead_deliveries', count(*)::int from public.lead_deliveries where lead_id = '5a000000-0000-4000-8000-000000000001'
  union all select 'session_visits', count(*)::int from public.session_visits where session_id = '2a000000-0000-4000-8000-000000000001'
$$;
grant execute on function pg_temp.visible() to authenticated;

-- Kontrola pozytywna: członek widzi i zmienia swoją sesję --------------------
select tests.login_as('00000000-0000-4000-8000-000000000003'); -- Ola
select is(v.n, 1, 'członek widzi własne: ' || v.tabela) from pg_temp.visible() v;
select lives_ok(
  $$select public.patch_calc_session_inputs('2a000000-0000-4000-8000-000000000001', '{"kh":1}')$$,
  'członek zmienia dane własnej sesji przez RPC');

reset role; select tests.login_as_service();
select is(
  public.claim_notifications('2a000000-0000-4000-8000-000000000001') -> 0 ->> 'notify_target',
  '123456789', 'członek dostaje powiadomienie o swojej sesji');
reset role;
update public.notification_outbox set claimed_until = null
  where session_id = '2a000000-0000-4000-8000-000000000001';

-- Usunięcie z organizacji ----------------------------------------------------
delete from public.memberships
  where user_id = '00000000-0000-4000-8000-000000000003' and org_id = '10000000-0000-4000-8000-000000000001';

select tests.login_as('00000000-0000-4000-8000-000000000003'); -- Ola, już nie członek
select is(v.n, 0, 'były członek nie widzi: ' || v.tabela) from pg_temp.visible() v;
select results_eq(
  $$with u as (update public.calc_sessions set revealed = false where id = '2a000000-0000-4000-8000-000000000001' returning id)
    select count(*)::int from u$$,
  $$values (0)$$, 'były członek nie zmienia swojej dawnej sesji');
select throws_ok(
  $$select public.patch_calc_session_inputs('2a000000-0000-4000-8000-000000000001', '{"kh":2}')$$,
  '42501', null, 'były członek nie zmienia danych przez patch_calc_session_inputs');
select throws_ok(
  $$select public.create_calc_session('10000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'były członek nie zakłada nowej sesji');

reset role;
select is(
  (select revealed::text || ' ' || (inputs ->> 'kh') from public.calc_sessions
    where id = '2a000000-0000-4000-8000-000000000001'),
  'true 1', 'sesja nie zmieniła się po próbach byłego członka');

select tests.login_as_service();
create temp table claimed as
  select public.claim_notifications('2a000000-0000-4000-8000-000000000001') as batch;
select is((select jsonb_array_length(batch) from claimed), 1,
  'wpis byłego członka nadal jest odbierany z outboxu (żeby go zamknąć)');
select is((select batch -> 0 ->> 'notify_target' from claimed), null,
  'były członek nie ma adresata powiadomienia (dyspozytor pominie wpis)');
select is((select batch -> 0 ->> 'notify_channel' from claimed), null,
  'były członek nie ma kanału powiadomienia');

-- Organizacja nie traci danych po odejściu konsultanta ------------------------
reset role; select tests.login_as('00000000-0000-4000-8000-000000000004'); -- admin MITAX
select results_eq(
  $$select tabela from pg_temp.visible() where n <> 1$$,
  $$select ''::text where false$$,
  'admin nadal widzi komplet danych sesji byłego konsultanta');

-- Jedno konto, dwie organizacje: utrata jednej nie rusza drugiej --------------
reset role;
delete from public.memberships
  where user_id = '00000000-0000-4000-8000-000000000002' and org_id = '10000000-0000-4000-8000-000000000002';
select tests.login_as('00000000-0000-4000-8000-000000000002'); -- Marek, tylko MITAX
select is((select count(*)::int from public.calc_sessions where id = '2a000000-0000-4000-8000-000000000002'), 0,
  'po usunięciu z AT AI Marek nie widzi swojej sesji AT AI');
select results_eq(
  $$with u as (update public.calc_sessions set revealed = true where id = '2a000000-0000-4000-8000-000000000003' returning id)
    select count(*)::int from u$$,
  $$values (1)$$, 'Marek nadal zmienia swoją sesję w MITAX');

-- Przywrócenie członkostwa przywraca dostęp -----------------------------------
reset role;
insert into public.memberships (org_id, user_id, role)
values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'consultant');
select tests.login_as('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.leads where session_id = '2a000000-0000-4000-8000-000000000001'), 1,
  'po przywróceniu członkostwa konsultant znów widzi swojego leada');

select * from finish();
rollback;
