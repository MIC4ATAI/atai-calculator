/**
 * Transport SMTP (serwer zastępczy na czas rozwoju; docelowo MailerSend). Czysta logika: konfiguracja ze zmiennych
 * środowiskowych, ładunek wiadomości i interpretacja wyniku. Samo połączenie (nodemailer) jest wstrzykiwane
 * z supabase/functions/_shared/smtp.ts.
 *
 * Edge Functions na hostowanym Supabase nie łączą się na portach 25 i 587, dlatego domyślny jest 465 (TLS od początku).
 */
import { parseEmail } from './address.ts';
import type { MailMessage } from './message.ts';
import { bytesToBase64, type SendResult } from './transport.ts';

export interface SmtpConfig {
  host: string;
  port: number;
  /** TLS od początku połączenia (port 465). */
  secure: boolean;
  /** Gdy `secure` jest wyłączone: czy wymagać STARTTLS (zawsze dla zdalnego serwera). */
  requireTLS: boolean;
  auth?: { user: string; pass: string };
  timeoutMs: number;
}

export interface SmtpMail {
  from: { address: string; name: string };
  to: { address: string; name: string };
  replyTo?: { address: string; name: string };
  subject: string;
  text: string;
  html: string;
  attachments: { filename: string; content: string; encoding: 'base64'; contentType: string }[];
  /** Treść wiadomości nigdy nie może wczytywać plików ani adresów z serwera. */
  disableFileAccess: true;
  disableUrlAccess: true;
}

export interface SmtpInfo {
  messageId?: string;
  accepted: unknown[];
  rejected: unknown[];
}

export type SmtpSend = (config: SmtpConfig, mail: SmtpMail) => Promise<SmtpInfo>;

/** Lokalny serwer deweloperski: jedyne miejsce, gdzie wolno wysyłać bez TLS i bez logowania. */
const isLocalHost = (host: string) => ['localhost', '127.0.0.1', 'host.docker.internal'].includes(host);

const BLOCKED_PORTS = [25, 587];

export type SmtpSettings = { ok: true; config: SmtpConfig; from: string } | { ok: false; problem: string };

/** Komunikaty błędów nie zawierają żadnych wartości zmiennych (mogłyby to być sekrety). */
export function readSmtpSettings(env: (name: string) => string | undefined, timeoutMs: number): SmtpSettings {
  const read = (name: string) => env(name)?.trim() || undefined;

  const host = read('SMTP_HOST');
  if (!host) return { ok: false, problem: 'Brak SMTP_HOST' };
  const local = isLocalHost(host);

  const portText = read('SMTP_PORT') ?? '465';
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) return { ok: false, problem: 'Niepoprawny SMTP_PORT' };
  if (!local && BLOCKED_PORTS.includes(port)) {
    return { ok: false, problem: 'SMTP_PORT 25 i 587 są zablokowane w Edge Functions; użyj 465' };
  }

  const user = read('SMTP_USER');
  // Hasła nie przycinamy: spacje mogą być jego częścią.
  const pass = read('SMTP_PASSWORD') ? env('SMTP_PASSWORD') : undefined;
  if (!local && (!user || !pass)) return { ok: false, problem: 'Brak SMTP_USER i SMTP_PASSWORD' };

  const from = parseEmail(read('SMTP_FROM') ?? user);
  if (!from) return { ok: false, problem: 'Brak lub niepoprawny SMTP_FROM (wymagany, gdy SMTP_USER nie jest adresem)' };

  return {
    ok: true,
    from,
    config: {
      host,
      port,
      secure: port === 465,
      requireTLS: port !== 465 && !local,
      ...(user && pass ? { auth: { user, pass } } : {}),
      timeoutMs,
    },
  };
}

/**
 * Nadawcą jest zawsze skrzynka SMTP: zwykły serwer pocztowy nie pozwala wysyłać z cudzego adresu, a podszycie się
 * pod domenę organizacji nie przeszłoby SPF/DKIM. Nazwa nadawcy i Reply-To zostają bez zmian.
 */
export function toSmtpMail(msg: MailMessage, fromAddress: string): SmtpMail {
  const person = (a: { email: string; name?: string }) => ({ address: a.email, name: a.name ?? '' });
  return {
    from: { address: fromAddress, name: msg.from.name ?? '' },
    to: person(msg.to),
    ...(msg.replyTo ? { replyTo: person(msg.replyTo) } : {}),
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    attachments: msg.attachments.map((a) => ({
      filename: a.filename,
      content: bytesToBase64(a.content),
      encoding: 'base64',
      contentType: a.contentType,
    })),
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

export function interpretSmtpInfo(info: SmtpInfo): SendResult {
  if (info.accepted.length === 0 || info.rejected.length > 0) {
    return { ok: false, error: 'SMTP: serwer nie przyjął odbiorcy', retryable: false };
  }
  return { ok: true, id: info.messageId?.slice(0, 200) ?? null };
}

/** Tylko kody z błędu: treść wyjątku i odpowiedź serwera mogą zawierać adres rozmówcy lub dane logowania. */
export function interpretSmtpError(e: unknown): SendResult {
  const { code, responseCode } = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  const status = typeof responseCode === 'number' ? responseCode : null;
  const label = status === null ? 'SMTP' : `SMTP ${status}`;

  if (code === 'EAUTH') return { ok: false, error: `${label}: odrzucone logowanie`, retryable: false };
  if (status !== null && status >= 500) return { ok: false, error: `${label}: wiadomość odrzucona`, retryable: false };
  if (status !== null && status >= 400) return { ok: false, error: `${label}: chwilowa odmowa serwera`, retryable: true };
  if (code === 'ETIMEDOUT') return { ok: false, error: `${label}: przekroczono limit czasu`, retryable: true };
  return { ok: false, error: `${label}: brak połączenia`, retryable: true };
}
