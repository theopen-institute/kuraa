// A server's settings, changed from the app by its owner (0638): kept in settings.json with who changed what; a setting
// its command line gave refused; accounts refused without mail; the SMTP password kept, never shown. Asked of the
// server as its people: shown to its owner and admins, changed, restarted and a workspace let go of by its owner alone,
// and the changes and letting go by the owner's identity, not a device of theirs.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { personKeys, serverAdds, type AddRequest, type IdentitySigner } from '@kuraa-writer/host';
import { Paired } from '../src/paired.js';
import { ServerSettingsFile, defaultDeviceMemory, mayHaveDevice, readServerSettings, smtpAddress, smtpParts, startingSettings, type DevicesFor } from '../src/settings.js';
import { carryDeviceSwitches, switchedComponents } from '../src/deviceSwitchesCarried.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-server-settings-${name}-`));
  dirs.push(d);
  return d;
};

const ada = { id: 'a'.repeat(64), name: 'Ada' };

/** A port nothing listens on: a mail server there refuses at once. */
async function closedPort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as { port: number }).port;
  await new Promise((r) => s.close(r));
  return port;
}

describe('server settings (0638)', () => {
  it('an SMTP address made from its parts and read back, its user and password encoded', () => {
    const url = smtpAddress({ host: 'smtp.example.org', port: 587, user: 'postmaster@mg.example.org', password: 'p@ss:w/rd' });
    expect(url).toBe('smtp://postmaster%40mg.example.org:p%40ss%3Aw%2Frd@smtp.example.org:587');
    expect(smtpParts(url)).toEqual({ host: 'smtp.example.org', port: 587, user: 'postmaster@mg.example.org', secure: false, password: true, passwordText: 'p@ss:w/rd' });
    expect(smtpParts(smtpAddress({ host: 'mail.example.org', port: 465, user: '', password: '', secure: true }))).toMatchObject({ secure: true, user: '', password: false });
    expect(smtpParts('https://example.org')).toBeNull();
  });

  it('kept with who changed which; refused where its command line set it, or accounts would have no mail; the password kept and never shown', async () => {
    const data = tmp('change');
    const logged: string[] = [];
    const s = new ServerSettingsFile({ data, fixed: ['keepRemovedDays'], applied: { keepRemovedDays: 30 }, web: true, released: true, log: (m) => logged.push(m) });
    expect(s.shown()).toMatchObject({ name: null, accounts: false, keepRemovedDays: 30, devicesFor: 'members', autoUpdate: false, fixed: ['keepRemovedDays'], pending: [], canRestart: false, changes: [] });

    // A setting its command line gave, and anything unknown: refused, nothing kept.
    await expect(s.change({ keepRemovedDays: 3 }, ada)).rejects.toThrow(/command line/);
    await expect(s.change({ colour: 'red' }, ada)).rejects.toThrow(/Not a change/);
    await expect(s.change({ mailFrom: 'not an address' }, ada)).rejects.toThrow(/Not an address/);
    // Accounts without mail would keep it from sending passcodes.
    await expect(s.change({ accounts: true }, ada)).rejects.toThrow(/Set a mail server/);
    expect(readServerSettings(data)).toEqual({ v: 1, settings: {}, changes: [] });

    // Named, with mail and accounts: kept, with who changed which, and pending until it starts again.
    const shown = await s.change({ name: ' Lab ', mailFrom: 'Kuraa <kuraa@example.org>', smtp: { host: 'SMTP.Example.org', port: 587, user: 'kuraa', password: 'secret' }, accounts: true, accountDomains: ['Example.org', 'example.org'] }, ada);
    expect(shown).toMatchObject({ name: 'Lab', accounts: true, accountDomains: ['example.org'], mailFrom: 'Kuraa <kuraa@example.org>', smtp: { host: 'smtp.example.org', port: 587, user: 'kuraa', secure: false, password: true } });
    expect(shown.pending.sort()).toEqual(['accountDomains', 'accounts', 'mailFrom', 'name', 'smtp']);
    expect(shown.changes).toEqual([{ at: expect.any(Number), by: ada, what: ['name', 'accounts', 'accountDomains', 'mailFrom', 'smtp'] }]);
    // The password never said back to the app, nor in its log.
    expect(JSON.stringify(shown)).not.toContain('secret');
    expect(logged.join('\n')).not.toContain('secret');
    expect(readServerSettings(data).settings.smtp).toBe('smtp://kuraa:secret@smtp.example.org:587');

    // The mail server's port changed, its password left out: kept, as the server and user are the same.
    await s.change({ smtp: { host: 'smtp.example.org', port: 2525, user: 'kuraa' } }, ada);
    expect(readServerSettings(data).settings.smtp).toBe('smtp://kuraa:secret@smtp.example.org:2525');
    // Another user: not given the password kept.
    await s.change({ smtp: { host: 'smtp.example.org', port: 2525, user: 'other' } }, ada);
    expect(readServerSettings(data).settings.smtp).toBe('smtp://other@smtp.example.org:2525');
    // Nothing changed: nothing kept. Changed again by the same person within ten minutes: one line, its keys together
    // (0947), as the app saves each setting as it is changed.
    expect((await s.change({ name: 'Lab' }, ada)).changes).toEqual([{ at: expect.any(Number), by: ada, what: ['name', 'accounts', 'accountDomains', 'mailFrom', 'smtp'] }]);
    expect((await s.change({ deviceMemory: 1024 }, ada)).changes).toEqual([{ at: expect.any(Number), by: ada, what: ['name', 'accounts', 'accountDomains', 'mailFrom', 'smtp', 'deviceMemory'] }]);
    // By someone else, or later: a line of its own.
    const bea = { id: 'b'.repeat(64), name: 'Bea' };
    expect((await s.change({ deviceMemory: 2048 }, bea)).changes.map((c) => c.by.name)).toEqual(['Bea', 'Ada']);
    const file = readServerSettings(data);
    writeFileSync(join(data, 'settings.json'), JSON.stringify({ ...file, changes: file.changes.map((c) => ({ ...c, at: c.at - 11 * 60_000 })) }));
    expect((await s.change({ deviceMemory: 1024 }, bea)).changes.map((c) => c.by.name)).toEqual(['Bea', 'Bea', 'Ada']);
    // Put back: the name its default again.
    expect((await s.change({ name: null }, ada)).name).toBeNull();

    // As it next starts: accounts left out where it has no web side, or no mail.
    expect(startingSettings(data, { web: true })).toMatchObject({ accounts: true });
    const said: string[] = [];
    expect(startingSettings(data, { web: false, log: (m) => said.push(m) }).accounts).toBeUndefined();
    expect(said).toEqual([expect.stringMatching(/no web side/)]);
    // Without a web side, accounts cannot be turned on.
    const headless = new ServerSettingsFile({ data: tmp('headless'), fixed: [], applied: {}, web: false, released: false });
    await expect(headless.change({ accounts: true }, ada)).rejects.toThrow(/web side/);

    // A file there not readable as settings: refused, saying which and why, and nothing written over it (0832); never
    // taken for none, which started the server with every setting at its default.
    writeFileSync(join(data, 'settings.json'), '{ not json');
    expect(() => readServerSettings(data)).toThrow(/settings\.json\) could not be read/);
    expect(() => startingSettings(data, { web: true })).toThrow(/could not be read/);
    writeFileSync(join(data, 'settings.json'), JSON.stringify({ v: 1, settings: { keepRemovedDays: 'seven' }, changes: [] }));
    // One setting of the wrong kind is left out alone, as before: the rest read.
    expect(readServerSettings(data).settings.keepRemovedDays).toBeUndefined();
    expect(readFileSync(join(data, 'settings.json'), 'utf8')).toContain('seven');
  });

  it('who may use it as a device (0950): anyone in its workspaces till set, kept only where not the default, refused if not one of the four', async () => {
    const data = tmp('devices-for');
    const s = new ServerSettingsFile({ data, fixed: [], applied: {}, web: true, released: true });
    expect(s.shown().devicesFor).toBe('members');
    expect((await s.change({ devicesFor: 'admins' }, ada)).devicesFor).toBe('admins');
    expect(readServerSettings(data).settings.devicesFor).toBe('admins');
    await expect(s.change({ devicesFor: 'everyone' }, ada)).rejects.toThrow(/Not a change/);
    // Anyone using Kuraa (0952 amended): kept as it is, and said to be understood, so an app offers it.
    expect(s.shown().devicesForAnyone).toBe(true);
    expect((await s.change({ devicesFor: 'anyone' }, ada)).devicesFor).toBe('anyone');
    expect(readServerSettings(data).settings.devicesFor).toBe('anyone');
    expect((await s.change({ devicesFor: 'members' }, ada)).devicesFor).toBe('members');
    expect(readServerSettings(data).settings).toEqual({});
  });

  it('the server devices’ switches before 0950, kept off or given off: their components set always off for its people, the switches gone; once', async () => {
    const data = tmp('switches');
    writeFileSync(join(data, 'settings.json'), JSON.stringify({ v: 1, settings: { name: 'Lab', deviceBackups: false, seatCredentials: true }, changes: [{ at: 1, by: ada, what: ['deviceBackups'] }, { at: 2, by: ada, what: ['name'] }] }));
    const said: string[] = [];
    expect(await carryDeviceSwitches(data, {}, (m) => said.push(m))).toEqual(['sync-git']);
    expect(JSON.parse(readFileSync(join(data, 'for-people.json'), 'utf8')).components).toEqual({ 'sync-git': { on: false, fixed: true } });
    expect(JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8')).settings).toEqual({ name: 'Lab' });
    // The changes named only switches gone: left out as read.
    expect(readServerSettings(data).changes).toEqual([{ at: 2, by: ada, what: ['name'] }]);
    expect(said).toEqual([expect.stringMatching(/sync-git set always off/)]);
    // Again: nothing more.
    await carryDeviceSwitches(data, {}, (m) => said.push(m));
    expect(said).toHaveLength(1);
    // Given off on the command line: the kinds of device too, where its owner set them no other way.
    const kinds = switchedComponents().credentials;
    expect(kinds.length).toBeGreaterThan(0);
    expect(await carryDeviceSwitches(data, { credentials: true })).toEqual(kinds);
    expect(Object.keys(JSON.parse(readFileSync(join(data, 'for-people.json'), 'utf8')).components).sort()).toEqual(['sync-git', ...kinds].sort());
  });

  it('the memory of each server device’s process (0795): shown as in use, its default till set; refused out of bounds; put back by null', async () => {
    const data = tmp('memory');
    const s = new ServerSettingsFile({ data, fixed: [], applied: {}, web: true, released: true });
    expect(s.shown().deviceMemory).toBe(defaultDeviceMemory());
    expect(defaultDeviceMemory()).toBeGreaterThanOrEqual(512);
    expect(defaultDeviceMemory()).toBeLessThanOrEqual(2048);
    expect((await s.change({ deviceMemory: 1024 }, ada)).deviceMemory).toBe(1024);
    expect(readServerSettings(data).settings.deviceMemory).toBe(1024);
    expect(s.shown().pending).toContain('deviceMemory');
    await expect(s.change({ deviceMemory: 100 }, ada)).rejects.toThrow(/Not a change/);
    await expect(s.change({ deviceMemory: 1.5 }, ada)).rejects.toThrow(/Not a change/);
    expect((await s.change({ deviceMemory: null }, ada)).deviceMemory).toBe(defaultDeviceMemory());
    // Given on its command line (--device-memory): changed only there.
    const flagged = new ServerSettingsFile({ data: tmp('memory-flag'), fixed: ['deviceMemory'], applied: { deviceMemory: 768 }, web: true, released: true });
    expect(flagged.shown().deviceMemory).toBe(768);
    await expect(flagged.change({ deviceMemory: 1024 }, ada)).rejects.toThrow(/command line/);
  });

  it('reports taken (0936): on and off at once, never pending a restart; refused without a web side', async () => {
    const data = tmp('reports');
    const s = new ServerSettingsFile({ data, fixed: [], applied: {}, web: true, released: true });
    expect(s.shown().reports).toBe(false);
    const on = await s.change({ reports: true }, ada);
    expect(on.reports).toBe(true);
    expect(on.pending).not.toContain('reports');
    expect(readServerSettings(data).settings).not.toHaveProperty('reports');
    expect(new ServerSettingsFile({ data, fixed: [], applied: {}, web: true, released: true }).shown().reports).toBe(true);
    expect((await s.change({ reports: false }, ada)).reports).toBe(false);
    const headless = new ServerSettingsFile({ data: tmp('reports-headless'), fixed: [], applied: {}, web: false, released: true });
    await expect(headless.change({ reports: true }, ada)).rejects.toThrow(/web side/);
  });

  it('a test mail: refused without a mail server, or to no address; said why where the mail server is not reached', async () => {
    const data = tmp('mail');
    const s = new ServerSettingsFile({ data, fixed: [], applied: {}, web: true, released: false });
    await expect(s.testMail('ada@example.org')).rejects.toThrow(/Set a mail server/);
    await s.change({ mailFrom: 'kuraa@example.org', smtp: { host: '127.0.0.1', port: await closedPort(), user: '' } }, ada);
    await expect(s.testMail('nobody')).rejects.toThrow(/Not an email address/);
    await expect(s.testMail('ada@example.org')).rejects.toThrow(/ECONNREFUSED|connect/i);
  });

  it('shown to its owner and admins; changed, restarted and a workspace let go of by its owner, as their identity', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const keys = await personKeys();
    const owner = await keys.createPerson('Ada', join(tmp('ada'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob'), 'person.json'));
    const dev = crypto.keyPair();
    const laptop: IdentitySigner = { name: 'Ada', events: owner.events, secretKey: null, device: { key: dev, vouched: keys.vouchFor(owner, dev.publicKey.toString('hex'), 'Laptop') } };
    const data = tmp('data');
    let restarted = 0;
    const left: string[] = [];
    const settings = new ServerSettingsFile({ data, fixed: [], applied: {}, web: false, released: false, restart: () => restarted++ });
    const about = { release: '0.27.0', started: 1, service: true, disk: null, workspaces: [] };
    const paired = new Paired({ data, signing: crypto.keyPair(), name: 'Shelf', join: async () => undefined, settings, about: async () => about, leave: async (w) => void left.push(w) });
    await paired.people.start();
    const ask = (r: AddRequest, as: IdentitySigner) => {
      const h = crypto.randomBytes(32);
      return paired.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, as))), h)!);
    };
    // Ada its owner, Bob an admin.
    const claim = newClaim();
    await paired.people.offerClaim(claim, 'person', Date.now() + 60_000);
    expect(await ask({ t: 'claim', claim }, owner)).toEqual({ t: 'claimed', role: 'owner', name: 'Shelf' });
    const words = newClaim();
    await paired.people.offerClaim(words, 'admin', Date.now() + 60_000);
    expect(await ask({ t: 'claim', claim: words }, bob)).toEqual({ t: 'claimed', role: 'admin', name: 'Shelf' });

    // Both see them, and how it stands; from a device too.
    for (const who of [owner, bob, laptop]) {
      expect(await ask({ t: 'settings' }, who)).toMatchObject({ t: 'settings', settings: { name: null, canRestart: true } });
      expect(await ask({ t: 'about' }, who)).toEqual({ t: 'about', about, name: 'Shelf' });
    }

    // An admin changes nothing.
    for (const r of [{ t: 'set-settings', change: { name: 'Mine' } }, { t: 'restart' }, { t: 'leave', workspace: 'f'.repeat(32) }, { t: 'test-mail', to: 'bob@example.org' }] as AddRequest[]) {
      expect(await ask(r, bob)).toEqual({ t: 'refused', message: expect.stringMatching(/only the server’s owner/) });
    }
    // The owner's device neither changes them nor lets a workspace go: her identity does.
    expect(await ask({ t: 'set-settings', change: { name: 'Lab' } }, laptop)).toEqual({ t: 'refused', message: expect.stringMatching(/needs your identity/) });
    expect(await ask({ t: 'leave', workspace: 'f'.repeat(32) }, laptop)).toEqual({ t: 'refused', message: expect.stringMatching(/needs your identity/) });
    expect(await ask({ t: 'set-settings', change: { name: 'Lab' } }, owner)).toMatchObject({ t: 'settings', settings: { name: 'Lab', pending: ['name'], changes: [{ by: { id: owner.id, name: 'Ada' }, what: ['name'] }] } });
    expect(JSON.parse(readFileSync(join(data, 'settings.json'), 'utf8')).settings).toEqual({ name: 'Lab' });
    // Its answers say the name it started with until it starts again with the new one (0645).
    expect(await ask({ t: 'people' }, owner)).toMatchObject({ t: 'people', name: 'Shelf' });
    // Refused as the settings refuse it, with why (thrown: its listener answers it as the refusal, serverAdd.ts).
    await expect(ask({ t: 'set-settings', change: { keepRemovedDays: -1 } }, owner)).rejects.toThrow(/Not a change/);
    expect(await ask({ t: 'leave', workspace: 'f'.repeat(32) }, owner)).toEqual({ t: 'done', name: 'Shelf' });
    expect(left).toEqual(['f'.repeat(32)]);

    // Restarted from her device: answered first, then restarted.
    expect(await ask({ t: 'restart' }, laptop)).toEqual({ t: 'done', name: 'Shelf' });
    expect(restarted).toBe(0);
    await expect.poll(() => restarted, { timeout: 5000 }).toBe(1);
  });

  it('a newer release said to its owner and admins; taken by its owner, and restarted to where a service runs it (0951)', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const keys = await personKeys();
    const owner = await keys.createPerson('Ada', join(tmp('ada'), 'person.json'));
    const bob = await keys.createPerson('Bob', join(tmp('bob'), 'person.json'));
    let restarted = 0;
    let placed: string | null = null;
    let cannot: string | null = null;
    const releases = { newer: () => (placed ? null : '0.36.0'), placed: () => placed, cannot: () => cannot, update: async () => (placed = '0.36.0') };
    const make = (name: string, restart?: () => void) => {
      const data = tmp(name);
      return new Paired({ data, signing: crypto.keyPair(), name, release: '0.35.0', join: async () => undefined, releases, settings: new ServerSettingsFile({ data, fixed: [], applied: {}, web: false, released: true, ...(restart ? { restart } : {}) }) });
    };
    const service = make('Shelf', () => restarted++);
    const byHand = make('Desk');
    const ask = (p: Paired, r: AddRequest, as: IdentitySigner) => {
      const h = crypto.randomBytes(32);
      return p.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, as))), h)!);
    };
    for (const p of [service, byHand]) {
      await p.people.start();
      const claim = newClaim();
      await p.people.offerClaim(claim, 'person', Date.now() + 60_000);
      await ask(p, { t: 'claim', claim }, owner);
      const words = newClaim();
      await p.people.offerClaim(words, 'admin', Date.now() + 60_000);
      await ask(p, { t: 'claim', claim: words }, bob);
    }
    // Said with its people, to its owner and admins alike.
    for (const who of [owner, bob]) expect(await ask(service, { t: 'people' }, who)).toMatchObject({ t: 'people', release: '0.35.0', newer: '0.36.0' });
    // An admin does not update it.
    expect(await ask(service, { t: 'update' }, bob)).toEqual({ t: 'refused', message: expect.stringMatching(/only the server’s owner/) });
    // Built without the release key: refused, with why.
    cannot = 'built without the release key';
    expect(await ask(service, { t: 'update' }, owner)).toEqual({ t: 'refused', message: 'built without the release key' });
    cannot = null;
    // Its owner's: put in place, answered, then restarted to.
    expect(await ask(service, { t: 'update' }, owner)).toEqual({ t: 'updated', version: '0.36.0', restarting: true, name: 'Shelf' });
    expect(restarted).toBe(0);
    await expect.poll(() => restarted, { timeout: 5000 }).toBe(1);
    expect(await ask(service, { t: 'people' }, owner)).not.toHaveProperty('newer');
    // Started by hand: put in place, for its next start, and not restarted.
    expect(await ask(byHand, { t: 'update' }, owner)).toEqual({ t: 'updated', version: '0.36.0', restarting: false, name: 'Desk' });
    // From the repository (no releases): said how it is updated instead.
    const repo = new Paired({ data: tmp('repo'), signing: crypto.keyPair(), name: 'Repo', join: async () => undefined, settings: new ServerSettingsFile({ data: tmp('repo-data'), fixed: [], applied: {}, web: false, released: false }) });
    await repo.people.start();
    const claim = newClaim();
    await repo.people.offerClaim(claim, 'person', Date.now() + 60_000);
    await ask(repo, { t: 'claim', claim }, owner);
    expect(await ask(repo, { t: 'update' }, owner)).toEqual({ t: 'refused', message: expect.stringMatching(/git pull/) });
    expect(await ask(repo, { t: 'people' }, owner)).not.toHaveProperty('newer');
  });

  it('started by hand: not restarted from the app; an older server without settings says to update it', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const owner = await (await personKeys()).createPerson('Ada', join(tmp('ada'), 'person.json'));
    const data = tmp('data');
    const paired = new Paired({ data, signing: crypto.keyPair(), name: 'Shelf', join: async () => undefined, settings: new ServerSettingsFile({ data, fixed: [], applied: {}, web: false, released: false }) });
    const bare = new Paired({ data: tmp('bare'), signing: crypto.keyPair(), name: 'Bare', join: async () => undefined });
    for (const p of [paired, bare]) {
      await p.people.start();
      const claim = newClaim();
      await p.people.offerClaim(claim, 'person', Date.now() + 60_000);
      const h = crypto.randomBytes(32);
      await p.answer({ t: 'claim', claim }, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, owner))), h)!);
    }
    const ask = (p: Paired, r: AddRequest) => {
      const h = crypto.randomBytes(32);
      return p.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, owner))), h)!);
    };
    expect(await ask(paired, { t: 'restart' })).toEqual({ t: 'refused', message: expect.stringMatching(/started by hand/) });
    expect(await ask(bare, { t: 'settings' })).toEqual({ t: 'refused', message: expect.stringMatching(/update it/) });
  });
});

describe('who may have this server as a device (0950)', () => {
  it('is one rule, asked as one is made and as it is used (1000 S7)', async () => {
    const who = (role: boolean, account: boolean, member: boolean) => ({ role: () => role, account: async () => account, member: async () => member });
    // [setting, asked, role, account, member] → may
    const table: [DevicesFor | undefined, 'make' | 'use', boolean, boolean, boolean, boolean][] = [
      [undefined, 'make', false, false, true, true], [undefined, 'make', false, true, false, false], [undefined, 'make', true, false, false, true],
      ['anyone', 'make', false, false, false, true], ['anyone', 'use', false, false, false, true],
      ['admins', 'make', true, false, false, true], ['admins', 'make', false, true, true, false],
      ['none', 'make', true, true, true, false],
      ['members', 'use', false, false, false, true],
      ['admins', 'use', true, false, false, true], ['admins', 'use', false, true, false, true], ['admins', 'use', false, false, true, false],
      ['none', 'use', true, false, true, false], ['none', 'use', false, true, false, true],
    ];
    for (const [d, asked, role, account, member, may] of table) expect(await mayHaveDevice(d, asked, who(role, account, member)), `${d} ${asked} ${role} ${account} ${member}`).toBe(may);
    // Anyone using Kuraa: asked of no one.
    const none = { role: () => { throw new Error('asked'); }, account: () => Promise.reject(new Error('asked')), member: () => Promise.reject(new Error('asked')) };
    expect(await mayHaveDevice('anyone', 'make', none)).toBe(true);
  });
});
