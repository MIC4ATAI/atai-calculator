// Połączenie SMTP dla Edge Functions. Cała logika (konfiguracja, ładunek, interpretacja błędów) jest w
// src/email/smtp.ts i ma testy w Vitest; tu tylko biblioteka.
import nodemailer from 'nodemailer';
import type { SmtpSend } from '../../../src/email/smtp.ts';

export const sendSmtp: SmtpSend = async ({ timeoutMs, ...config }, mail) => {
  // Bez `logger`/`debug`: dziennik SMTP zawierałby adres rozmówcy i dane logowania.
  const transport = nodemailer.createTransport({
    ...config,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  });
  try {
    return await transport.sendMail(mail);
  } finally {
    transport.close();
  }
};
