// Invitations (0639): someone invited by a server's owner, mailed a link that opens Kuraa with their address and name
// filled in; the invitation a proof of the address, as a passcode is, until an account is made at it. Accounts by
// invitation alone: a passcode to make one mailed only to an address invited, the answer the same. And the passcode's
// mail carries a link with it filled in.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requestKey } from '../../host/src/peers/holder.js';
import { Accounts, INVITATION_MS, type AccountRefused, type AccountsOptions } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';

const dirs: string[] = [];
const before = process.env.KURAA_PERSON;
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  process.env.KURAA_PERSON = before;
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-invitations-'));
  dirs.push(d);
  return d;
};

function accounts(o: Partial<AccountsOptions> = {}) {
  const mails: Mail[] = [];
  const clock = { now: 1_000_000 };
  const file = join(tmp(), 'accounts.json');
  const a = new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: 'ee'.repeat(32), name: 'Field server', origin: 'https://field.example.org', now: () => clock.now, ...o });
  return { a, mails, clock, file };
}

const ada = { id: 'a'.repeat(64), name: 'Ada' };
const refusal = (status: number) => expect.objectContaining({ status }) as unknown as AccountRefused;

/** What a link in a mail carries after `#`, at the server's sign-in page under `/auth/<kind>`. */
function linkIn(m: Mail, kind: 'invitation' | 'passcode'): URLSearchParams {
  const url = new RegExp(`https://field\\.example\\.org/auth/${kind}#(\\S+)`).exec(m.text)?.[1];
  expect(url, `a link to /auth/${kind} in “${m.subject}”`).toBeTruthy();
  return new URLSearchParams(url!);
}

async function device() {
  const file = join(tmp(), 'person.json');
  process.env.KURAA_PERSON = file;
  const asked = await requestKey(file);
  return { signing: asked.key.publicKey.toString('hex'), name: 'Laptop' };
}

describe('invitations (0639)', { timeout: 60_000 }, () => {
  it('invited, mailed a link that proves the address; the account made by it, the invitation gone; one with an account refused', async () => {
    const x = accounts();
    const shown = await x.a.invite({ email: ' Bea@Example.org ', name: 'Bea Lane' }, ada);
    expect(shown).toEqual({ email: 'bea@example.org', name: 'Bea Lane', by: ada, made: x.clock.now, expires: x.clock.now + INVITATION_MS });
    expect(x.mails).toHaveLength(1);
    expect(x.mails[0]).toMatchObject({ to: 'bea@example.org', subject: 'Ada invited you to Field server' });
    const said = linkIn(x.mails[0]!, 'invitation');
    expect({ email: said.get('email'), name: said.get('name') }).toEqual({ email: 'bea@example.org', name: 'Bea Lane' });
    const invite = said.get('invite')!;
    // Its token kept only as a hash.
    expect(readFileSync(x.file, 'utf8')).not.toContain(invite);
    expect(await x.a.invitations()).toEqual([shown]);

    // A wrong token, or another address: refused alike.
    await expect(x.a.acceptInvitation({ email: 'bea@example.org', invite: 'x'.repeat(32) })).rejects.toEqual(refusal(404));
    await expect(x.a.acceptInvitation({ email: 'cy@example.org', invite })).rejects.toEqual(refusal(404));
    // Its link taken: a proof of the address, and the name, as often as asked until an account is made.
    const first = await x.a.acceptInvitation({ email: 'Bea@example.org', invite });
    expect(first).toEqual({ proof: expect.any(String), expires: expect.any(Number), name: 'Bea Lane' });
    const { proof } = await x.a.acceptInvitation({ email: 'bea@example.org', invite });
    await x.a.create({ proof, password: 'a long enough password', name: 'Bea', device: await device() });
    expect((await x.a.list()).map((a) => a.email)).toEqual(['bea@example.org']);
    // Made: the invitation no longer works, nor is listed.
    await expect(x.a.acceptInvitation({ email: 'bea@example.org', invite })).rejects.toEqual(refusal(409));
    expect(await x.a.invitations()).toEqual([]);
    // An address with an account is not invited.
    x.clock.now += 61_000;
    await expect(x.a.invite({ email: 'bea@example.org', name: '' }, ada)).rejects.toEqual(refusal(409));
  });

  it('sent again with a new link (the old one no longer works); called off; run out after two weeks; kept across a restart', async () => {
    const x = accounts();
    await x.a.invite({ email: 'cy@example.org', name: 'Cy' }, ada);
    const old = linkIn(x.mails.at(-1)!, 'invitation').get('invite')!;
    // Mailed at most once a minute.
    await expect(x.a.resendInvitation('cy@example.org', ada)).rejects.toEqual(refusal(429));
    x.clock.now += 61_000;
    const again = await x.a.resendInvitation('cy@example.org', ada);
    expect(again.made).toBe(x.clock.now);
    const fresh = linkIn(x.mails.at(-1)!, 'invitation').get('invite')!;
    await expect(x.a.acceptInvitation({ email: 'cy@example.org', invite: old })).rejects.toEqual(refusal(404));
    // Read again from its file, as after a restart.
    const reread = new Accounts({ file: x.file, mail: async () => undefined, serverKey: 'ee'.repeat(32), name: 'Field server', origin: 'https://field.example.org', now: () => x.clock.now });
    await expect(reread.acceptInvitation({ email: 'cy@example.org', invite: fresh })).resolves.toMatchObject({ name: 'Cy' });
    // Two weeks on: no longer works (still listed, for its owner to send again or call off).
    x.clock.now += INVITATION_MS + 1;
    await expect(x.a.acceptInvitation({ email: 'cy@example.org', invite: fresh })).rejects.toEqual(refusal(404));
    expect(await x.a.invitations()).toHaveLength(1);
    expect(await x.a.cancelInvitation('cy@example.org')).toEqual({ cancelled: true });
    expect(await x.a.cancelInvitation('cy@example.org')).toEqual({ cancelled: false });
    expect(await x.a.invitations()).toEqual([]);
    expect(JSON.parse(readFileSync(x.file, 'utf8'))).toEqual({ accounts: {} });
  });

  it('by invitation alone: a passcode to make an account mailed only to an address invited, answered alike; domains still hold', async () => {
    const x = accounts({ byInvitation: true, domains: ['example.org'] });
    expect(x.a.offered).toMatchObject({ byInvitation: true });
    const asked = await x.a.passcode('dee@example.org', 'make');
    expect(asked).toEqual({ id: expect.any(String), expires: expect.any(Number) });
    expect(x.mails.at(-1)).toMatchObject({ to: 'dee@example.org', subject: 'Accounts on Field server are by invitation' });
    expect(x.mails.at(-1)!.text).not.toMatch(/\b\d{8}\b/);
    // Invited: a passcode is mailed, so the address can be typed in Kuraa too, without the link.
    x.clock.now += 61_000;
    await x.a.invite({ email: 'dee@example.org', name: 'Dee' }, ada);
    x.clock.now += 61_000;
    const { id } = await x.a.passcode('dee@example.org', 'make');
    const code = /\b(\d{8})\b/.exec(x.mails.at(-1)!.text)?.[1];
    expect(code).toBeTruthy();
    await expect(x.a.confirm(id, code)).resolves.toMatchObject({ proof: expect.any(String) });
    // An address at another domain is not invited.
    await expect(x.a.invite({ email: 'eve@elsewhere.org', name: '' }, ada)).rejects.toEqual(refusal(403));
  });

  it('a passcode mailed with a link that fills it in: the address, its id, the passcode and what for', async () => {
    const x = accounts();
    const { id } = await x.a.passcode('fay@example.org', 'make');
    const m = x.mails.at(-1)!;
    const said = linkIn(m, 'passcode');
    expect({ email: said.get('email'), id: said.get('id'), for: said.get('for') }).toEqual({ email: 'fay@example.org', id, for: 'make' });
    expect(said.get('code')).toBe(/\b(\d{8})\b/.exec(m.text)?.[1]);
  });
});
