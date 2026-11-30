import { describe, expect, it, vi } from 'vitest';
import { createMailer, MailerConfigError, readDefaultSender, MAILERSEND_URL, type EnvReader } from './mailer';
import type { SmtpSend } from './smtp';
import type { MailMessage } from './message';

const message: MailMessage = {
  from: { email: 'kalkulator@mitax.test', name: 'MITAX Consulting' },
  to: { email: 'rozmowca@firma.pl' },
  subject: 'Temat',
  html: '<p>x</p>',
  text: 'x',
  attachments: [{ filename: 'k.xlsx', contentType: 'application/octet-stream', content: new Uint8Array([1, 2, 3]) }],
};

const env = (map: Record<string, string>): EnvReader => (name) => map[name];

/** Atrapa fetch zwracająca zadaną odpowiedź i zapamiętująca wywołanie. */
function fakeFetch(response: Response | Error) {
  const fn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return response.clone();
  });
  return fn as unknown as typeof fetch & { mock: { calls: [string, RequestInit][] } };
}

describe('createMailer — konfiguracja', () => {
  it('domyślnie (brak MAIL_TRANSPORT) to MailerSend — bezpieczne na produkcji', () => {
    expect(createMailer(env({ MAILERSEND_API_TOKEN: 'tok' })).provider).toBe('mailersend');
  });
  it('MailerSend bez tokenu → błąd konfiguracji (nie próbujemy wysyłać „na pusto”)', () => {
    expect(() => createMailer(env({}))).toThrow(MailerConfigError);
    expect(() => createMailer(env({ MAILERSEND_API_TOKEN: '   ' }))).toThrow(/MAILERSEND_API_TOKEN/);
  });
  it('Mailpit bez adresu → błąd konfiguracji', () => {
    expect(() => createMailer(env({ MAIL_TRANSPORT: 'mailpit' }))).toThrow(/MAILPIT_URL/);
  });
  it('nieznany transport → błąd konfiguracji', () => {
    expect(() => createMailer(env({ MAIL_TRANSPORT: 'sendgrid' }))).toThrow(/Nieznany MAIL_TRANSPORT/);
  });
  it('błąd konfiguracji nie zawiera tokenu', () => {
    try {
      createMailer(env({ MAIL_TRANSPORT: 'cokolwiek', MAILERSEND_API_TOKEN: 'sekretny-token' }));
    } catch (e) {
      expect((e as Error).message).not.toContain('sekretny-token');
    }
  });
});

describe('MailerSend', () => {
  it('żądanie: adres API, metoda POST, Bearer z tokenu, JSON z ładunkiem; wynik z x-message-id', async () => {
    const fetchFn = fakeFetch(new Response(null, { status: 202, headers: { 'x-message-id': 'msg-123' } }));
    const result = await createMailer(env({ MAILERSEND_API_TOKEN: 'sekretny-token' }), fetchFn).send(message);

    expect(result).toEqual({ ok: true, id: 'msg-123' });
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe(MAILERSEND_URL);
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer sekretny-token');
    expect(headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(init.body as string);
    expect(body.from).toEqual(message.from);
    expect(body.to).toEqual([message.to]);
    expect(body.attachments[0]).toMatchObject({ filename: 'k.xlsx', disposition: 'attachment' });
    expect(body.settings).toEqual({ track_clicks: false, track_opens: false, track_content: false });
  });

  it('202 bez x-message-id (odbiorca zablokowany) NIE jest udaną wysyłką', async () => {
    const result = await createMailer(env({ MAILERSEND_API_TOKEN: 't' }), fakeFetch(new Response('{}', { status: 202 }))).send(message);
    expect(result).toMatchObject({ ok: false, retryable: false });
  });

  it('422 niezweryfikowanej domeny nadawcy → błąd z nazwą pola, bez tokenu w treści', async () => {
    const res = new Response(
      JSON.stringify({ message: 'The given data was invalid.', errors: { 'from.email': ['domain must be verified'] } }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    );
    const result = await createMailer(env({ MAILERSEND_API_TOKEN: 'sekretny-token' }), fakeFetch(res)).send(message);
    expect(result).toEqual({ ok: false, error: 'MailerSend HTTP 422: The given data was invalid. (from.email)', retryable: false });
    expect(JSON.stringify(result)).not.toContain('sekretny-token');
  });

  it('awaria sieci → błąd do ponowienia, bez treści wyjątku (mogłaby zawierać dane z żądania)', async () => {
    const result = await createMailer(env({ MAILERSEND_API_TOKEN: 't' }), fakeFetch(new TypeError('fetch failed: rozmowca@firma.pl'))).send(message);
    expect(result).toEqual({ ok: false, error: 'MailerSend: brak połączenia', retryable: true });
    expect(JSON.stringify(result)).not.toContain('rozmowca@firma.pl');
  });

  it('przekroczenie limitu czasu jest rozpoznane', async () => {
    const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    const result = await createMailer(env({ MAILERSEND_API_TOKEN: 't' }), fakeFetch(timeout)).send(message);
    expect(result).toEqual({ ok: false, error: 'MailerSend: przekroczono limit czasu', retryable: true });
  });

  it('żądanie ma ustawiony limit czasu (AbortSignal)', async () => {
    const fetchFn = fakeFetch(new Response(null, { status: 202, headers: { 'x-message-id': 'm' } }));
    await createMailer(env({ MAILERSEND_API_TOKEN: 't' }), fetchFn).send(message);
    expect(fetchFn.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });
});

describe('Mailpit (lokalnie)', () => {
  const mailpitEnv = env({ MAIL_TRANSPORT: 'mailpit', MAILPIT_URL: 'http://supabase_inbucket_atai-calculator:8025/' });

  it('wysyła na /api/v1/send (adres bez dublowanego ukośnika) i zwraca ID', async () => {
    const fetchFn = fakeFetch(new Response('{"ID":"abc"}', { status: 200 }));
    const mailer = createMailer(mailpitEnv, fetchFn);
    expect(mailer.provider).toBe('mailpit');
    expect(await mailer.send(message)).toEqual({ ok: true, id: 'abc' });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('http://supabase_inbucket_atai-calculator:8025/api/v1/send');
    expect(JSON.parse(init.body as string)).toMatchObject({ From: { Email: 'kalkulator@mitax.test' }, Subject: 'Temat' });
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined(); // lokalnie bez tokenu
  });

  it('błąd Mailpita nie jest udaną wysyłką', async () => {
    const result = await createMailer(mailpitEnv, fakeFetch(new Response('bad', { status: 400 }))).send(message);
    expect(result).toMatchObject({ ok: false, retryable: false });
  });
});

describe('SMTP', () => {
  const base = {
    MAIL_TRANSPORT: 'smtp',
    SMTP_HOST: 'smtp.example.test',
    SMTP_USER: 'nadawca@example.test',
    SMTP_PASSWORD: 'sekretne-haslo',
  };
  const accepted = () => vi.fn<SmtpSend>(async () => ({ messageId: '<abc@example.test>', accepted: ['rozmowca@firma.pl'], rejected: [] }));
  const make = (map: Record<string, string>, send: SmtpSend = accepted()) => createMailer(env(map), fetch, send);

  it('domyślnie port 465 z TLS od początku połączenia i logowaniem', async () => {
    const send = accepted();
    const mailer = make(base, send);
    expect(mailer.provider).toBe('smtp');
    expect(await mailer.send(message)).toEqual({ ok: true, id: '<abc@example.test>' });
    expect(send.mock.calls[0]![0]).toEqual({
      host: 'smtp.example.test',
      port: 465,
      secure: true,
      requireTLS: false,
      auth: { user: 'nadawca@example.test', pass: 'sekretne-haslo' },
      timeoutMs: 15_000,
    });
  });

  it('inny port na zdalnym serwerze wymaga STARTTLS (nigdy otwartym tekstem)', async () => {
    const send = accepted();
    await make({ ...base, SMTP_PORT: '2525' }, send).send(message);
    expect(send.mock.calls[0]![0]).toMatchObject({ port: 2525, secure: false, requireTLS: true });
  });

  it('lokalny serwer deweloperski działa bez TLS i bez logowania', async () => {
    const send = accepted();
    const local = { MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'host.docker.internal', SMTP_PORT: '1025', SMTP_FROM: 'k@example.test' };
    await make(local, send).send(message);
    expect(send.mock.calls[0]![0]).toEqual({
      host: 'host.docker.internal', port: 1025, secure: false, requireTLS: false, timeoutMs: 15_000,
    });
  });

  it('nadawcą jest skrzynka SMTP (nie adres organizacji), nazwa i Reply-To zostają', async () => {
    const send = accepted();
    await make(base, send).send({ ...message, replyTo: { email: 'konsultant@mitax.test', name: 'Ola' } });
    const mail = send.mock.calls[0]![1];
    expect(mail.from).toEqual({ address: 'nadawca@example.test', name: 'MITAX Consulting' });
    expect(mail.to).toEqual({ address: 'rozmowca@firma.pl', name: '' });
    expect(mail.replyTo).toEqual({ address: 'konsultant@mitax.test', name: 'Ola' });
    expect(mail.attachments).toEqual([
      { filename: 'k.xlsx', content: 'AQID', encoding: 'base64', contentType: 'application/octet-stream' },
    ]);
    expect(mail).toMatchObject({ subject: 'Temat', text: 'x', html: '<p>x</p>', disableFileAccess: true, disableUrlAccess: true });
  });

  it('SMTP_FROM zastępuje login jako adres nadawcy', async () => {
    const send = accepted();
    await make({ ...base, SMTP_FROM: 'Kalkulator@Example.test' }, send).send(message);
    expect(send.mock.calls[0]![1].from).toMatchObject({ address: 'kalkulator@example.test' });
  });

  it.each([
    ['brak hosta', { SMTP_HOST: '' }, /SMTP_HOST/],
    ['brak hasła na zdalnym serwerze', { SMTP_PASSWORD: '' }, /SMTP_USER i SMTP_PASSWORD/],
    ['brak loginu na zdalnym serwerze', { SMTP_USER: '' }, /SMTP_USER i SMTP_PASSWORD/],
    ['port nie jest liczbą', { SMTP_PORT: '465abc' }, /SMTP_PORT/],
    ['port poza zakresem', { SMTP_PORT: '70000' }, /SMTP_PORT/],
    ['port 25 (zablokowany w Edge Functions)', { SMTP_PORT: '25' }, /zablokowan/],
    ['port 587 (zablokowany w Edge Functions)', { SMTP_PORT: '587' }, /zablokowan/],
    ['login nie jest adresem, a brak SMTP_FROM', { SMTP_USER: 'konto123' }, /SMTP_FROM/],
  ])('błąd konfiguracji: %s — bez hasła w komunikacie', (_name, override, expected) => {
    let error: unknown;
    try {
      make({ ...base, ...override });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(MailerConfigError);
    expect((error as Error).message).toMatch(expected);
    expect((error as Error).message).not.toContain('sekretne-haslo');
  });

  it('bez wstrzykniętej funkcji wysyłającej → błąd konfiguracji', () => {
    expect(() => createMailer(env(base))).toThrow(MailerConfigError);
  });

  it('odrzucony odbiorca NIE jest udaną wysyłką', async () => {
    const send = vi.fn<SmtpSend>(async () => ({ messageId: '<m>', accepted: [], rejected: ['rozmowca@firma.pl'] }));
    const result = await make(base, send).send(message);
    expect(result).toEqual({ ok: false, error: 'SMTP: serwer nie przyjął odbiorcy', retryable: false });
  });

  it.each([
    [{ code: 'EAUTH', responseCode: 535 }, 'SMTP 535: odrzucone logowanie', false],
    [{ code: 'EENVELOPE', responseCode: 550 }, 'SMTP 550: wiadomość odrzucona', false],
    [{ code: 'EENVELOPE', responseCode: 450 }, 'SMTP 450: chwilowa odmowa serwera', true],
    [{ code: 'ETIMEDOUT' }, 'SMTP: przekroczono limit czasu', true],
    [{ code: 'ECONNECTION' }, 'SMTP: brak połączenia', true],
  ])('błąd %o → bezpieczny opis bez treści wyjątku', async (fields, expected, retryable) => {
    const send = vi.fn<SmtpSend>(async () => {
      throw Object.assign(new Error('rozmowca@firma.pl sekretne-haslo'), fields);
    });
    const result = await make(base, send).send(message);
    expect(result).toEqual({ ok: false, error: expected, retryable });
  });
});

describe('readDefaultSender', () => {
  it('adres i nazwa z MAIL_FROM_DEFAULT / MAIL_FROM_NAME', () => {
    expect(readDefaultSender(env({ MAIL_FROM_DEFAULT: ' Kalkulator@Platforma.test ', MAIL_FROM_NAME: 'Kalkulator efektywności' }))).toEqual({
      email: 'kalkulator@platforma.test',
      name: 'Kalkulator efektywności',
    });
  });
  it('bez nazwy tylko adres; nazwa z niedozwolonymi znakami jest pomijana', () => {
    expect(readDefaultSender(env({ MAIL_FROM_DEFAULT: 'k@p.test' }))).toEqual({ email: 'k@p.test' });
    expect(readDefaultSender(env({ MAIL_FROM_DEFAULT: 'k@p.test', MAIL_FROM_NAME: 'A <b>' }))).toEqual({ email: 'k@p.test' });
  });
  it('brak lub niepoprawny adres → błąd konfiguracji', () => {
    expect(() => readDefaultSender(env({}))).toThrow(MailerConfigError);
    expect(() => readDefaultSender(env({ MAIL_FROM_DEFAULT: 'nie-email' }))).toThrow(MailerConfigError);
  });
});
