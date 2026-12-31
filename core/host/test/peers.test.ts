// Devices of one workspace, on a local DHT: git between them both ways, work done apart merged the same way on
// each, people on two devices editing one document live; annotations their authors' own, a personal backup, run
// outputs between devices. The rest of the peers' tests: peers-*.test.ts, sharing peers-setup.ts (0684).
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { mergeLines, type DocumentType } from '@kuraa-writer/kernel';
import { searchFeature } from '@kuraa-writer/search';
import { codeFeature, outputTimings } from '@kuraa-writer/code';
import { type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { commitSigner } from '../src/signing.js';
import { joinWorkspace as joinWorkspaceAs, type RunningHost } from './kuraa-host.js';
import { runsSaid } from '../src/run-messages.js';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { hashText } from '@kuraa-writer/kernel';
import { setKuraaVersion } from '../src/peers/versions.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { ThreadedRepository } from '../src/repositoryThreaded.js';
import { libgit } from '@kuraa-writer/git-native';
import { marksFeature, readMarks } from '@kuraa-writer/feature-example';
import { withBackups } from './backupStore.js';
import { runs } from '../src/run-work.js';
import { GitProgram } from '../src/gitProgram.js';
import { manifestOf } from './manifest-of.js';
import { ADA, BO, NOTES, SLOW, api, connect, counts, dirs, file, git, head, hosts, insertAt, inviteFrom, pair, personFor, deviceKeysFor, repo, signingKeyFor, signingKeys, start, testnet, together, until } from './peers-setup.js';
import { workspaceSaid } from './workspaceSaid.js';

describe('devices of one workspace', () => {
  it('say which release each runs, shown beside it, and this one’s own (0155)', async () => {
    setKuraaVersion('0.99.1');
    try {
      const { a, b } = await pair();
      const st = await a.host.peers!.status();
      expect(st.device.release).toBe('0.99.1');
      expect(st.devices.find((d) => d.key === b.host.peers!.node.myKey)?.release).toBe('0.99.1');
    } finally {
      setKuraaVersion(null);
    }
    // Not a release (pnpm dev, tests): none said, none shown.
    const { a } = await pair();
    expect((await a.host.peers!.status()).devices.every((d) => d.release === null)).toBe(true);
  });

  it('say what each offers to do, said again when it changes and remembered while it is away (0368)', async () => {
    const { a, b } = await pair();
    const bKey = b.host.peers!.node.myKey;
    const runsR = { work: 'run' as const, engines: [{ id: 'r', label: 'R', handles: ['r'] }], environment: { id: 'podman', label: 'in a Podman container' }, for: 'nobody' as const };
    b.host.peers!.node.sayOffers([runsR]);
    const offersOfB = async () => (await a.host.peers!.status()).devices.find((d) => d.key === bKey)?.offers;
    // Its work alone: beside it, each device says it keeps the whole history, the default (0756, `keep`).
    const runsOfB = async () => (await offersOfB())?.filter((o) => o.work === 'run');
    await until(async () => (await offersOfB())?.some((o) => o.work === 'run') ?? false, 15_000, 'b’s offer to run R heard');
    // Who could run R, where this device cannot: b, online, named.
    const could = await a.host.peers!.elsewhere.offering((o) => runs(o, 'r'));
    expect(could.map((d) => [d.key, d.online])).toEqual([[bKey, true]]);
    expect(await a.host.whoRuns(['r'])).toMatch(/can run R, and is online\.$/);
    // Withdrawn (Podman stopped): said again, and heard.
    b.host.peers!.node.sayOffers([]);
    await until(async () => (await runsOfB())?.length === 0, 15_000, 'b’s offer withdrawn');
    expect(await offersOfB()).toEqual([{ work: 'keep' }]);
    expect(await a.host.whoRuns(['r'])).toBeNull();
    // Offered again, then b goes away: what it last said is remembered, with when.
    b.host.peers!.node.sayOffers([runsR]);
    await until(async () => (await runsOfB())?.length === 1, 15_000, 'b’s offer heard again');
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    await until(async () => !(await a.host.peers!.status()).devices.find((d) => d.key === bKey)?.online, 15_000, 'b offline');
    expect(await offersOfB()).toEqual([runsR, { work: 'keep' }]);
    expect(await a.host.whoRuns(['r'])).toMatch(/can run R; it was last online a moment ago\.$/);
  });

  it('say the network cannot be reached as soon as the device’s app says it is offline, and tell the page then (0985)', async () => {
    const { a } = await pair();
    const peers = a.host.peers!;
    expect((await peers.status()).network.kind).not.toBe('unreachable');
    let told = 0;
    const was = peers.onStatus;
    peers.onStatus = () => {
      told++;
      was?.();
    };
    a.host.budget.setFacts({ online: false });
    expect((await peers.status()).network.kind).toBe('unreachable');
    expect(told).toBeGreaterThan(0);
    const before = told;
    a.host.budget.setFacts({ online: true });
    expect((await peers.status()).network.kind).not.toBe('unreachable');
    expect(told).toBeGreaterThan(before);
    peers.onStatus = was;
  });

  it('say whether each has this one’s latest work, and when it last had it, kept while it is away (0551)', async () => {
    const { a, b, dirA, dirB } = await pair();
    const bKey = b.host.peers!.node.myKey;
    const bOnA = async () => (await a.host.peers!.status()).devices.find((d) => d.key === bKey);
    await until(async () => (await bOnA())?.holdsMine === true, 15_000, 'bee holding Ada’s work');
    expect((await bOnA())?.lastSynced).toBeGreaterThan(0);
    // Bee away: Ada’s work done meanwhile is not on it, and it last synced before that.
    await b.host.peers!.node.suspend();
    await until(async () => !(await bOnA())?.online, 15_000, 'bee offline on Ada’s device');
    const away = (await bOnA())!.lastSynced!;
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'while-away.md', content: '# Away\n' }) });
    const written = Date.now();
    expect((await bOnA())?.lastSynced).toBe(away);
    expect((await bOnA())?.holdsMine).toBeUndefined();
    // Kept between runs, beside when it was last seen.
    await until(() => { try { return JSON.parse(readFileSync(join(dirA, '.git', 'kuraa', 'shared', 'hints.json'), 'utf8')).synced?.[bKey] === away; } catch { return false; } }, 5_000, 'when bee last synced, kept');
    // Back: it takes Ada’s work in, and has synced since it was written.
    await b.host.peers!.node.resume();
    await until(() => existsSync(join(dirB, 'while-away.md')), 20_000, 'Ada’s work on bee');
    await until(async () => { const d = await bOnA(); return d?.online === true && d.holdsMine === true && (d.lastSynced ?? 0) >= written; }, 15_000, 'bee synced again');
  });

  it('pair by invite link, and bring each other’s commits in', async () => {
    const { a, b, dirA, dirB } = await pair();
    // The joined copy has the workspace, and each knows the other as a remote.
    expect(file(dirB)).toBe(NOTES);
    expect(git(dirB, 'remote', 'get-url', git(dirB, 'remote'))).toMatch(/^kuraa:\/\/[0-9a-f]{64}$/);
    expect(workspaceSaid(dirA, 'workspace')).toBe(workspaceSaid(dirB, 'workspace'));
    const status = await (await api(a, '/api/peers')).json();
    expect(status).toMatchObject({ enabled: true, devices: [{ name: 'bee', online: true }] });

    // A file made on one appears on the other, both ways.
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
    await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device');
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => { try { return readFileSync(join(dirA, 'from-bo.md'), 'utf8') === '# From Bo\n'; } catch { return false; } }, 15_000, 'Bo’s file on Ada’s device');
    await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
    // Each was signed with the key of whoever made it, on that computer, and the other device can tell whose (attribution only).
    const made = (path: string) => git(dirB, 'log', '-1', '--format=%H', '--', path);
    expect(await commitSigner(b.host.git, made('from-ada.md'))).toBe(signingKeys.get(dirA)!.publicKey.toString('hex'));
    expect(await commitSigner(b.host.git, made('from-bo.md'))).toBe(signingKeys.get(dirB)!.publicKey.toString('hex'));
    // Pulling only: neither device wrote to the other's repository.
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirB, 'status', '--porcelain')).toBe('');
  });

  it('a file copied into the folder outside the app reaches the other device, never opened (0373)', async () => {
    const { dirA, dirB } = await pair();
    mkdirSync(join(dirA, 'sources'));
    writeFileSync(join(dirA, 'sources', 'smith-2020.pdf'), '%PDF-1.4 copied in with the file browser');
    await until(() => { try { return readFileSync(join(dirB, 'sources', 'smith-2020.pdf'), 'utf8').includes('file browser'); } catch { return false; } }, 20_000, 'the copied file on Bo’s device');
    expect(git(dirA, 'status', '--porcelain')).toBe('');
  });

  it('fetch by packs of Kuraa\'s own, the one way devices fetch from each other (0227, 0283, 0804)', async () => {
    const packed = [vi.spyOn(LibgitRepository.prototype, 'writePack')];
    try {
      const { a, b, dirA, dirB } = await pair();
      for (const p of packed) p.mockClear();
      await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'by-pack.md', content: '# By pack\n' }) });
      await until(() => { try { return readFileSync(join(dirB, 'by-pack.md'), 'utf8') === '# By pack\n'; } catch { return false; } }, 15_000, 'Ada’s file on Bo’s device, by pack');
      await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'back.md', content: '# Back\n' }) });
      await until(() => { try { return readFileSync(join(dirA, 'back.md'), 'utf8') === '# Back\n'; } catch { return false; } }, 15_000, 'Bo’s file on Ada’s device, by pack');
      await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
      // A pack made here, where it is seen: on libgit2's own thread (0266) it is made there, out of a spy's sight.
      if (!(a.host.git instanceof ThreadedRepository)) expect(packed.reduce((n, p) => n + p.mock.calls.length, 0)).toBeGreaterThan(0);
    } finally {
      for (const p of packed) p.mockRestore();
    }
  });

  it.skipIf(!libgit())('take the work of a device with no git program (a phone), by packs, from one that has it (0263)', async () => {
    // Bo's device has libgit2 alone, as a phone (0260); Ada's has the git program beside libgit2. Joined, each takes the
    // other's file.
    const before = { git: process.env.KURAA_GIT };
    try {
      const dirA = repo();
      process.env.KURAA_GIT = 'libgit2';
      const a = await start(dirA);
      const invitation = await inviteFrom(a);
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-phone-'));
      dirs.push(parent);
      const dirB = join(parent, 'notes');
      process.env.KURAA_GIT = 'libgit2-alone';
      // Its own person and key from the start, as an app's (the host started with the same: start).
      await joinWorkspaceAs({ dir: dirB, invitation, name: 'phone', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: await personFor(dirB), keys: deviceKeysFor(dirB), signing: signingKeyFor(dirB), log: process.env.PEER_LOG ? (m) => console.log(`[join] ${m}`) : undefined });
      git(dirB, 'config', 'user.name', 'Bo');
      git(dirB, 'config', 'user.email', 'bo@example.org');
      const b = await start(dirB);
      expect((b.host.git as { program?: unknown }).program).toBe(null);
      expect((a.host.git as { program?: unknown }).program).toBeInstanceOf(GitProgram);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.online) && (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'both online');
      await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-phone.md', content: '# From the phone\n' }) });
      await until(() => { try { return readFileSync(join(dirA, 'from-phone.md'), 'utf8') === '# From the phone\n'; } catch { return false; } }, 15_000, 'the phone’s file on Ada’s computer');
      await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-ada.md', content: '# From Ada\n' }) });
      await until(() => { try { return readFileSync(join(dirB, 'from-ada.md'), 'utf8') === '# From Ada\n'; } catch { return false; } }, 15_000, 'Ada’s file on the phone');
      await until(() => head(dirA) === head(dirB), 15_000, 'the same commit on both');
    } finally {
      if (before.git === undefined) delete process.env.KURAA_GIT;
      else process.env.KURAA_GIT = before.git;
    }
  });

  it('merge work done apart the same way on both devices', async () => {
    const { b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    // Apart: each changes a different paragraph, and both change one sentence differently.
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.').replace('It rained.', 'It rained all day.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('We counted crabs.', 'We counted 41 crabs.').replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    await start(dirB);
    await until(() => head(dirA) === head(dirB) && git(dirA, 'log', '-1', '--format=%an') === 'Kuraa', 20_000, 'one merge, on both');
    const merged = file(dirA);
    expect(file(dirB)).toBe(merged);
    expect(merged).toContain('The tide was far out.');
    expect(merged).toContain('We counted 41 crabs.');
    expect(merged).toContain(':::: {.conflict}');
    expect(merged).toMatch(/It rained all day\.[\s\S]*It poured\.|It poured\.[\s\S]*It rained all day\./);
  });

  it('bring in a commit naming policy no one holds, once the device it came from says it does not hold it either', async () => {
    const { b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    // A commit saying it was made under a policy operation that does not exist: waited for, it would never come.
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', `Ada, apart\n\nKuraa-Policy: ${'ee'.repeat(32)}`);
    await start(dirB);
    await until(() => head(dirB) === head(dirA), 20_000, 'the commit brought in');
    expect(file(dirB)).toContain('The tide was far out.');
  });

  it('make one history with a device that merges differently (another version), the lower key merging', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    // Bo's device now has a type of its own that merges: it merges differently.
    const text = standardTypes.find((t) => t.id === 'text') as DocumentType;
    const odd: DocumentType = { ...text, id: 'odd', match: (p) => p.endsWith('.odd'), merge: (base, x, y, sides) => mergeLines(base, x, y, sides) };
    const b2 = await start(dirB, { types: [...standardTypes, odd] });
    await until(() => head(dirA) === head(dirB), 20_000, 'the same commit on both');
    expect(git(dirA, 'rev-list', '--merges', '--count', 'HEAD')).toBe('1');
    expect(file(dirA)).toContain('The tide was far out.');
    expect(file(dirA)).toContain('It poured.');
    expect((await a.host.peers!.status()).devices[0]).toMatchObject({ name: 'bee', otherVersion: true });
    expect((await b2.host.peers!.status()).devices[0]).toMatchObject({ otherVersion: true });
  });

  it('let people on two devices edit one document live, with one device committing', async () => {
    const { a, b, dirA, dirB } = await pair();
    const [ada, bo] = await together({ c: await connect(a, ADA), h: a, user: ADA }, { c: await connect(b, BO), h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    ada.write(insertAt(ada.read(), 'The tide', 'Ada: '));
    bo.write(insertAt(bo.read(), 'It rained', 'Bo: '));
    await until(() => ada.read().textContent.includes('Bo: ') && bo.read().textContent.includes('Ada: '), 15_000, 'each sees the other’s edit');
    expect(ada.read().eq(bo.read())).toBe(true);
    // No text twice: the rooms started from the same blob.
    expect(ada.read().textContent.match(/The tide/g)).toHaveLength(1);
    // People on the other device are in the room.
    await until(() => ada.peers().some((p) => p.name === 'Bo') && bo.peers().some((p) => p.name === 'Ada'), 15_000, 'presence across devices');
    // Both files and both branches end the same, from commits one device made.
    const expected = NOTES.replace('The tide', 'Ada: The tide').replace('It rained', 'Bo: It rained');
    await until(() => file(dirA) === expected && file(dirB) === expected && head(dirA) === head(dirB) && git(dirA, 'status', '--porcelain') === '' && git(dirB, 'status', '--porcelain') === '', 20_000, 'committed and the same on both');
    // One device committed the edits of both, crediting both.
    const authors = git(dirA, 'log', '--format=%an', 'HEAD~1..HEAD');
    const body = git(dirA, 'log', '-1', '--format=%B');
    expect(['Ada', 'Bo']).toContain(authors);
    expect(body).toMatch(/^Edit Field notes: Day one, Day two \((Ada, Bo|Bo, Ada)\)/);
    // Whoever edited on the other device is credited as the records say who that device is (by name: no address
    // is checked since 0078), not as its messages say: with no address, as its record has none (Co-authored-by: Name <>).
    const committer = git(dirA, 'log', '-1', '--format=%an');
    const other = committer === 'Ada' ? 'Bo' : 'Ada';
    expect(body).toContain(`Co-authored-by: ${committer} <${committer.toLowerCase()}@example.org>`);
    expect(body).toContain(`Co-authored-by: ${other} <>`);
    expect(body).toContain('Kuraa-Kind: autosave');
  });
});

describe('annotations are their authors’ own (0082)', () => {
  it('someone who may not change a document marks it: live on the other device, committed as theirs, taken there despite the rule', async () => {
    const { a, b, dirA, dirB } = await pair({ features: [marksFeature], manifests: [manifestOf('marks', { may: ['workspace.delete', 'notify'], provides: { 'marks.notes': '1.0' } })] }, { features: [marksFeature], manifests: [manifestOf('marks', { may: ['workspace.delete', 'notify'], provides: { 'marks.notes': '1.0' } })] });
    const adaId = (await personFor(dirA)).id;
    const boId = (await personFor(dirB)).id;
    // Only Ada may change the document; marks on for the workspace.
    await a.host.peers!.setRule('notes.md', [adaId]);
    expect((await api(a, '/api/features/marks', { method: 'PATCH', body: JSON.stringify({ on: true, by: ADA }) })).status).toBe(200);
    await until(() => existsSync(join(dirB, '.kuraa/features.json')), 20_000, 'marks on, on Bo’s device too');
    await until(async () => ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false, 20_000, 'the rule on Bo’s device');
    const [ada, bo] = await together({ c: await connect(a, ADA), h: a, user: ADA }, { c: await connect(b, BO), h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    await until(() => bo.feature('marks', boId).people().includes(boId) || Object.keys(bo.feature('marks', boId).entries()).length === 0, 10_000, 'Bo’s map');
    // Bo marks a passage.
    const doc = bo.read();
    let at = -1;
    doc.descendants((n, pos) => {
      if (at < 0 && n.isText && n.text!.includes('tide')) at = pos + n.text!.indexOf('tide');
      return at < 0;
    });
    const f = bo.feature('marks', boId);
    await until(() => (bo.read().textContent.length > 0), 5000, 'the document');
    f.update({ set: { b1: { from: f.anchorAt(at, 1), to: f.anchorAt(at + 4, -1), quote: 'tide', by: 'Bo', color: '#33d' } } });
    // Ada sees it live: Bo's own map, from his device.
    await until(() => Object.keys(ada.feature('marks', boId).entries()).length === 1, 15_000, 'Bo’s mark live on Ada’s device');
    // Bo's device writes his own file, signed as his; Ada's device takes it, the rule on the document notwithstanding.
    const own = `notes.md.marks/@${boId}.json`;
    await until(() => existsSync(join(dirB, own)) && git(dirB, 'status', '--porcelain') === '', 20_000, 'Bo’s file committed on his device');
    await until(() => existsSync(join(dirA, own)), 30_000, 'Bo’s file on Ada’s device');
    expect(readMarks(readFileSync(join(dirA, own), 'utf8')).map((m) => m.quote)).toEqual(['tide']);
    expect(git(dirA, 'log', '--format=%B', '-n', '20')).not.toContain('Kuraa-Refused');
    // Bo's edit to the document itself is not taken on Ada's device.
    bo.write(insertAt(bo.read(), 'The tide', 'Bo was here: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(ada.read().textContent).not.toContain('Bo was here');
    // Ada deletes it: Bo's marks go with it on both devices, though he has it open (1120); undone, both have them again.
    const theirs = readFileSync(join(dirA, own), 'utf8');
    const both = (f: (dir: string) => boolean) => f(dirA) && f(dirB);
    const settled = () => git(dirA, 'rev-parse', 'HEAD:') === git(dirB, 'rev-parse', 'HEAD:') && both((d) => git(d, 'status', '--porcelain') === '');
    const { undo } = (await (await api(a, '/api/files?path=notes.md', { method: 'DELETE' })).json()) as { undo: string };
    await until(() => both((d) => !existsSync(join(d, 'notes.md')) && !existsSync(join(d, 'notes.md.marks'))) && settled(), 30_000, 'the document and its marks gone on both');
    await new Promise((r) => setTimeout(r, 1500));
    expect(both((d) => !existsSync(join(d, 'notes.md')) && !existsSync(join(d, 'notes.md.marks')))).toBe(true);
    expect((await api(a, '/api/files/restore', { method: 'POST', body: JSON.stringify({ undo }) })).status).toBe(200);
    await until(() => both((d) => existsSync(join(d, 'notes.md')) && existsSync(join(d, own))) && settled(), 30_000, 'both back on both');
    expect(readFileSync(join(dirB, own), 'utf8')).toBe(theirs);
    for (const d of [dirA, dirB]) expect(git(d, 'log', '--format=%B')).not.toContain('Kuraa-Refused');
  });
});

// 0970: a branch a device had no commit of was taken as another device had it, unjudged (bring-in.ts: made at their
// commit): a member who may change little could so hand others files they may not change. Judged now, as a space's
// first history is.
describe('a branch new to a device (0970)', () => {
  it('is judged before it is taken: one holding a change its maker may not make is not taken, one that holds none is', async () => {
    const { a, b, dirA, dirB } = await pair();
    const adaId = (await personFor(dirA)).id;
    await a.host.peers!.setRule('notes.md', [adaId]);
    await until(async () => ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false, 20_000, 'the rule on Bo’s device');
    // Two branches Bo's device makes beside main, as plain git would (unsigned: his device's, so his): one changing
    // the notes, which only Ada may; one adding a file of his own.
    git(dirB, 'branch', 'draft');
    git(dirB, 'branch', 'mine');
    const work = mkdtempSync(join(tmpdir(), 'kuraa-branch-'));
    dirs.push(work);
    git(work, 'clone', '-q', dirB, '.');
    git(work, 'config', 'user.name', 'Bo');
    git(work, 'config', 'user.email', 'bo@example.org');
    git(work, 'checkout', '-q', 'draft');
    writeFileSync(join(work, 'notes.md'), `${NOTES}\nNot Bo’s to write.\n`);
    git(work, 'commit', '-qam', 'Bo changes the notes');
    git(work, 'checkout', '-q', 'mine');
    writeFileSync(join(work, 'bo.md'), '# Bo\n');
    git(work, 'add', '-A');
    git(work, 'commit', '-qm', 'Bo adds his own');
    git(work, 'push', '-q', 'origin', 'draft', 'mine');
    const has = (dir: string, ref: string) => {
      try {
        git(dir, 'rev-parse', '--verify', '-q', ref);
        return true;
      } catch {
        return false;
      }
    };
    // Ada's device fetches both, and takes the one that holds nothing refused.
    await until(async () => {
      await b.host.syncNow();
      await a.host.syncNow();
      return has(dirA, 'refs/heads/mine');
    }, 30_000 * SLOW, 'Bo’s branch on Ada’s device');
    expect(git(dirA, 'show', 'mine:bo.md')).toBe('# Bo');
    const bee = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/remotes/').split('\n').find((r) => r.endsWith('/draft'));
    expect(bee).toBeTruthy();
    expect(has(dirA, 'refs/heads/draft')).toBe(false);
    // What it waits for above may together take longer than a test is given.
  }, 120_000 * SLOW);
});

describe('a personal backup (0115)', () => {
  it('judges what its backup holds as work from its person’s own device, and every other device judges it alike', async () => {
    // Ada's settings keep her backups; Bo's device keeps none of hers.
    const { a, b, dirA, dirB } = await pair(withBackups());
    const adaId = (await personFor(dirA)).id;
    const boId = (await personFor(dirB)).id;
    // Only Ada may change the notes; only Bo may make other.md.
    await a.host.peers!.setRule('notes.md', [adaId]);
    await a.host.peers!.setRule('other.md', [boId]);
    await until(async () => ((await (await api(b, '/api/access?path=notes.md')).json()) as { canWrite: boolean }).canWrite === false, 20_000, 'the rules on Bo’s device');
    // Ada's backup: an empty repository, everything pushed to it.
    const bare = mkdtempSync(join(tmpdir(), 'kuraa-backup-'));
    dirs.push(bare);
    git(bare, 'init', '-q', '--bare', '-b', 'main');
    await a.host.backups!.add('sync-git.git', bare);
    expect((await a.host.syncNow()).ok).toBe(true);
    // Something no device of the workspace made reaches it: unsigned, as plain git makes it, pushed there directly.
    const elsewhere = mkdtempSync(join(tmpdir(), 'kuraa-elsewhere-'));
    dirs.push(elsewhere);
    git(elsewhere, 'clone', '-q', bare, '.');
    git(elsewhere, 'config', 'user.name', 'Someone');
    git(elsewhere, 'config', 'user.email', 'someone@example.org');
    writeFileSync(join(elsewhere, 'notes.md'), `${NOTES}\nAdded at the backup.\n`);
    writeFileSync(join(elsewhere, 'other.md'), 'Not Ada’s to make.\n');
    git(elsewhere, 'add', '-A');
    git(elsewhere, 'commit', '-q', '-m', 'At the backup');
    git(elsewhere, 'push', '-q', 'origin', 'main');
    // Ada's device brings it in as hers: the notes taken, other.md (Bo's alone) kept out, on record.
    await a.host.syncNow();
    await until(() => file(dirA).includes('Added at the backup.'), 15_000, 'the backup’s change on Ada’s device');
    expect(existsSync(join(dirA, 'other.md'))).toBe(false);
    expect(git(dirA, 'log', '-1', '--format=%B')).toMatch(/Kuraa-Refused: [0-9a-f]+ other\.md/);
    // Bo's device, taking it from Ada's, judges it the same: the same files, the same history.
    await until(() => head(dirB) === head(dirA), 30_000, 'Bo’s device at Ada’s commit');
    expect(file(dirB)).toContain('Added at the backup.');
    expect(existsSync(join(dirB, 'other.md'))).toBe(false);
  });
});

describe('run outputs between devices (0058)', () => {
  const ECHO = join(import.meta.dirname, 'fixtures/echo-engine');
  const ENVS = join(import.meta.dirname, 'fixtures/environments');
  // Runs are shared by the code component (0319), with search as every device here has it.
  const SHARING = [searchFeature, codeFeature];
  const runsOn = async (h: RunningHost, path = 'notes.md') => ((await (await api(h, `/api/runs?path=${encodeURIComponent(path)}`)).json()) as { runs: RunRecord[] }).runs;

  it('show a chunk run on one device on the other, outside the branches, and clear it on both from either', async () => {
    const { a, b, dirA, dirB } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, features: SHARING }, { features: SHARING });
    const res = await api(a, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'notes.md', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: ADA }) });
    expect(res.status).toBe(202);
    const { id } = (await res.json()) as RunRecord;
    await until(async () => (await runsOn(a)).some((r) => r.id === id), 15_000, 'the run done on Ada’s device');
    // Bo's device, which runs no code, shows it, saying where it ran; a person with the document open there is told.
    const bo = await connect(b, BO);
    const told = bo.messages;
    await until(async () => (await runsOn(b)).some((r) => r.id === id), 20_000, 'Ada’s run on Bo’s device');
    const shown = (await runsOn(b)).find((r) => r.id === id)!;
    expect(shown).toMatchObject({ by: { name: 'Ada' }, device: git(dirB, 'remote'), chunk: { label: 'count' }, state: 'done' });
    expect(shown.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo crabs') });
    await until(() => runsSaid(told).some((m) => m.type === 'run' && m.run.id === id), 5000, 'Bo told of the run');
    // Its own ref on each device: not a branch, never checked out, and the working trees untouched.
    const adaKey = (await a.host.peers!.status()).device.key;
    expect(git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/kuraa/data/code/')).toBe(`refs/kuraa/data/code/${adaKey}`);
    expect(git(dirB, 'rev-parse', `refs/kuraa/data/code/${adaKey}`)).toBe(git(dirA, 'rev-parse', `refs/kuraa/data/code/${adaKey}`));
    expect(git(dirB, 'branch', '-a', '--format=%(refname)').split('\n').every((r) => r.startsWith('refs/heads/') || r.startsWith('refs/remotes/'))).toBe(true);
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirB, 'status', '--porcelain')).toBe('');
    // Cleared on Bo's device: gone there at once, and from Ada's once it hears.
    expect((await api(b, '/api/runs/clear', { method: 'POST', body: JSON.stringify({ path: 'notes.md', chunk: shown.chunk }) })).status).toBe(200);
    expect((await runsOn(b)).some((r) => r.id === id)).toBe(false);
    await until(() => runsSaid(told).some((m) => m.type === 'runs-removed' && m.ids.includes(id)), 5000, 'Bo told it is gone');
    await until(async () => !(await runsOn(a)).some((r) => r.id === id), 20_000, 'gone from Ada’s device too');
  });

  it('show a run on a device with its document open as it goes, before any publish, and clear it there at once (0062)', async () => {
    // Ada's device publishes nothing by git within the test: whatever reaches Bo's comes as it happened.
    outputTimings.publishMs = 600_000;
    onTestFinished(() => void delete outputTimings.publishMs);
    const { a, b, dirA } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS] }, features: SHARING }, { features: SHARING });
    const bo = await connect(b, BO);
    await until(() => a.host.peerRooms!.devicesWith('notes.md').length === 1, 15_000, 'Ada’s device to know Bo’s has the document open');
    const res = await api(a, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'notes.md', engine: 'echo', code: 'gulls', chunk: { label: 'birds', index: 0, codeHash: hashText('gulls') }, by: ADA }) });
    const { id } = (await res.json()) as RunRecord;
    const told = (state: string) => runsSaid(bo.messages).find((m) => m.type === 'run' && m.run.id === id && m.run.state === state) as { run: RunRecord } | undefined;
    await until(() => !!told('done'), 5000, 'Bo told the run is done');
    // Told it was under way, saying where, then done, with its output.
    expect(told('queued')?.run ?? told('running')?.run).toMatchObject({ device: expect.any(String), by: { name: 'Ada' } });
    expect(told('done')!.run).toMatchObject({ device: expect.any(String), chunk: { label: 'birds' } });
    expect(told('done')!.run.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo gulls') });
    expect((await runsOn(b)).find((r) => r.id === id)).toMatchObject({ state: 'done' });
    expect(git(dirA, 'for-each-ref', 'refs/kuraa/data/code/')).toBe('');
    // Cleared on Ada's device: gone from Bo's at once, with nothing published.
    expect((await api(a, '/api/runs/clear', { method: 'POST', body: JSON.stringify({ path: 'notes.md', chunk: told('done')!.run.chunk }) })).status).toBe(200);
    await until(() => runsSaid(bo.messages).some((m) => m.type === 'runs-removed' && m.ids.includes(id)), 5000, 'Bo told it is gone');
    expect((await runsOn(b)).some((r) => r.id === id)).toBe(false);
  });

  it('render a document on a device that renders for the members, from one that renders nothing, kept there as its own (0368)', async () => {
    const PAPER = join(import.meta.dirname, 'fixtures/render-engine');
    const { a, b } = await pair({ run: { engines: ['paper'], environment: 'fake', components: [PAPER, ENVS], runFor: 'members' } }, { run: { engines: [], components: [] } });
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.work.renderingFor('.md', 'html')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to render heard');
    // Bo's device renders nothing itself: the formats Ada's would make for it are offered.
    const info = (await (await api(b, '/api/renders?path=notes.md')).json()) as { formats: string[]; unavailable: string | null };
    expect(info.formats).toEqual(expect.arrayContaining(['html', 'docx']));
    expect(info.unavailable).toBeNull();
    const asked = await api(b, '/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'html', by: BO, author: 'Bo' }) });
    expect(asked.status).toBe(202);
    type State = { state: string; message: string; output: { size: number } | null };
    const state = async () => ((await (await api(b, '/api/renders?path=notes.md')).json()) as { renders: (State & { format: string })[] }).renders.find((r) => r.format === 'html');
    await until(async () => (await state())?.state !== 'rendering', 20_000, 'the render done');
    const done = (await state())!;
    expect(done).toMatchObject({ state: 'done', message: expect.stringContaining('Rendered on') });
    // Kept on Bo's device as if made there.
    const file = await api(b, '/api/renders/file?path=notes.md&format=html');
    expect(file.status).toBe(200);
    const text = await file.text();
    expect(text).toContain('The tide was out.');
    // His name sent with it, for Ada's renderer to put in (0458, 1000 M5).
    expect(text).toContain('By Bo');
  });

  it('keep a chunk run waiting for a device that runs code for this one while it is away, and send it once it is back (0368)', async () => {
    const RUNS = { run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], runFor: 'members' as const }, features: SHARING };
    const { a, b, dirA, dirB } = await pair(RUNS, { features: SHARING });
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.work.runningFor('echo')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to run echo heard');
    // Ada's device goes away.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    await until(async () => !(await b.host.peers!.status()).devices.find((d) => d.key === adaKey)?.online, 15_000, 'Ada’s device offline');
    // Bo runs a chunk: it waits on his device, shown as waiting for Ada's.
    writeFileSync(join(dirB, 'counts.Rmd'), counts('shrimps'));
    await connect(b, BO, 'counts.Rmd');
    const res = await api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code: 'shrimps', chunk: { label: 'count', index: 0, codeHash: hashText('shrimps') }, by: BO }) });
    expect(res.status).toBe(202);
    const waiting = (await res.json()) as RunRecord;
    expect(waiting).toMatchObject({ state: 'queued', waiting: true, device: expect.any(String), by: { name: 'Bo' } });
    const pending = async () => ((await (await api(b, '/api/runs?path=counts.Rmd')).json()) as { pending: RunRecord[] }).pending;
    expect((await pending()).map((r) => r.id)).toContain(waiting.id);
    // Asked from Bo's device: its pages' to stop, though loaded since.
    expect(((await (await api(b, '/api/runs?path=counts.Rmd')).json()) as { asked: string[] }).asked).toContain(waiting.id);
    // Ada's device back: the run is sent, run there under the same id, and shown on Bo's as done.
    await start(dirA, RUNS);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === waiting.id && r.state === 'done'), 40_000, 'the run that waited done');
    expect((await runsOn(b, 'counts.Rmd')).find((r) => r.id === waiting.id)!.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo shrimps') });
    expect((await pending()).some((r) => r.id === waiting.id && r.waiting)).toBe(false);
  });

  it('run a chunk on a device that runs code for the members, from one that runs none, only as the document has it (0368)', async () => {
    const { a, b, dirB } = await pair({ run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], runFor: 'members' }, features: SHARING }, { features: SHARING });
    const adaKey = (await a.host.peers!.status()).device.key;
    // Bo's device hears that Ada's would run echo for it.
    await until(async () => (await b.host.work.runningFor('echo')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offer to run echo heard');
    const ask = (code: string) => api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code, chunk: { label: 'count', index: 0, codeHash: hashText(code) }, by: BO }) });
    // The chunk written on Bo's device, the document open there (a run is asked from an open document, whose edits are
    // committed before it is asked).
    writeFileSync(join(dirB, 'counts.Rmd'), counts('crabs'));
    await connect(b, BO, 'counts.Rmd');
    // Code the document does not have: not run there, saying why.
    const refused = await ask('rm -rf ~');
    expect(refused.status).toBe(403);
    expect(await refused.text()).toMatch(/has not synced that code to this device/);
    // Its chunk: asked, run on Ada's, and shown on Bo's as Ada's device's run, by Bo.
    const res = await ask('crabs');
    expect(res.status).toBe(202);
    const record = (await res.json()) as RunRecord;
    expect(record).toMatchObject({ device: expect.any(String), by: { name: 'Bo' }, chunk: { label: 'count' } });
    // Asked from Bo's device, so said to be, to a page of it loaded later; Ada's, which runs it, asked for none.
    const askedOf = async (h: RunningHost) => ((await (await api(h, '/api/runs?path=counts.Rmd')).json()) as { asked: string[] }).asked;
    expect(await askedOf(b)).toEqual([record.id]);
    expect(await askedOf(a)).toEqual([]);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === record.id && r.state === 'done'), 20_000, 'the run done, on Bo’s device');
    const shown = (await runsOn(b, 'counts.Rmd')).find((r) => r.id === record.id)!;
    expect(shown.outputs[0]).toMatchObject({ type: 'text', text: expect.stringContaining('echo crabs') });
    expect(shown.device).toBeTruthy();
  });

  it('send a document’s run only to a device whose person reads it (0073, step 0)', async () => {
    // Bo's device runs code for the members; Ada's runs none. Ada, the owner, keeps a file to herself.
    const { a, b } = await pair({ features: SHARING }, { run: { engines: ['echo'], environment: 'fake', components: [ECHO, ENVS], runFor: 'members' }, features: SHARING });
    const boKey = (await b.host.peers!.status()).device.key;
    await until(async () => (await a.host.work.runningFor('echo')).some((d) => d.key === boKey && d.online), 15_000, 'Bo’s offer to run echo heard');
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'diary.Rmd', content: counts('crabs'), private: true }) })).status).toBe(201);
    // Offered for what Bo reads; not for her own file, whose code, path and outputs would have gone to his device.
    expect((await a.host.work.runningFor('echo', 'notes.md')).map((d) => d.key)).toContain(boKey);
    expect((await a.host.work.runningFor('echo', 'diary.Rmd')).map((d) => d.key)).not.toContain(boKey);
    await connect(a, ADA, 'diary.Rmd');
    const res = await api(a, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'diary.Rmd', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: ADA }) });
    // Not sent to Bo's (whose device would have refused it, named in the answer), nor kept waiting for it.
    expect(res.status).not.toBe(202);
    const boName = (await a.host.peers!.status()).devices.find((d) => d.key === boKey)!.name;
    expect(await res.text()).not.toContain(`${boName}:`);
  });

  it('saving battery, send a run and a render first to a device that offers them, though this one could make them (0389)', async () => {
    const PAPER = join(import.meta.dirname, 'fixtures/render-engine');
    const both = (runFor: 'members' | 'nobody') => ({ run: { engines: ['echo', 'paper'], environment: 'fake', components: [ECHO, PAPER, ENVS], runFor }, features: SHARING });
    const { a, b, dirB } = await pair(both('members'), both('nobody'));
    const adaKey = (await a.host.peers!.status()).device.key;
    await until(async () => (await b.host.work.runningFor('echo')).some((d) => d.key === adaKey && d.online) && (await b.host.work.renderingFor('.md', 'html')).some((d) => d.key === adaKey && d.online), 15_000, 'Ada’s offers heard');
    writeFileSync(join(dirB, 'counts.Rmd'), counts('crabs'));
    await connect(b, BO, 'counts.Rmd');
    const ask = async () => (await (await api(b, '/api/runs', { method: 'POST', body: JSON.stringify({ path: 'counts.Rmd', engine: 'echo', code: 'crabs', chunk: { label: 'count', index: 0, codeHash: hashText('crabs') }, by: BO }) })).json()) as RunRecord;
    // Spending: run here, as ever.
    const here = await ask();
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === here.id && r.state === 'done'), 20_000, 'the run here done');
    // Saving battery: Ada's device, which offers to, asked first.
    b.host.budget.setChoices({ saveBattery: 'always', saveData: 'system' });
    const there = await ask();
    expect(there.device).toBeTruthy();
    expect(there.device).not.toBe(here.device);
    await until(async () => (await runsOn(b, 'counts.Rmd')).some((r) => r.id === there.id && r.state === 'done'), 20_000, 'the run there done');
    // And a render, which Bo's device could make itself, made on Ada's.
    expect((await api(b, '/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'html', by: BO }) })).status).toBe(202);
    type State = { state: string; message: string; format: string };
    const state = async () => ((await (await api(b, '/api/renders?path=notes.md')).json()) as { renders: State[] }).renders.find((r) => r.format === 'html');
    await until(async () => (await state())?.state === 'done' || (await state())?.state === 'failed', 20_000, 'the render done');
    expect(await state()).toMatchObject({ state: 'done', message: expect.stringContaining('Rendered on') });
  });
});
