import { describe, expect, it, vi } from 'vitest';
import { addMember, parseAddMemberRequest, type AddMemberDeps } from './addMember';

const ORG = '10000000-0000-4000-8000-000000000001';
const request = { orgId: ORG, email: 'nowa@firma.test', role: 'consultant' as const };

describe('parseAddMemberRequest', () => {
  it('normalizuje adres i przyjmuje trzy role', () => {
    for (const role of ['owner', 'admin', 'consultant']) {
      expect(parseAddMemberRequest({ orgId: ORG, email: '  Nowa@Firma.Test ', role })).toEqual({
        ok: true,
        request: { orgId: ORG, email: 'nowa@firma.test', role },
      });
    }
  });
  it.each([
    ['nie obiekt', 'x', 'bad_request'],
    ['null', null, 'bad_request'],
    ['zły identyfikator organizacji', { ...request, orgId: 'abc' }, 'bad_request'],
    ['rola operatora', { ...request, role: 'superadmin' }, 'bad_request'],
    ['brak roli', { orgId: ORG, email: 'a@b.pl' }, 'bad_request'],
    ['zły adres', { ...request, email: 'a@b' }, 'invalid_email'],
    ['dwa adresy', { ...request, email: 'a@b.pl,c@d.pl' }, 'invalid_email'],
  ])('odrzuca: %s', (_name, body, error) => {
    expect(parseAddMemberRequest(body)).toEqual({ ok: false, error });
  });
});

function deps(over: Partial<AddMemberDeps> = {}) {
  return {
    isOwner: vi.fn(async () => true),
    findUserId: vi.fn(async (): Promise<string | null> => null),
    createUser: vi.fn(async (): ReturnType<AddMemberDeps['createUser']> => ({ kind: 'created', userId: 'u-new' })),
    insertMembership: vi.fn(async (): ReturnType<AddMemberDeps['insertMembership']> => 'added'),
    ...over,
  };
}

describe('addMember', () => {
  it('osoba bez uprawnień właściciela: odmowa ZANIM cokolwiek sprawdzimy lub utworzymy', async () => {
    const d = deps({ isOwner: vi.fn(async () => false) });
    expect(await addMember(request, d)).toEqual({ status: 403, body: { error: 'forbidden' } });
    expect(d.findUserId).not.toHaveBeenCalled();
    expect(d.createUser).not.toHaveBeenCalled();
    expect(d.insertMembership).not.toHaveBeenCalled();
  });

  it('uprawnienia sprawdzane dla organizacji z żądania', async () => {
    const d = deps();
    await addMember(request, d);
    expect(d.isOwner).toHaveBeenCalledWith(ORG);
  });

  it('nowy adres: zakłada konto i dodaje członkostwo', async () => {
    const d = deps();
    expect(await addMember(request, d)).toEqual({ status: 200, body: { ok: true } });
    expect(d.createUser).toHaveBeenCalledWith('nowa@firma.test');
    expect(d.insertMembership).toHaveBeenCalledWith(ORG, 'u-new', 'consultant');
  });

  it('istniejące konto: bez zakładania, odpowiedź nieodróżnialna od nowego', async () => {
    const d = deps({ findUserId: vi.fn(async () => 'u-old') });
    expect(await addMember(request, d)).toEqual({ status: 200, body: { ok: true } });
    expect(d.createUser).not.toHaveBeenCalled();
    expect(d.insertMembership).toHaveBeenCalledWith(ORG, 'u-old', 'consultant');
  });

  it('wyścig: konto powstało między wyszukaniem a utworzeniem → używamy istniejącego', async () => {
    const findUserId = vi.fn<AddMemberDeps['findUserId']>().mockResolvedValueOnce(null).mockResolvedValueOnce('u-race');
    const d = deps({ findUserId, createUser: vi.fn(async () => ({ kind: 'exists' as const })) });
    expect((await addMember(request, d)).status).toBe(200);
    expect(d.insertMembership).toHaveBeenCalledWith(ORG, 'u-race', 'consultant');
  });

  it('adres „zajęty”, ale konta nie da się znaleźć → błąd, bez członkostwa', async () => {
    const d = deps({ createUser: vi.fn(async () => ({ kind: 'exists' as const })) });
    await expect(addMember(request, d)).rejects.toThrow();
    expect(d.insertMembership).not.toHaveBeenCalled();
  });

  it('osoba już w organizacji → 409 (rola się nie zmienia)', async () => {
    const d = deps({ insertMembership: vi.fn(async () => 'already_member' as const) });
    expect(await addMember(request, d)).toEqual({ status: 409, body: { error: 'already_member' } });
  });

  it('baza (RLS) odmawia zapisu, np. właściciel utracił rolę w trakcie → 403', async () => {
    const d = deps({ insertMembership: vi.fn(async () => 'forbidden' as const) });
    expect(await addMember(request, d)).toEqual({ status: 403, body: { error: 'forbidden' } });
  });
});
