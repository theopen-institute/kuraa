// Sealed pack logs between readers (0073, step 3a): each reader's device seals the moves of a space it reads in a pack
// log of its own, which the other readers' devices carry on the link and take in, beside plain git, on refs of their own:
// the same commits plain git brings. Nothing of the space is on the disk of the log's store as it was written.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { api, dirs, git, hosts, pair, start, until } from './peers-setup.js';
import { memoryBackups, withBackups } from './backupStore.js';
import type { RunningHost } from './kuraa-host.js';
import { decodeLink } from '../src/peers/invite.js';

/** A ref's commit, or '' where there is none. */
const refOr = (dir: string, ref: string) => {
  try {
    return git(dir, 'rev-parse', '--verify', '-q', ref);
  } catch {
    return '';
  }
};

/** Whether any file under a folder holds these bytes. */
function holds(dir: string, needle: Buffer): boolean {
  return readdirSync(dir).some((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? holds(p, needle) : readFileSync(p).includes(needle);
  });
}

const signerOf = async (h: RunningHost) => (await h.host.peers!.node.signingKeyNow()).publicKey.toString('hex');

/** Devices that write pack logs, as every one did until 0868's step 7. */
const asBefore = { net: { packLogs: true } };

describe('sealed pack logs (0073, step 3a)', () => {
  it('carry a space’s moves between its readers, sealed, the same commits as plain git brings', async () => {
    const { a, b, dirA, dirB } = await pair(asBefore, asBefore);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada writes a plan and gives it to herself and Bo alone: a space of its own.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const sealedRef = (signer: string) => `refs/kuraa/sealed-spaces/${signer}/${space}/heads/main`;
    const [adaSigner, boSigner] = await Promise.all([signerOf(a), signerOf(b)]);

    // Ada's moves, sealed in her device's log, taken in on Bo's: the commit her space is at.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, sealedRef(adaSigner)) === refOr(dirA, spaceRef), 30_000, 'Ada’s sealed pack taken in on Bo’s device');
    // Plain git brought the same.
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by plain git');

    // And that it left the workspace's own history: changed before, Bo's would be a change to everyone's plan.md still, which
    // stays at its path, the space's kept beside it, so that the space's last commit has no plan.md.
    await until(() => git(dirB, 'log', '--format=%s', 'HEAD').includes('Move plan.md to a narrower audience') && existsSync(join(dirB, 'plan.md')), 30_000, 'the plan no longer everyone’s on Bo’s device');

    // Bo changes it: his device seals it in a log of its own, which Ada's takes in, thin, on the commits it builds on.
    const friday = refOr(dirB, spaceRef);
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    // His commit, waited for itself: his log's first pack, at Ada's commit, may be taken before it (0757, step 1).
    await until(() => refOr(dirB, spaceRef) !== friday, 15_000, 'Bo’s change in his space');
    const cake = refOr(dirB, spaceRef);
    await until(() => refOr(dirA, sealedRef(boSigner)) === cake, 30_000, 'Bo’s sealed pack taken in on Ada’s device');
    expect(git(dirA, 'show', `${sealedRef(boSigner)}:plan.md`)).toContain('Bo brings cake');

    // Sealed where it is kept: no commit of the space, nor its branch's name, in the logs' store as written.
    const store = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs');
    expect(holds(store, Buffer.from(refOr(dirA, spaceRef)))).toBe(false);
    expect(holds(store, Buffer.from('"refs"'))).toBe(false);
  }, 120_000);
});

describe('spaces brought in from sealed packs (0073, step 3b)', () => {
  it('bring a space to its readers by sealed packs alone, each change both ways, and one merge where both changed', async () => {
    // Plain git fetches branches alone here: a space comes by sealed packs or not at all.
    const sealedOnly = { net: { spacesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    expect(spaceRef).toMatch(/^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/);
    const plan = (dir: string) => (existsSync(join(dir, 'plan.md')) ? readFileSync(join(dir, 'plan.md'), 'utf8') : '');

    // Ada's plan in Bo's own space, and in his folder, from her sealed packs: plain git fetched none of it.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by sealed packs');
    await until(() => plan(dirB).includes('Friday'), 15_000, 'the plan in Bo’s folder');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');

    // Bo's change, back in Ada's space and folder by his.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef), 30_000, 'Bo’s change in Ada’s space');
    await until(() => plan(dirA).includes('Bo brings cake'), 15_000, 'Bo’s change in Ada’s folder');

    // Both change it at once: one of the two merges, the other takes the merge, and both end on the same commit.
    writeFileSync(join(dirA, 'plan.md'), '# The plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday.\n\nBo brings cake.\n\nAda brings candles.\n');
    await Promise.all([a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Title')), b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Candles'))]);
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef) && git(dirA, 'show', `${spaceRef}:plan.md`).includes('# The plan') && git(dirA, 'show', `${spaceRef}:plan.md`).includes('candles'), 45_000, 'both changes merged, the same on both devices');
    await until(() => plan(dirA).includes('candles') && plan(dirB).includes('# The plan'), 15_000, 'the merge in both folders');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/peer-spaces/')).toBe('');
  }, 150_000);
});

/** A device's pack-logs.json: its own logs by space, and others' by their key. */
type Snap = { at: number; blocks: number };
type Logs = { mine: Record<string, { binding: { core: string }; refs: Record<string, string>; snapshots?: Snap[] }>; theirs: Record<string, { binding: { space: string }; taken: number; snapshots?: Snap[] }> };
const logsOf = (dir: string): Logs => {
  const file = join(git(dir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Logs) : { mine: {}, theirs: {} };
};

describe('snapshots (0073, step 3c)', () => {
  it('make a whole space’s pack from time to time, keep the last two and the packs after, and start a reader new to it there', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada's plan, read by her alone for now: a space of its own, in a log of her device's.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const mine = () => logsOf(dirA).mine[space];
    await until(() => !!refOr(dirA, spaceRef) && mine()?.refs.main === refOr(dirA, spaceRef), 30_000, 'Ada’s first pack');
    // Her log's first pack is a snapshot: the whole space.
    expect(mine()!.snapshots).toEqual([expect.objectContaining({ at: 0 })]);

    // She changes it until her log has a second snapshot, and then twice more: packs after it.
    let line = 0;
    const change = async () => {
      line++;
      writeFileSync(join(dirA, 'plan.md'), `${readFileSync(join(dirA, 'plan.md'), 'utf8')}\nGuest ${line} brings a dish of their own, number ${line}.\n`);
      await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], `Guest ${line}`));
      await until(() => mine()?.refs.main === refOr(dirA, spaceRef), 30_000, `Ada’s pack of guest ${line}`);
    };
    while ((mine()!.snapshots ?? []).length < 2 && line < 40) await change();
    const [older, newer] = mine()!.snapshots!;
    expect(newer!.at).toBeGreaterThan(older!.at + 1 + older!.blocks);
    await change();
    await change();

    // Her device keeps the two snapshots and the packs after the newer, not the packs between.
    const core = mine()!.binding.core;
    const kept = (await a.host.peers!.node.sealedPacks.held(core))!;
    const between = (i: number) => i >= older!.at + 1 + older!.blocks && i < newer!.at;
    expect(kept.held.filter(between)).toEqual([]);
    for (let i = newer!.at; i < kept.length; i++) expect(kept.held).toContain(i);
    for (let i = older!.at; i <= older!.at + older!.blocks; i++) expect(kept.held).toContain(i);

    // She gives it to Bo too: his device starts at her latest snapshot and brings the whole space in from it.
    const latest = mine()!.snapshots!.at(-1)!.at;
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 45_000, 'the space on Bo’s device from Ada’s snapshot');
    expect(git(dirB, 'rev-list', '--count', spaceRef)).toBe(git(dirA, 'rev-list', '--count', spaceRef));
    // He started at a snapshot of hers, that one or a later (the audience's change may have moved the space again).
    const start = logsOf(dirB).theirs[core]!.snapshots![0]!.at;
    expect(start).toBeGreaterThanOrEqual(latest);
    expect(mine()!.snapshots!.map((s) => s.at)).toContain(start);
    // Nothing of her log before that snapshot was fetched to his.
    const his = (await b.host.peers!.node.sealedPacks.held(core))!;
    expect(his.held.filter((i) => i < start)).toEqual([]);
  }, 180_000);
});

describe('large files in snapshots (0756, step 8)', () => {
  it('a snapshot says where each large file is held whole in its pack, and one is read from those blocks alone, on its device and a reader’s', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // A photo of 1.5 MiB that does not pack smaller: its entry spans two of a log's blocks.
    const photo = Buffer.from(Array.from({ length: 1536 * 1024 }, (_, i) => ((i * 2654435761) >>> 24) ^ (i & 0xff)));
    writeFileSync(join(dirA, 'photo.bin'), photo);
    await a.host.serial((turn) => a.host.commitPaths(turn, ['photo.bin'], 'Photo'));
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'photo.bin', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const oid = git(dirA, 'rev-parse', `${spaceRef}:photo.bin`);
    type Large = { large?: Record<string, [number, number]> }[];
    const mine = () => logsOf(dirA).mine[space] as { snapshots?: Large; binding: { core: string } } | undefined;
    await until(() => !!mine()?.snapshots?.some((s) => s.large?.[oid]), 30_000, 'Ada’s snapshot listing the photo');
    const [offset, length] = mine()!.snapshots!.find((s) => s.large?.[oid])!.large![oid]!;
    expect(length).toBeGreaterThan(1024 * 1024);
    expect(offset).toBeGreaterThan(0);

    // On her device: where it is, and the photo read from those blocks.
    const place = (await a.host.peers!.node.sealedPacks.whereIs(space, oid))!;
    expect(place).toMatchObject({ log: mine()!.binding.core, entry: [offset, length] });
    expect((await a.host.peers!.node.sealedPacks.versionFrom(place, oid))?.equals(photo)).toBe(true);
    // Asked for another version there, it is refused, not given wrong.
    expect(await a.host.peers!.node.sealedPacks.versionFrom(place, '0'.repeat(40))).toBeNull();

    // On Bo's, from her log's snapshot as his device took it.
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 45_000, 'the space on Bo’s device');
    const his = (await b.host.peers!.node.sealedPacks.whereIs(space, oid))!;
    expect(his.entry).toEqual([offset, length]);
    expect((await b.host.peers!.node.sealedPacks.versionFrom(his, oid))?.equals(photo)).toBe(true);
  }, 150_000);
});

describe('the workspace’s own history sealed (0757, step 1)', () => {
  it('a reader’s first pack of a space builds on the snapshot it took of another’s log, not the whole history again', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada's plan, given to both: Bo's device has the space from her log alone, so it writes its own only after taking hers.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 45_000, 'the space on Bo’s device from Ada’s log');
    // Her log's first pack is a snapshot: she had taken nothing of it from anyone.
    expect(logsOf(dirA).mine[space]!.snapshots).toEqual([expect.objectContaining({ at: 0 })]);

    // Bo changes it: his log's packs build on what he took of hers, and none is a snapshot until they come to as much.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => logsOf(dirB).mine[space]?.refs.main === refOr(dirB, spaceRef), 30_000, 'Bo’s pack of his change');
    const his = logsOf(dirB).mine[space] as Logs['mine'][string] & { base?: number };
    expect(his.snapshots ?? []).toEqual([]);
    expect(his.base).toBeGreaterThan(0);

    // Ada takes his change in from his log, read from its start, which built on hers.
    await until(() => refOr(dirA, spaceRef) === refOr(dirB, spaceRef), 30_000, 'Bo’s change in Ada’s space from his log');
    const taken = logsOf(dirA).theirs[his.binding.core]!;
    expect(taken.snapshots ?? []).toEqual([]);
    expect(taken.taken).toBeGreaterThan(0);
  }, 150_000);

  it('in a sealed workspace each device’s shelf goes in its log of the everyone-space, and the others take it from there, not fetched in the clear (step 4)', async () => {
    // Neither branches nor shelves fetched by plain git: they come by the sealed packs or not at all.
    const sealedOnly = { net: { spacesSealedOnly: true, branchesSealedOnly: true, packLogs: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed, 30_000, 'the workspace sealed on Bo’s device');
    const everyone = (await policyOf(a)).everyone;
    const heron = a.host.shelves.shelf('heron', 1024 * 1024);
    b.host.shelves.shelf('heron', 1024 * 1024);
    const adaKey = a.host.peers!.node.myKey;
    const ref = `refs/kuraa/data/heron/${adaKey}`;

    // Ada's device publishes to its shelf: in her next pack of the everyone-space, sealed.
    expect(await heron.publish([{ path: 'seen.txt', content: Buffer.from('The heron came back at dusk.\n') }])).toBeTruthy();
    const packed = () => (logsOf(dirA).mine[everyone] as { data?: Record<string, string> } | undefined)?.data?.[`heron/${adaKey}`];
    await until(() => !!refOr(dirA, ref) && packed() === refOr(dirA, ref), 30_000, 'Ada’s shelf in her log of the everyone-space');
    // Bo's device takes it from there: the same commit, read as hers; nothing of it fetched in the clear.
    await until(() => refOr(dirB, ref) === refOr(dirA, ref), 30_000, 'Ada’s shelf on Bo’s device, from her sealed packs');
    expect(git(dirB, 'show', `${ref}:seen.txt`)).toContain('heron');
    expect(git(dirB, 'for-each-ref', 'refs/kuraa/fetched/')).toBe('');
    const store = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs');
    expect(holds(store, Buffer.from('heron came back'))).toBe(false);
  }, 150_000);

  it('in a sealed workspace each member’s device seals the workspace’s branches in a log of the everyone-space, which the others take in', async () => {
    const { a, b, dirA, dirB } = await pair(asBefore, asBefore);
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed, 30_000, 'the workspace sealed on Bo’s device');
    const everyone = (await policyOf(a)).everyone;
    expect((await policyOf(b)).everyone).toBe(everyone);
    expect([...(await policyOf(a)).audienceReaders(everyone)].sort()).toEqual([(await a.host.peers!.node.me())!.id, (await b.host.peers!.node.me())!.id].sort());
    const [adaSigner, boSigner] = await Promise.all([signerOf(a), signerOf(b)]);
    const sealedMain = (signer: string) => `refs/kuraa/sealed-spaces/${signer}/${everyone}/heads/main`;

    // Ada's branches, in her log of the everyone-space, taken in on Bo's device.
    await until(() => logsOf(dirA).mine[everyone]?.refs.main === refOr(dirA, 'refs/heads/main'), 30_000, 'Ada’s pack of the workspace’s branches');
    await until(() => refOr(dirB, sealedMain(adaSigner)) === refOr(dirA, 'refs/heads/main'), 30_000, 'Ada’s pack taken in on Bo’s device');

    // Bo's change, in his, taken in on Ada's.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'bo-notes.md', content: '# Notes\n\nBo’s first notes.\n' }) })).status).toBe(201);
    await until(() => !!refOr(dirB, 'refs/heads/main') && refOr(dirA, sealedMain(boSigner)) === refOr(dirB, 'refs/heads/main'), 30_000, 'Bo’s pack taken in on Ada’s device');
    expect(git(dirA, 'show', `${sealedMain(boSigner)}:bo-notes.md`)).toContain('Bo’s first notes');

    // Sealed where it is kept: no commit of the workspace in the logs' store as written.
    const store = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'history', 'pack-logs');
    expect(holds(store, Buffer.from(refOr(dirB, 'refs/heads/main')))).toBe(false);
  }, 150_000);
});

describe('sealing on a reader’s word (0073, Decided 15, step 2b)', () => {
  it('in a workspace its owner sealed, whom someone who does not read a space adds is sealed for once a reader agrees', async () => {
    // Founded unsealed (0778), to be sealed by its owner alone below.
    const sealedOnly = { net: { spacesSealedOnly: true, unsealed: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    // Bo's plan, read by him alone.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nAda’s surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo] }) })).status).toBe(200);
    const spaceRef = git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    await until(async () => (await policyOf(a)).spaces.has(space), 30_000, 'Bo’s space known on Ada’s device');

    // Only the owner seals the workspace.
    await expect(b.host.peers!.seal()).rejects.toThrow('Only the owner seals the workspace');
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed, 30_000, 'the workspace sealed on Bo’s device');

    // The owner, who does not read it, adds herself: a proposal, which Bo's device seals nothing for. (Said as the
    // route says it: her device holds no file of the space here, as spaces come by sealed packs alone.)
    await a.host.peers!.node.identity.makeSpace(space, [ada, bo], await a.host.peers!.node.signingKeyNow());
    await a.host.peers!.node.membersChanged();
    await until(async () => (await policyOf(b)).spaces.get(space)?.audience.includes(ada) === true, 30_000, 'the owner’s change on Bo’s device');
    const access = (await (await api(b, '/api/access?path=plan.md')).json()) as { readers: { proposed?: string[] } };
    expect(access.readers.proposed).toEqual([ada]);
    expect([...(await policyOf(b)).audienceReaders(space)]).toEqual([bo]);
    // Bo's device seals the space anew, still for him alone: Ada's device is given no lockbox, and no space.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nAda’s surprise party is on Friday. Cy brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await new Promise((r) => setTimeout(r, 3000));
    expect(refOr(dirA, spaceRef)).toBe('');
    const sealedFor = async () => new Set((await b.host.peers!.node.spaceKeys.records(space)).flatMap((r) => (r.kind === 'lockbox' ? [r.for] : [])));
    const before = await sealedFor();
    expect(before.size).toBeGreaterThan(0);

    // Bo agrees: Ada reads it, sealed for her, and her device brings it in from his sealed packs.
    expect((await api(b, '/api/audience/agree', { method: 'POST', body: JSON.stringify({ path: 'plan.md' }) })).status).toBe(200);
    await until(async () => (await sealedFor()).size > before.size, 30_000, 'the space’s key sealed for Ada too');
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirA, spaceRef) === refOr(dirB, spaceRef), 45_000, 'the space on Ada’s device once Bo agreed');
    // The file is written into her folder after the ref is set (taken from the sealed refs, then brought out): waited
    // on, not read at once (it lagged the ref on 0.29.3's candidate).
    await until(() => existsSync(join(dirA, 'plan.md')) && readFileSync(join(dirA, 'plan.md'), 'utf8').includes('Cy brings cake'), 30_000, 'Bo’s change in Ada’s folder');
  }, 150_000);

  it('readers only (step 5): the owner is sent no space that does not name them, until a reader says yes to the owner’s rule', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed, 30_000, 'the workspace sealed on Bo’s device');
    // Bo's plan, read by him alone: by every way there is, the owner's device is sent nothing of it.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nAda’s surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo] }) })).status).toBe(200);
    const spaceRef = git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    await until(async () => (await policyOf(a)).spaces.has(space), 30_000, 'Bo’s space known on Ada’s device');
    await new Promise((r) => setTimeout(r, 3000));
    expect(refOr(dirA, spaceRef)).toBe('');
    expect((await policyOf(a)).mayRead(ada, space)).toBe(false);

    // The owner reads everything, as the workspace's rule: hers alone to say; Bo's space has her proposed.
    expect((await api(b, '/api/workspace/owner-reads', { method: 'POST', body: JSON.stringify({ on: true }) })).status).toBe(403);
    expect((await api(a, '/api/workspace/owner-reads', { method: 'POST', body: JSON.stringify({ on: true }) })).status).toBe(200);
    await until(async () => (await policyOf(b)).ownerReads, 30_000, 'the rule on Bo’s device');
    const access = (await (await api(b, '/api/access?path=plan.md')).json()) as { readers: { words: string; proposed?: string[]; asked?: true } };
    expect(access.readers).toMatchObject({ words: 'Only you', proposed: [ada], asked: true });
    const rules = (await (await api(b, '/api/rules')).json()) as { asked?: unknown[] };
    expect(rules.asked).toEqual([{ path: 'plan.md', files: 1, readers: 'Only you', proposed: 'the owner' }]);
    // Said to whoever is invited, before they join.
    expect(decodeLink(await a.host.peers!.inviteLink({ hours: 1, once: true })).reading).toBe('owner');

    // Bo says no: nothing proposed, the owner still reads nothing of it.
    expect((await api(b, '/api/audience/decline', { method: 'POST', body: JSON.stringify({ path: 'plan.md' }) })).status).toBe(200);
    await until(async () => (await policyOf(a)).proposed(space).size === 0, 30_000, 'Bo’s no on Ada’s device');
    expect((await policyOf(a)).spaces.get(space)?.audience).toEqual([bo]);

    // A new plan of Bo's, made under the rule: the owner reads it at once, and her device is sent it.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'cake.md', content: '# Cake\n\nChocolate.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'cake.md', audience: [bo] }) })).status).toBe(200);
    const cake = (await (await api(b, '/api/access?path=cake.md')).json()) as { readers: { audience: string[]; words: string } };
    expect(cake.readers).toEqual({ audience: [bo, 'owner'].sort(), words: 'You and the owner' });
    const cakeRef = `refs/spaces/${b.host.spaceOf('cake.md')}/heads/main`;
    await until(() => !!refOr(dirA, cakeRef) && refOr(dirA, cakeRef) === refOr(dirB, cakeRef), 45_000, 'Bo’s new plan on the owner’s device');
    await until(() => existsSync(join(dirA, 'cake.md')) && !existsSync(join(dirA, 'plan.md')), 30_000, 'the new plan in the owner’s folder, the old one not');
    expect(refOr(dirA, spaceRef)).toBe('');
  }, 150_000);
});

describe('a personal backup, a copy of its device (0757, step 4; was 0073 step 4c)', () => {
  it('holds the spaces its person reads plain, as the branches, from which their other device takes them in with no device of the space online', async () => {
    // One backup in the settings both devices keep (as one person's computers share theirs), and spaces by sealed packs
    // alone between the devices: what Bo's device gets of the space while Ada's is away, it gets from the backup.
    const store = memoryBackups();
    const each = { net: { spacesSealedOnly: true }, ...withBackups(store) };
    const { a, b, dirA, dirB } = await pair(each, each);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const bare = mkdtempSync(join(tmpdir(), 'kuraa-backup-'));
    dirs.push(bare);
    git(bare, 'init', '-q', '--bare', '-b', 'main');
    await a.host.backups!.add('sync-git.git', bare);

    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device');
    // The space on the backup by Ada's device's sync, as her device has it: its branch, plain.
    await until(async () => (await a.host.syncNow()).ok && refOr(bare, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on the backup');

    // Bo's device goes away. Ada changes the plan; her device's sync puts the change on the backup; then hers goes too.
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    writeFileSync(join(dirA, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Ada brings lanterns.\n');
    await a.host.serial((turn) => a.host.commitPaths(turn, ['plan.md'], 'Lanterns'));
    const tip = refOr(dirA, spaceRef);
    await until(async () => (await a.host.syncNow()).ok && refOr(bare, spaceRef) === tip, 30_000, 'Ada’s change on the backup');
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);

    // Plain there, as on her device: whoever reads the backup reads the plan. No sealed log put on it.
    expect(git(bare, 'show', `${spaceRef}:plan.md`)).toContain('lanterns');
    expect(git(bare, 'for-each-ref', 'refs/kuraa/packs/')).toBe('');

    // Bo's device back, with no device of the space online: its sync takes Ada's change in from the backup alone.
    const b2 = await start(dirB, each);
    await until(async () => {
      await b2.host.syncNow();
      return refOr(dirB, spaceRef) === tip;
    }, 45_000, 'Ada’s change on Bo’s device, from the backup');
    await until(() => readFileSync(join(dirB, 'plan.md'), 'utf8').includes('lanterns'), 15_000, 'the plan in Bo’s folder');
  }, 150_000);
});
