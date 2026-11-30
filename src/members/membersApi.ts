import { invokeFunction } from '../lib/functions';
import { supabase } from '../lib/supabase';
import type { OrgRole } from '../org/orgChoice';
import type { Member } from './memberView';

/** Błąd z kodem dla memberErrorMessage (kod bazy albo `error` z Edge Function). */
export class MemberError extends Error {
  constructor(readonly code: string | null) {
    super(code ?? 'unknown');
  }
}

export async function listMembers(orgId: string): Promise<Member[]> {
  const { data, error } = await supabase.rpc('list_org_members', { p_org_id: orgId });
  if (error) throw new MemberError(error.code);
  return (data ?? []).map((row) => ({
    membershipId: row.membership_id,
    userId: row.user_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role as OrgRole,
    createdAt: row.created_at,
  }));
}

export async function addMemberByEmail(orgId: string, email: string, role: OrgRole): Promise<void> {
  const { error } = await invokeFunction('add-member', { orgId, email, role });
  if (!error) return;
  // Przy odpowiedzi innej niż 2xx biblioteka daje surową odpowiedź w `context`.
  const context = (error as { context?: unknown }).context;
  const body = context instanceof Response ? await context.json().catch(() => null) : null;
  throw new MemberError(typeof body?.error === 'string' ? body.error : null);
}

// Zmiana i usunięcie idą wprost do bazy (RLS). Brak zmienionego wiersza = brak uprawnień albo wiersz już nie istnieje.
export async function changeRole(membershipId: string, role: OrgRole): Promise<void> {
  const { data, error } = await supabase.from('memberships').update({ role }).eq('id', membershipId).select('id');
  if (error) throw new MemberError(error.code);
  if (!data || data.length === 0) throw new MemberError('forbidden');
}

export async function removeMember(membershipId: string): Promise<void> {
  const { data, error } = await supabase.from('memberships').delete().eq('id', membershipId).select('id');
  if (error) throw new MemberError(error.code);
  if (!data || data.length === 0) throw new MemberError('forbidden');
}
