// Mail a server sends (0611): to the addresses of its accounts, and only for them (a passcode, an account made). By
// Nodemailer, to the SMTP server whoever runs it names (`--smtp smtp://user:password@host:587`, `--mail-from`); a
// test's mailer in its place.

/** One mail: plain text, to one address. */
export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/** How mail is sent: by SMTP, or a test's. Rejects when it could not be handed over. */
export type Mailer = (mail: Mail) => Promise<void>;

/** An address to send mail from: kuraa@example.org, or "Kuraa <kuraa@example.org>". */
export const isMailFrom = (from: string): boolean => /^[^\s@<>]+@[^\s@<>]+$/.test(from) || /<[^\s@<>]+@[^\s@<>]+>$/.test(from);

/** Mail sent by SMTP (`--smtp`), from `--mail-from`; checked once, as the server starts, so a wrong one is said then. */
export async function smtpMailer(url: string, from: string, log?: (m: string) => void): Promise<{ send: Mailer; close(): void }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`--smtp takes an address such as smtp://user:password@mail.example.org:587, not "${url}"`);
  }
  if (parsed.protocol !== 'smtp:' && parsed.protocol !== 'smtps:') throw new Error('--smtp takes an smtp:// or smtps:// address');
  if (!isMailFrom(from)) throw new Error(`--mail-from takes an address (kuraa@example.org, or "Kuraa <kuraa@example.org>"), not "${from}"`);
  const { createTransport } = await import('nodemailer');
  const transport = createTransport(url);
  // Not fatal: the server is still of use while its mail server is down, and says so.
  await transport.verify().catch((e: Error) => log?.(`mail: ${parsed.host} did not answer (${e.message}); passcodes cannot be sent until it does`));
  return {
    send: async (m) => {
      await transport.sendMail({ from, to: m.to, subject: m.subject, text: m.text });
    },
    close: () => transport.close(),
  };
}
