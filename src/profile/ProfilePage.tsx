import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { loadContactDetails, saveContactDetails, type ContactDetails } from './profileApi';

type Phase = 'loading' | 'ready' | 'saving' | 'saved' | 'load_failed' | 'save_failed';

const EMPTY: ContactDetails = { fullName: '', phone: '', signature: '' };

/** Własny profil: dane konsultanta widoczne dla klienta. Jeden profil na konto, wspólny dla wszystkich organizacji. */
export function ProfilePage() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [phase, setPhase] = useState<Phase>('loading');
  const [form, setForm] = useState<ContactDetails>(EMPTY);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadContactDetails(userId)
      .then((details) => {
        if (!active) return;
        setForm(details);
        setPhase('ready');
      })
      .catch(() => active && setPhase('load_failed'));
    return () => {
      active = false;
    };
  }, [userId]);

  const set = (key: keyof ContactDetails) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setPhase('ready');
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!userId || phase === 'saving') return;
    setPhase('saving');
    try {
      await saveContactDetails(userId, form);
      setPhase('saved');
    } catch {
      setPhase('save_failed');
    }
  }

  return (
    <main className="page">
      <p>
        <Link to="/app">← Sesje</Link>
      </p>
      <h1>Mój profil</h1>
      <p className="lead">
        Te dane widzi klient, m.in. w mailu z kalkulacją. Profil jest jeden, wspólny dla wszystkich Twoich organizacji.
      </p>

      <section className="card">
        {phase === 'loading' && <p className="sub">Wczytywanie…</p>}
        {phase === 'load_failed' && (
          <p className="error" role="alert">
            Nie udało się wczytać profilu. Odśwież stronę.
          </p>
        )}
        {phase !== 'loading' && phase !== 'load_failed' && (
          <form onSubmit={(e) => void onSubmit(e)} noValidate>
            <div className="field">
              <label htmlFor="profile-name">Imię i nazwisko</label>
              <input id="profile-name" type="text" autoComplete="name" maxLength={120} value={form.fullName}
                onChange={(e) => set('fullName')(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="profile-phone">Telefon</label>
              <input id="profile-phone" type="text" inputMode="tel" autoComplete="tel" maxLength={40} value={form.phone}
                onChange={(e) => set('phone')(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="profile-signature">Podpis w mailu</label>
              <textarea id="profile-signature" rows={4} maxLength={500} value={form.signature}
                onChange={(e) => set('signature')(e.target.value)} />
            </div>
            {phase === 'save_failed' && (
              <p className="error" role="alert">
                Nie udało się zapisać profilu. Spróbuj ponownie.
              </p>
            )}
            {phase === 'saved' && (
              <p className="notice" role="status">
                Zapisano.
              </p>
            )}
            <button type="submit" className="primary" disabled={phase === 'saving'}>
              {phase === 'saving' ? 'Zapisywanie…' : 'Zapisz'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
