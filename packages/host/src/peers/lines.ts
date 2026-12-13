// The lines one computer hands another, pasted or carried by pairing words (0665): `kuraa-<kind>:` and, after it, what
// it carries as JSON in base64url (an identity, a recovery key, a device's request, a server). One way to write and read
// them, so each kind says only what it carries. An invite link is not one of these: its fields are its own (invite.ts).
// The browser reads a recovery key's line by itself (apps/web recoveryKey.ts), as it has no Buffer.

/** `value` as a line of `prefix` (`kuraa-recovery`, `kuraa-device`…): the prefix, a colon, its JSON in base64url. */
export function lineOf(prefix: string, value: unknown): string {
  return `${prefix}:${Buffer.from(JSON.stringify(value)).toString('base64url')}`;
}

/** What a line of `prefix` carries: an object, or null where the text is no such line, or what it carries is no object. */
export function readLine(text: string, prefix: string): Record<string, unknown> | null {
  const t = text.trim();
  if (!t.startsWith(`${prefix}:`)) return null;
  const body = t.slice(prefix.length + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
  try {
    const v: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
