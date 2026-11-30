/** Czysta logika widoku „Użytkownicy”. Reguły egzekwuje baza; tu tylko podpowiedzi i komunikaty. */
import type { OrgRole } from '../org/orgChoice.ts';

export interface Member {
  membershipId: string;
  userId: string;
  email: string;
  fullName: string | null;
  role: OrgRole;
  createdAt: string;
}

/** Jedyny właściciel: jego roli nie można zmienić ani go usunąć (baza odrzuci to kodem AT010). */
export function isLastOwner(members: Member[], member: Member): boolean {
  return member.role === 'owner' && !members.some((m) => m.role === 'owner' && m.userId !== member.userId);
}

const MESSAGES: Record<string, string> = {
  AT010: 'Organizacja musi mieć co najmniej jednego właściciela.',
  already_member: 'Ta osoba jest już w organizacji. Rolę zmienisz na liście.',
  forbidden: 'Tylko właściciel tej organizacji może zarządzać użytkownikami.',
  '42501': 'Tylko właściciel tej organizacji może zarządzać użytkownikami.',
  unauthorized: 'Sesja wygasła. Zaloguj się ponownie.',
  invalid_email: 'Podaj poprawny adres e-mail.',
};

export function memberErrorMessage(code: string | null): string {
  return (code && MESSAGES[code]) || 'Nie udało się zapisać zmian. Spróbuj ponownie.';
}
