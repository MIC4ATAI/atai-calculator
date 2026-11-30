/**
 * Dodanie osoby do organizacji przez jej właściciela. Czysta logika (Node i Deno) z wstrzykiwanymi zależnościami;
 * Edge Function supabase/functions/add-member dostarcza dostęp do bazy i Auth.
 */
import { parseEmail } from '../email/address.ts';
import type { OrgRole } from '../org/orgChoice.ts';

export const ORG_ROLES: readonly OrgRole[] = ['owner', 'admin', 'consultant'];

export interface AddMemberRequest {
  orgId: string;
  email: string;
  role: OrgRole;
}

export type ParseResult = { ok: true; request: AddMemberRequest } | { ok: false; error: 'bad_request' | 'invalid_email' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseAddMemberRequest(body: unknown): ParseResult {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'bad_request' };
  const { orgId, email, role } = body as Record<string, unknown>;
  if (typeof orgId !== 'string' || !UUID.test(orgId) || !ORG_ROLES.includes(role as OrgRole)) {
    return { ok: false, error: 'bad_request' };
  }
  const parsed = parseEmail(email);
  if (!parsed) return { ok: false, error: 'invalid_email' };
  return { ok: true, request: { orgId, email: parsed, role: role as OrgRole } };
}

export interface AddMemberDeps {
  /** Czy ZALOGOWANA osoba jest właścicielem tej organizacji. */
  isOwner: (orgId: string) => Promise<boolean>;
  findUserId: (email: string) => Promise<string | null>;
  /** `exists` = konto z tym adresem już jest (np. powstało przed chwilą). */
  createUser: (email: string) => Promise<{ kind: 'created'; userId: string } | { kind: 'exists' }>;
  /** Zapis na uprawnieniach zalogowanej osoby (RLS), dzięki czemu dziennik dostępu zna autora. */
  insertMembership: (orgId: string, userId: string, role: OrgRole) => Promise<'added' | 'already_member' | 'forbidden'>;
}

export interface AddMemberResponse {
  status: 200 | 403 | 409;
  body: { ok: true } | { error: 'forbidden' | 'already_member' };
}

const FORBIDDEN: AddMemberResponse = { status: 403, body: { error: 'forbidden' } };

export async function addMember({ orgId, email, role }: AddMemberRequest, deps: AddMemberDeps): Promise<AddMemberResponse> {
  // Najpierw uprawnienia: bez nich nie wolno ani sprawdzać, czy adres ma konto, ani go zakładać.
  if (!(await deps.isOwner(orgId))) return FORBIDDEN;

  let userId = await deps.findUserId(email);
  if (!userId) {
    const created = await deps.createUser(email);
    userId = created.kind === 'created' ? created.userId : await deps.findUserId(email);
    if (!userId) throw new Error('Konto istnieje, ale nie można go odnaleźć');
  }

  // Odpowiedź jest taka sama dla konta nowego i istniejącego.
  const result = await deps.insertMembership(orgId, userId, role);
  if (result === 'already_member') return { status: 409, body: { error: 'already_member' } };
  if (result === 'forbidden') return FORBIDDEN;
  return { status: 200, body: { ok: true } };
}
