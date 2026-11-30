import { describe, expect, it } from 'vitest';
import { isLastOwner, memberErrorMessage, type Member } from './memberView';

const member = (userId: string, role: Member['role']): Member => ({
  membershipId: `m-${userId}`,
  userId,
  email: `${userId}@x.test`,
  fullName: null,
  role,
  createdAt: '2026-11-30T10:00:00Z',
});

describe('isLastOwner', () => {
  it('jedyny właściciel', () => {
    const list = [member('a', 'owner'), member('b', 'admin')];
    expect(isLastOwner(list, list[0]!)).toBe(true);
    expect(isLastOwner(list, list[1]!)).toBe(false);
  });
  it('przy dwóch właścicielach żaden nie jest ostatni', () => {
    const list = [member('a', 'owner'), member('b', 'owner')];
    expect(isLastOwner(list, list[0]!)).toBe(false);
  });
});

describe('memberErrorMessage', () => {
  it.each([
    ['AT010', /co najmniej jednego właściciela/],
    ['already_member', /już w organizacji/],
    ['forbidden', /Tylko właściciel/],
    ['42501', /Tylko właściciel/],
    ['unauthorized', /Zaloguj się ponownie/],
    ['invalid_email', /poprawny adres/],
    ['cokolwiek', /Nie udało się/],
    [null, /Nie udało się/],
  ])('%s → komunikat po polsku', (code, expected) => {
    expect(memberErrorMessage(code)).toMatch(expected);
  });
});
