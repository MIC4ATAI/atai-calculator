/**
 * Panel właściciela: Edge Function add-member + lista członków i zmiany ról na prawdziwym Auth i RLS.
 * Test sprząta po sobie (członkostwa i konta, które utworzył); w dzienniku dostępu zostają wpisy (tylko dopisywanie),
 * więc nie wymaga `supabase db reset`.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { admin, API_URL, MITAX_ORG, OLA, unique } from './helpers';

const ATAI_ORG = '10000000-0000-4000-8000-000000000002';
const KEY = process.env.E2E_PUBLISHABLE_KEY!;

/** Sesja zalogowanej osoby bez czytania poczty: link generuje API administracyjne (tylko w teście). */
async function login(email: string): Promise<{ client: SupabaseClient; token: string; userId: string }> {
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) throw link.error;
  const client = createClient(API_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.verifyOtp({ type: 'email', token_hash: link.data.properties.hashed_token });
  if (error) throw error;
  return { client, token: data.session!.access_token, userId: data.user!.id };
}

async function call(token: string | null, body: unknown) {
  const res = await fetch(`${API_URL}/functions/v1/add-member`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const userIdOf = async (email: string) => {
  const { data, error } = await admin.rpc('find_user_id_by_email', { p_email: email });
  if (error) throw error;
  return data as string | null;
};

describe('add-member i zarządzanie członkami', () => {
  const newEmail = `nowa-${unique()}@example.test`;
  let owner: Awaited<ReturnType<typeof login>>; // właściciel AT AI
  let consultant: Awaited<ReturnType<typeof login>>; // konsultant AT AI
  let mitaxOwnerInAtai: Awaited<ReturnType<typeof login>>; // owner MITAX, w AT AI tylko konsultant

  beforeAll(async () => {
    owner = await login('wspolnik@atai.test');
    consultant = await login('jan@atai.test');
    mitaxOwnerInAtai = await login('marek@mitax.test');
  });

  afterAll(async () => {
    const created = await userIdOf(newEmail);
    for (const userId of [created, OLA]) {
      if (userId) await owner.client.from('memberships').delete().eq('org_id', ATAI_ORG).eq('user_id', userId);
    }
    if (created) await admin.auth.admin.deleteUser(created);
  });

  it('bez logowania (także z samym kluczem publicznym) → 401', async () => {
    const body = { orgId: ATAI_ORG, email: newEmail, role: 'consultant' };
    expect((await call(null, body)).status).toBe(401);
    expect((await call(KEY, body)).status).toBe(401);
    expect((await call('zly.token.zly', body)).status).toBe(401);
  });

  it('konsultant i właściciel INNEJ organizacji → 403, konto nie powstaje', async () => {
    const body = { orgId: ATAI_ORG, email: newEmail, role: 'owner' };
    expect(await call(consultant.token, body)).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(await call(mitaxOwnerInAtai.token, body)).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(await userIdOf(newEmail)).toBeNull();
  });

  it('właściciel dodaje nowy adres: konto i członkostwo, autor w dzienniku, osoba może się zalogować', async () => {
    expect(await call(owner.token, { orgId: ATAI_ORG, email: ` ${newEmail.toUpperCase()} `, role: 'consultant' })).toEqual({
      status: 200,
      body: { ok: true },
    });
    const userId = (await userIdOf(newEmail))!;
    expect(userId).toBeTruthy();

    const members = await owner.client.rpc('list_org_members', { p_org_id: ATAI_ORG });
    expect(members.error).toBeNull();
    expect(members.data).toEqual(expect.arrayContaining([expect.objectContaining({ email: newEmail, role: 'consultant' })]));

    const log = await owner.client.from('access_events').select('action, actor_id, new_role').eq('user_id', userId);
    expect(log.data).toEqual([{ action: 'member_added', actor_id: owner.userId, new_role: 'consultant' }]);

    // Link logowania przy wyłączonej rejestracji działa tylko dla istniejącego konta.
    const guest = createClient(API_URL, KEY, { auth: { persistSession: false } });
    const otp = await guest.auth.signInWithOtp({ email: newEmail, options: { shouldCreateUser: false } });
    expect(otp.error).toBeNull();
    const person = await login(newEmail);
    const orgs = await person.client.from('organizations').select('id');
    expect(orgs.data).toEqual([{ id: ATAI_ORG }]);
  });

  it('ta sama osoba drugi raz → 409 i rola bez zmian', async () => {
    expect(await call(owner.token, { orgId: ATAI_ORG, email: newEmail, role: 'owner' })).toEqual({
      status: 409,
      body: { error: 'already_member' },
    });
    const row = await owner.client.from('memberships').select('role').eq('user_id', (await userIdOf(newEmail))!);
    expect(row.data).toEqual([{ role: 'consultant' }]);
  });

  it('istniejące konto z innej organizacji: ta sama odpowiedź, jedno konto', async () => {
    expect(await call(owner.token, { orgId: ATAI_ORG, email: 'ola@mitax.test', role: 'admin' })).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(await userIdOf('ola@mitax.test')).toBe(OLA);
  });

  it('niepoprawne dane → 400', async () => {
    expect(await call(owner.token, { orgId: ATAI_ORG, email: 'zly', role: 'consultant' })).toEqual({
      status: 400,
      body: { error: 'invalid_email' },
    });
    expect((await call(owner.token, { orgId: ATAI_ORG, email: newEmail, role: 'superadmin' })).status).toBe(400);
  });

  it('z przeglądarki nie da się sprawdzić, czy adres ma konto, ani usunąć ostatniego właściciela', async () => {
    const probe = await owner.client.rpc('find_user_id_by_email', { p_email: 'ola@mitax.test' });
    expect(probe.error?.code).toBe('42501');
    const self = await owner.client.from('memberships').delete().eq('org_id', ATAI_ORG).eq('user_id', owner.userId);
    expect(self.error?.code).toBe('AT010');
    const foreign = await owner.client.rpc('list_org_members', { p_org_id: MITAX_ORG });
    expect(foreign.error?.code).toBe('42501');
  });
});
