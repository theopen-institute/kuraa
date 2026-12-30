// Reports (0936): a device's logs made into a report, packed and sealed to an inbox's key, and opened there; the hub's
// sent by themselves, each day and after an unexpected stop, only where its person turned that on.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { homeAsTilde, LOG_TAIL, makeReport, packReport, reportsOrigin, sealReport, sendReport, unpackReport, withoutOthers, type Report } from '../src/reports.js';
import { openReport, xwingMake } from '../src/signerCore.js';
import { HubReports } from '../src/hub-reports.js';

const dirs: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-reports-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const given = { why: 'asked' as const, console: ['[error] it broke'], device: { name: 'Laptop', release: '0.34.1', platform: 'darwin arm64', system: 'Darwin 27.0.0' }, workspaces: [{ id: 'notes', name: 'Notes' }] };

/** An inbox's key, and a fetch that answers as an inbox does: the reports it was sent, opened. */
function inbox() {
  const key = xwingMake();
  const got: Report[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    if (url.endsWith('/reports/key')) return Response.json({ key: key.publicKey.toString('hex') });
    const packed = openReport(key.secretKey, Buffer.from(init!.body as Uint8Array));
    const r = packed && (await unpackReport(packed));
    if (!r) return Response.json({ error: 'Not a report' }, { status: 400 });
    got.push(r);
    return Response.json({ id: `r${got.length}` }, { status: 201 });
  }) as typeof fetch;
  return { key, got, f };
}

describe('a report', () => {
  it('takes the end of each log, from a line’s start, the home folder said as ~, and leaves out a log not there', async () => {
    const d = temp();
    const now = join(d, 'kuraa.log');
    const filler = `${'x'.repeat(99)}\n`.repeat(Math.ceil((LOG_TAIL + 5000) / 100));
    writeFileSync(now, `${filler}2026-12-19 opened /Users/ada/Kuraa Workspaces/notes\n`);
    const r = await makeReport([now, join(d, 'kuraa.old.log')], { ...given, what: '  It froze.  ' }, '/Users/ada');
    expect(r.logs.map((l) => l.name)).toEqual(['kuraa.log']);
    const text = r.logs[0]!.text;
    expect(text.length).toBeLessThanOrEqual(LOG_TAIL);
    expect(text.startsWith('x'.repeat(99))).toBe(true);
    expect(text.endsWith('opened ~/Kuraa Workspaces/notes\n')).toBe(true);
    expect(r.what).toBe('It froze.');
    expect(homeAsTilde('/Users/ada/x and /Users/ada', '/Users/ada')).toBe('~/x and ~');
  });

  it('holds none of the lines of the device’s other people, where several use it (0998)', async () => {
    // Ada and Grace on one device, its one log: each one's workspaces and settings, and the device's own lines.
    const log = [
      '2026-12-21T09:00:00.000Z [desktop] hub started\n',
      '2026-12-21T09:00:01.000Z [hub] [field-notes] open: Field notes\n',
      '2026-12-21T09:00:02.000Z [hub] [garden] open: Garden\n',
      '2026-12-21T09:00:03.000Z [hub] [your settings, 8340745a] peers: iPhone runs a newer kuraa\n',
      '2026-12-21T09:00:04.000Z [hub] [your settings, 1639a0b6] peers: Laptop answered\n',
      '2026-12-21T09:00:05.000Z [hub] [field-notes] could not save: Error: disk full\n',
      '    at save (file:///x.mjs:1:1)\n',
      '    at go (file:///x.mjs:2:2)\n',
      '2026-12-21T09:00:06.000Z [hub] [your settings] an old line, from before Ada had a folder of her own\n',
      '2026-12-21T09:00:07.000Z [desktop] removed /Users/ada/Kuraa Workspaces/Field notes from this device\n',
      '2026-12-21T09:00:08.000Z [hub] [notes] open: Notes, which both have\n',
      '2026-12-21T09:00:09.000Z [hub] this device saves nothing now\n',
    ].join('');
    const theirs = [{ id: 'field-notes', dir: '/Users/ada/Kuraa Workspaces/Field notes' }, { id: 'notes', dir: '/Users/ada/Kuraa Workspaces/Notes' }];
    // Grace's report: hers and the device's; none of Ada's lines, nor her stack, nor a line naming her workspace's folder.
    const grace = withoutOthers(log, { mine: { workspaces: ['garden', 'notes'], settings: ['your settings, 1639a0b6'] }, theirs });
    expect(grace.split('\n').filter(Boolean).map((l) => l.slice(25))).toEqual([
      '[desktop] hub started',
      '[hub] [garden] open: Garden',
      '[hub] [your settings, 1639a0b6] peers: Laptop answered',
      '[hub] [notes] open: Notes, which both have',
      '[hub] this device saves nothing now',
    ]);
    // Ada's, as the device's first person (0705): her old settings lines too, none of Grace's.
    const ada = withoutOthers(log, { mine: { workspaces: ['field-notes', 'notes'], settings: ['your settings, 8340745a', 'your settings'] }, theirs: [{ id: 'garden', dir: '/Users/grace/Garden' }] });
    expect(ada).not.toContain('[garden]');
    expect(ada).not.toContain('1639a0b6');
    expect(ada).toContain('at go (file:///x.mjs:2:2)');
    expect(ada).toContain('an old line');
    // Made into a report so, only where others are said.
    const d = temp();
    writeFileSync(join(d, 'kuraa.log'), log);
    expect((await makeReport([join(d, 'kuraa.log')], given, '/nowhere')).logs[0]!.text).toBe(log);
    expect((await makeReport([join(d, 'kuraa.log')], given, '/nowhere', { mine: { workspaces: ['garden'], settings: ['your settings, 1639a0b6'] }, theirs })).logs[0]!.text).not.toContain('field-notes');
  });

  it('is packed, sealed to an inbox’s key, and opened with it alone', async () => {
    const r = await makeReport([], given);
    const packed = await packReport(r);
    expect(await unpackReport(packed)).toEqual(r);
    const key = xwingMake();
    const sealed = sealReport(key.publicKey.toString('hex'), packed);
    expect(sealed.includes(Buffer.from('it broke'))).toBe(false);
    expect(openReport(key.secretKey, sealed)).toEqual(packed);
    expect(openReport(xwingMake().secretKey, sealed)).toBeNull();
    expect(() => sealReport('ab'.repeat(32), packed)).toThrow();
  });

  it('is opened at most so large, each field checked and its text printable, as anyone may send one (0969, S-5)', async () => {
    // A report of 70 MiB unpacked, gzipped to almost nothing: not opened, nor unpacked past the most.
    const bomb = Buffer.concat([Buffer.from([1]), gzipSync(JSON.stringify({ format: 1, why: 'asked', logs: [{ name: 'kuraa.log', text: 'a'.repeat(70 * 1024 * 1024) }] }))]);
    expect(bomb.length).toBeLessThan(1024 * 1024);
    expect(await unpackReport(bomb)).toBeNull();
    // Escape sequences in every field (a terminal's clipboard set, a link, the screen cleared), a carriage return, a
    // character that turns text around: said as their codes, the lines kept.
    const bad = '\x1b]52;c;aGk=\x07\x1b]8;;https://example.org\x1b\\\x9b2J\roverwritten\u202e';
    const packed = (r: unknown) => Buffer.concat([Buffer.from([0]), Buffer.from(JSON.stringify(r))]);
    const r = (await unpackReport(packed({
      format: 1, made: bad, why: 'asked', what: `${bad}\nsecond line\r\n`, device: { name: bad, release: bad, platform: bad, system: bad },
      workspaces: [{ id: bad, name: bad }, { id: 7 }], logs: [{ name: bad, text: `${bad}\n\tindented` }, null], console: [bad, 3],
    })))!;
    const all = JSON.stringify(r);
    for (const c of ['\x1b', '\x07', '\x9b', '\r', '\u202e']) expect(all.includes(JSON.stringify(c).slice(1, -1))).toBe(false);
    expect(r.what).toBe(`${r.made}\nsecond line\n`);
    expect(r.made).toContain('\\u{1b}]52;c;aGk=\\u{7}');
    expect(r.logs).toEqual([{ name: r.made, text: `${r.made}\n\tindented` }]);
    expect(r.workspaces).toHaveLength(1);
    expect(r.console).toEqual([r.made]);
    // One that leaves fields out opens still, said as not said; one with no logs, or not a report's kind, does not.
    expect((await unpackReport(packed({ format: 1, why: 'daily', logs: [] })))!.device).toEqual({ name: '(not said)', release: null, platform: '', system: '' });
    expect(await unpackReport(packed({ format: 1, why: 'daily' }))).toBeNull();
    expect(await unpackReport(packed({ format: 1, why: 'whatever', logs: [] }))).toBeNull();
  });

  it('goes to a server over HTTPS, or to this computer over HTTP', () => {
    expect(reportsOrigin('kuraa.example.org')).toBe('https://kuraa.example.org');
    expect(reportsOrigin(' https://kuraa.example.org/anything ')).toBe('https://kuraa.example.org');
    expect(reportsOrigin('http://localhost:4323')).toBe('http://localhost:4323');
    expect(reportsOrigin('http://kuraa.example.org')).toBeNull();
    expect(reportsOrigin('')).toBeNull();
    expect(reportsOrigin('not a server')).toBeNull();
  });

  it('is sent, and refused where the server takes none', async () => {
    const box = inbox();
    expect(await sendReport('https://kuraa.example.org', await packReport(await makeReport([], given)), box.f)).toEqual({ id: 'r1' });
    expect(box.got[0]!.console).toEqual(['[error] it broke']);
    const none = (async () => Response.json({ error: 'This server takes no reports' }, { status: 404 })) as typeof fetch;
    await expect(sendReport('https://kuraa.example.org', Buffer.from([0]), none)).rejects.toThrow('kuraa.example.org takes no reports.');
  });
});

describe('the hub’s reports', () => {
  function hub(o: { daily: boolean; to?: string; stops?: boolean; now?: () => number; you?: () => Promise<null> }) {
    const d = temp();
    const log = join(d, 'kuraa.log');
    writeFileSync(log, 'a line\n');
    const box = inbox();
    const said: string[] = [];
    const you = { reportsTo: o.to ?? 'kuraa.example.org', reportsDaily: o.daily };
    const reports = new HubReports({
      logs: [log], stops: o.stops ?? true, personFile: join(d, 'person.json'), you: o.you ?? (async () => you), places: async () => [{ name: 'Field server', to: 'https://kuraa.example.org', reached: true }, { name: 'Library', to: null, reached: true }, { name: 'Attic', to: null, reached: false }],
      health: async () => ['notes: 2 clashes'], deviceName: async () => 'Laptop', list: () => [], version: () => '0.34.1', log: (m) => said.push(m), fetch: box.f, ...(o.now ? { now: o.now } : {}),
    });
    return { d, reports, box, said };
  }

  it('sends one after an unexpected stop, then one a day, where its person turned it on', async () => {
    let now = Date.parse('2026-12-19T10:00:00Z');
    const h = hub({ daily: true, now: () => now });
    // Started and never stopped: as if Kuraa ended unexpectedly, the day's sent an hour before.
    writeFileSync(join(h.d, 'reports.json'), JSON.stringify({ running: true, sent: now - 60 * 60_000 }));
    await h.reports.start();
    await Promise.all([h.reports.sendDue(), h.reports.sendDue()]);
    expect(h.box.got.map((r) => r.why)).toEqual(['stopped']);
    expect(h.box.got[0]!.logs[0]!.text).toBe('a line\n');
    // How its workspaces stand goes only in one its person asks for (0936).
    expect(h.box.got[0]!.health).toBeUndefined();
    // Not again within the day; then the day's.
    now += 10 * 60 * 60_000;
    await h.reports.sendDue();
    expect(h.box.got).toHaveLength(1);
    now += 15 * 60 * 60_000;
    await h.reports.sendDue();
    await h.reports.sendDue();
    expect(h.box.got.map((r) => r.why)).toEqual(['stopped', 'daily']);
    await h.reports.stop();
    expect(JSON.parse(readFileSync(join(h.d, 'reports.json'), 'utf8')).running).toBe(false);
  });

  it('sends nothing by itself unless turned on, and sends what is asked', async () => {
    const h = hub({ daily: false });
    writeFileSync(join(h.d, 'reports.json'), JSON.stringify({ running: true }));
    await h.reports.start();
    await h.reports.sendDue();
    expect(h.box.got).toHaveLength(0);
    expect(await h.reports.send({ what: 'It froze.', console: ['[warn] slow'] })).toEqual({ to: 'kuraa.example.org', id: 'r1' });
    expect(h.box.got[0]).toMatchObject({ why: 'asked', what: 'It froze.', console: ['[warn] slow'], device: { name: 'Laptop', release: '0.34.1' }, health: ['notes: 2 clashes'] });
    const file = JSON.parse((await h.reports.asFile({})).toString('utf8')) as Report;
    expect(file.logs[0]!.text).toBe('a line\n');
    await h.reports.stop();
  });

  it('says where to send first, where no server is set', async () => {
    const h = hub({ daily: true, to: '' });
    await expect(h.reports.send({})).rejects.toThrow('Say where reports go first.');
  });

  it('says that your settings were not read, not that reports have nowhere to go, where they could not be', async () => {
    const failed = hub({ daily: true, you: () => Promise.reject(new Error('the key store did not answer')) });
    await expect(failed.reports.send({})).rejects.toThrow('Your settings could not be read just now. Try again in a moment.');
    expect(failed.said).toEqual(['reports: not sent, as your settings could not be read: the key store did not answer']);
    const closed = hub({ daily: true, you: async () => null });
    await expect(closed.reports.send({})).rejects.toThrow('Your settings are not open yet. Try again in a moment.');
  });

  it('says where reports may go: your servers that take them, those that take none or did not answer, and where yours go now', async () => {
    expect(await hub({ daily: false }).reports.whereTo()).toEqual({
      places: [{ name: 'Field server', to: 'https://kuraa.example.org' }],
      without: [{ name: 'Library', reached: true }, { name: 'Attic', reached: false }],
      to: 'https://kuraa.example.org',
    });
    expect((await hub({ daily: false, to: '' }).reports.whereTo()).to).toBeNull();
  });
});
