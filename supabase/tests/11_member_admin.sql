-- Panel właściciela: ochrona ostatniego właściciela, dziennik dostępu, lista członków z adresami e-mail.
--   operator=...01  marek=...02 (owner MITAX, konsultant AT AI)  ola=...03 (konsultant MITAX)
--   admin MITAX=...04  wspolnik=...05 (owner AT AI)  jan=...06 (konsultant AT AI)
--   MITAX=10..01  AT AI=10..02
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
create function tests.login_as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
end $$;
create function tests.login_as_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role service_role;
end $$;
create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;
grant execute on all functions in schema tests to public;

select plan(39);

-- Dziennik może już zawierać wpisy (seed); porównujemy tylko to, co powstanie w tym teście.
create temp table mark as select coalesce(max(id), 0) as id from public.access_events;
grant select on mark to authenticated;

-- Ostatni właściciel ---------------------------------------------------------
select tests.login_as('00000000-0000-4000-8000-000000000002'); -- Marek, jedyny owner MITAX
select throws_ok(
  $$delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'AT010', null, 'jedyny właściciel nie usuwa siebie');
select throws_ok(
  $$update public.memberships set role = 'admin' where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'AT010', null, 'jedyny właściciel nie degraduje siebie');
select lives_ok(
  $$update public.memberships set role = 'owner' where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'zapis tej samej roli właściciela przechodzi');

reset role; select tests.login_as('00000000-0000-4000-8000-000000000001'); -- operator
select throws_ok(
  $$delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'AT010', null, 'operator też nie usuwa ostatniego właściciela');
reset role; select tests.logout();
select throws_ok(
  $$delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'AT010', null, 'SQL poza aplikacją też nie usuwa ostatniego właściciela');
select throws_ok(
  $$update public.memberships set org_id = '10000000-0000-4000-8000-000000000002', role = 'owner', user_id = '00000000-0000-4000-8000-000000000003'
    where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'AT010', null, 'przeniesienie członkostwa ostatniego właściciela do innej organizacji jest zablokowane');
select throws_ok(
  $$delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and role in ('owner', 'admin')$$,
  'AT010', null, 'usunięcie wielu wierszy naraz nie omija ochrony');

-- Z dwoma właścicielami można zmienić jednego, ale nie obu.
select tests.login_as('00000000-0000-4000-8000-000000000002');
select lives_ok(
  $$update public.memberships set role = 'owner' where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000004'$$,
  'właściciel nadaje drugiej osobie rolę owner');
select throws_ok(
  $$update public.memberships set role = 'consultant' where org_id = '10000000-0000-4000-8000-000000000001' and role = 'owner'$$,
  'AT010', null, 'degradacja obu właścicieli jednym poleceniem jest zablokowana');
select lives_ok(
  $$delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000002'$$,
  'przy dwóch właścicielach można usunąć siebie');
select results_eq(
  $$with d as (delete from public.memberships where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000003' returning id)
    select count(*)::int from d$$,
  $$values (0)$$, 'po usunięciu siebie były właściciel nie zarządza już członkami');

reset role; select tests.logout();
insert into public.organizations (id, name) values ('1b000000-0000-4000-8000-000000000001', 'Do usunięcia');
insert into public.memberships (org_id, user_id, role)
values ('1b000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'owner');
select lives_ok($$delete from public.organizations where id = '1b000000-0000-4000-8000-000000000001'$$,
  'usunięcie całej organizacji (kaskada) nie jest blokowane');

-- Dziennik dostępu -------------------------------------------------------------
select results_eq(
  $$select action, user_id, actor_id, old_role, new_role from public.access_events
    where id > (select id from mark) and org_id = '10000000-0000-4000-8000-000000000001' order by id$$,
  $$values
    ('role_changed', '00000000-0000-4000-8000-000000000004'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'admin', 'owner'),
    ('member_removed', '00000000-0000-4000-8000-000000000002'::uuid, '00000000-0000-4000-8000-000000000002'::uuid, 'owner', null)$$,
  'dziennik: tylko faktyczne zmiany, z autorem i rolami (bez wpisu dla zapisu tej samej roli i nieudanych prób)');
select results_eq(
  $$select action, actor_id from public.access_events
    where id > (select id from mark) and org_id = '1b000000-0000-4000-8000-000000000001' order by id$$,
  $$values ('member_added', null::uuid), ('member_removed', null::uuid)$$,
  'dziennik: zmiany poza aplikacją mają pustego autora i przeżywają usunięcie organizacji');

select tests.login_as('00000000-0000-4000-8000-000000000004'); -- teraz jedyny owner MITAX
select ok((select count(*) from public.access_events where org_id = '10000000-0000-4000-8000-000000000001') >= 2,
  'właściciel czyta dziennik swojej organizacji');
select is((select count(*)::int from public.access_events where org_id <> '10000000-0000-4000-8000-000000000001'), 0,
  'właściciel nie widzi dziennika innych organizacji');
select throws_ok(
  $$insert into public.access_events (org_id, user_id, action) values ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'member_added')$$,
  '42501', null, 'właściciel nie dopisuje wpisów do dziennika');
select throws_ok($$update public.access_events set actor_id = null$$, '42501', null, 'właściciel nie zmienia dziennika');
select throws_ok($$delete from public.access_events$$, '42501', null, 'właściciel nie kasuje dziennika');

reset role; select tests.login_as('00000000-0000-4000-8000-000000000003'); -- konsultant
select is((select count(*)::int from public.access_events), 0, 'konsultant nie widzi dziennika');
reset role;
update public.memberships set role = 'admin'
  where org_id = '10000000-0000-4000-8000-000000000001' and user_id = '00000000-0000-4000-8000-000000000003';
select tests.login_as('00000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.access_events), 0, 'admin nie widzi dziennika');
reset role; select tests.login_as('00000000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.access_events), 0, 'operator nie widzi dziennika');
reset role; select tests.login_as_anon();
select throws_ok($$select count(*) from public.access_events$$, '42501', null, 'anon nie ma dostępu do dziennika');

reset role; select tests.logout();
select throws_ok($$update public.access_events set action = 'member_added'$$, '42501', null,
  'dziennik jest tylko do dopisywania także dla właściciela bazy (UPDATE)');
select throws_ok($$delete from public.access_events$$, '42501', null, 'dziennik: DELETE zablokowany');
select throws_ok($$truncate public.access_events$$, '42501', null, 'dziennik: TRUNCATE zablokowany');

-- Lista członków ----------------------------------------------------------------
select tests.login_as('00000000-0000-4000-8000-000000000005'); -- owner AT AI
select results_eq(
  $$select email::text, role from public.list_org_members('10000000-0000-4000-8000-000000000002') order by email$$,
  $$values ('jan@atai.test', 'consultant'), ('marek@mitax.test', 'consultant'), ('wspolnik@atai.test', 'owner')$$,
  'właściciel widzi członków swojej organizacji z adresami e-mail');
select is(
  (select full_name from public.list_org_members('10000000-0000-4000-8000-000000000002') where email = 'jan@atai.test'),
  'Jan Konsultant', 'lista zawiera imię i nazwisko z profilu');
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000001')$$, '42501', null,
  'właściciel nie czyta listy innej organizacji');
reset role; select tests.login_as('00000000-0000-4000-8000-000000000003'); -- admin MITAX (patrz wyżej)
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000001')$$, '42501', null,
  'admin nie czyta listy z adresami');
reset role; select tests.login_as('00000000-0000-4000-8000-000000000006');
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000002')$$, '42501', null,
  'konsultant nie czyta listy z adresami');
reset role; select tests.login_as('00000000-0000-4000-8000-000000000001');
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000001')$$, '42501', null,
  'operator nie czyta listy z adresami');
reset role; select tests.login_as('00000000-0000-4000-8000-000000000002'); -- były owner MITAX
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000001')$$, '42501', null,
  'były właściciel nie czyta listy');
reset role; select tests.login_as_anon();
select throws_ok($$select * from public.list_org_members('10000000-0000-4000-8000-000000000001')$$, '42501', null,
  'anon nie wywołuje listy');

-- Wyszukanie konta po adresie: wyłącznie serwer ----------------------------------
reset role; select tests.login_as('00000000-0000-4000-8000-000000000005');
select throws_ok($$select public.find_user_id_by_email('jan@atai.test')$$, '42501', null,
  'właściciel nie sprawdza z przeglądarki, czy adres ma konto');
reset role; select tests.login_as_anon();
select throws_ok($$select public.find_user_id_by_email('jan@atai.test')$$, '42501', null, 'anon: to samo');
reset role; select tests.login_as_service();
select is(public.find_user_id_by_email('  JAN@atai.test '), '00000000-0000-4000-8000-000000000006'::uuid,
  'serwer znajduje konto bez względu na wielkość liter i spacje');
select is(public.find_user_id_by_email('nikt@atai.test'), null, 'nieznany adres → null');
select is(public.find_user_id_by_email('%@atai.test'), null, 'znaki wieloznaczne nie działają');

select * from finish();
rollback;
