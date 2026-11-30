import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { parseEmail } from '../email/address';
import { useOrgs } from '../org/OrgProvider';
import { ROLE_LABELS, type OrgMembership, type OrgRole } from '../org/orgChoice';
import { ORG_ROLES } from './addMember';
import { addMemberByEmail, changeRole, listMembers, MemberError, removeMember } from './membersApi';
import { isLastOwner, memberErrorMessage, type Member } from './memberView';

const ROLE_HELP: Record<OrgRole, string> = {
  consultant: 'prowadzi sesje i widzi tylko własne',
  admin: 'ma w bazie wgląd w sesje i leady całej organizacji; nie zarządza użytkownikami',
  owner: 'jak administrator, a dodatkowo zarządza użytkownikami i ustawieniami organizacji',
};

/** Zmiana czekająca na potwierdzenie. */
type Pending = { kind: 'role'; member: Member; role: OrgRole } | { kind: 'remove'; member: Member };

const codeOf = (e: unknown) => (e instanceof MemberError ? e.code : null);

export function MembersPage() {
  const { activeOrg } = useOrgs();
  // Ukrycie strony to tylko wygoda: uprawnienia egzekwują baza i Edge Function.
  if (!activeOrg || activeOrg.role !== 'owner') return <Navigate to="/app" replace />;
  // `key`: po zmianie organizacji stan strony zaczyna się od zera.
  return <Members key={activeOrg.orgId} org={activeOrg} />;
}

function Members({ org }: { org: OrgMembership }) {
  const { user } = useAuth();
  const { reload } = useOrgs();
  const navigate = useNavigate();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('consultant');
  const [busy, setBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMembers(await listMembers(org.orgId));
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [org.orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const parsed = parseEmail(email);
    setAdded(null);
    if (!parsed) {
      setAddError(memberErrorMessage('invalid_email'));
      return;
    }
    setAddError(null);
    setBusy(true);
    try {
      await addMemberByEmail(org.orgId, parsed, role);
      setAdded(parsed);
      setEmail('');
      setRole('consultant');
      await load();
    } catch (err) {
      setAddError(memberErrorMessage(codeOf(err)));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    setChangeError(null);
    const self = pending.member.userId === user?.id;
    try {
      if (pending.kind === 'role') await changeRole(pending.member.membershipId, pending.role);
      else await removeMember(pending.member.membershipId);
      setPending(null);
      if (self) {
        // Własna rola się zmieniła: wychodzimy ze strony i wczytujemy organizacje od nowa.
        navigate('/app', { replace: true });
        reload();
        return;
      }
      await load();
    } catch (err) {
      setPending(null);
      setChangeError(memberErrorMessage(codeOf(err)));
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <p>
        <Link to="/app">← Sesje</Link>
      </p>
      <h1>Użytkownicy</h1>
      <p className="lead">{org.name}: kto ma dostęp i z jaką rolą.</p>

      <section className="card">
        <h2>Dodaj osobę</h2>
        <form onSubmit={(e) => void onAdd(e)} noValidate>
          <div className="field">
            <label htmlFor="member-email">Adres e-mail</label>
            <input
              id="member-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setAddError(null);
                setAdded(null);
              }}
              aria-invalid={addError !== null}
            />
          </div>
          <div className="field">
            <label htmlFor="member-role">Rola</label>
            <select id="member-role" value={role} onChange={(e) => setRole(e.target.value as OrgRole)}>
              {ORG_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="sub">
              {ROLE_LABELS[role]}: {ROLE_HELP[role]}.
            </p>
          </div>
          {addError && (
            <p className="error" role="alert">
              {addError}
            </p>
          )}
          {added && (
            <div className="notice" role="status">
              <p>
                Dodano {added}. <strong>Nie wysłaliśmy żadnej wiadomości.</strong> Przekaż tej osobie, że może wejść na{' '}
                {window.location.origin} i poprosić o link logowania na ten adres.
              </p>
            </div>
          )}
          <button type="submit" className="primary members-add" disabled={busy}>
            {busy ? 'Zapisywanie…' : 'Dodaj'}
          </button>
        </form>
      </section>

      <section className="card members-card">
        <h2>Osoby w organizacji</h2>
        {changeError && (
          <p className="error" role="alert">
            {changeError}
          </p>
        )}
        {loadFailed && (
          <div className="notice" role="alert">
            <p>Nie udało się wczytać listy.</p>
            <button type="button" onClick={() => void load()}>
              Spróbuj ponownie
            </button>
          </div>
        )}
        {!members && !loadFailed && <p className="sub">Wczytywanie…</p>}
        {members && (
          <ul className="member-list">
            {members.map((m) => {
              const self = m.userId === user?.id;
              const locked = isLastOwner(members, m);
              const asking = pending?.member.userId === m.userId ? pending : null;
              return (
                <li key={m.membershipId} className="member-row">
                  <div className="member-who">
                    <span className="member-name">
                      {m.fullName || m.email}
                      {self ? ' (Ty)' : ''}
                    </span>
                    <span className="sub">
                      {m.fullName ? `${m.email} · ` : ''}w organizacji od {new Date(m.createdAt).toLocaleDateString('pl-PL')}
                    </span>
                  </div>
                  <div className="member-actions">
                    <select
                      aria-label={`Rola: ${m.email}`}
                      value={asking?.kind === 'role' ? asking.role : m.role}
                      disabled={busy || locked}
                      onChange={(e) => {
                        const next = e.target.value as OrgRole;
                        setChangeError(null);
                        setPending(next === m.role ? null : { kind: 'role', member: m, role: next });
                      }}
                    >
                      {ORG_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || locked}
                      onClick={() => {
                        setChangeError(null);
                        setPending({ kind: 'remove', member: m });
                      }}
                    >
                      Odbierz dostęp
                    </button>
                  </div>
                  {locked && <p className="sub member-note">Jedyny właściciel. Najpierw nadaj tę rolę drugiej osobie.</p>}
                  {asking && (
                    <div className="notice member-confirm" role="alert">
                      <p>
                        {asking.kind === 'role'
                          ? `Zmienić rolę ${m.email} z „${ROLE_LABELS[m.role]}” na „${ROLE_LABELS[asking.role]}”?`
                          : `Odebrać ${m.email} dostęp do organizacji ${org.name}? Sesje i leady zostaną w organizacji. Konto nie zostanie usunięte.`}
                        {self && ' To Twoje konto: możesz stracić dostęp do tej strony.'}
                      </p>
                      <button type="button" disabled={busy} onClick={() => void confirm()}>
                        {busy ? 'Zapisywanie…' : 'Potwierdź'}
                      </button>{' '}
                      <button type="button" className="link" disabled={busy} onClick={() => setPending(null)}>
                        Anuluj
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
