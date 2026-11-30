// Edge Function: właściciel organizacji dodaje osobę po adresie e-mail (zakłada konto, jeśli go nie ma).
// Jedyny powód istnienia funkcji: zakładanie kont wymaga tajnego klucza. Nie wysyła żadnego maila — dodana osoba
// sama prosi o link na stronie logowania.
//
// Wymaga nagłówka Authorization z tokenem zalogowanej osoby. Bramka nie sprawdza JWT (verify_jwt = false);
// token weryfikuje funkcja przez Auth, a uprawnienia — rola `owner` w TEJ organizacji i RLS przy zapisie.
//
// POST { orgId, email, role }
// → 200 { ok: true }                        (tak samo dla nowego i istniejącego konta)
// → 400 { error: 'bad_request' | 'invalid_email' } | 401 { error: 'unauthorized' } | 403 { error: 'forbidden' }
// → 409 { error: 'already_member' } | 405 | 413 | 500

import { createClient } from 'npm:@supabase/supabase-js@2';
import { addMember, parseAddMemberRequest } from '../../../src/members/addMember.ts';
import { admin } from '../_shared/admin.ts';
import { handleNonPost, json, readJsonBody } from '../_shared/http.ts';

Deno.serve(async (req) => {
  const early = handleNonPost(req);
  if (early) return early;

  try {
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!token) return json(401, { error: 'unauthorized' });
    // getUser pyta serwer Auth: klucz publiczny, token po wygaśnięciu ani zablokowane konto nie przejdą.
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json(401, { error: 'unauthorized' });
    const callerId = auth.user.id;

    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const parsed = parseAddMemberRequest(body.value);
    if (!parsed.ok) return json(400, { error: parsed.error });

    // Klient działający jako zalogowana osoba: obowiązuje RLS.
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const result = await addMember(parsed.request, {
      isOwner: async (orgId) => {
        const { data, error } = await caller
          .from('memberships')
          .select('id')
          .eq('org_id', orgId)
          .eq('user_id', callerId)
          .eq('role', 'owner')
          .maybeSingle();
        if (error) throw error;
        return data !== null;
      },
      findUserId: async (email) => {
        const { data, error } = await admin.rpc('find_user_id_by_email', { p_email: email });
        if (error) throw error;
        return (data as string | null) ?? null;
      },
      createUser: async (email) => {
        // email_confirm: bez maila potwierdzającego; dostęp do skrzynki i tak potwierdza logowanie linkiem.
        const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
        if (error) {
          if (error.code === 'email_exists') return { kind: 'exists' };
          throw new Error(`createUser: ${error.code ?? error.status}`);
        }
        return { kind: 'created', userId: data.user.id };
      },
      insertMembership: async (orgId, userId, role) => {
        const { error } = await caller.from('memberships').insert({ org_id: orgId, user_id: userId, role });
        if (!error) return 'added';
        if (error.code === '23505') return 'already_member';
        if (error.code === '42501') return 'forbidden';
        throw error;
      },
    });

    return json(result.status, result.body);
  } catch (e) {
    // Bez danych z żądania (adres e-mail) w logach.
    const code = (e as { code?: unknown } | null)?.code;
    console.error('add-member:', typeof code === 'string' ? code : e instanceof Error ? e.message : 'nieznany błąd');
    return json(500, { error: 'server_error' });
  }
});
