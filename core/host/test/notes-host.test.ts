// The notes app's host (0601) and Kuraa's, on a local DHT, in one notes workspace: two devices of it, each writing the
// notes in its own folder; what one writes comes to the other's, both ways, and edits of one note made on both at once
// are merged alike on each, as both read it by the same type (Markdown alone).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { initWorkspace, joinWorkspace, startHost, type RunningHost } from './kuraa-host.js';
import { askToBeYours, startNotesHost, type NotesHost } from '../src/notes-host.js';
import { NOTES } from '../src/workspaceFormat.js';
import { LET_GO_MS } from '../src/base/paces.js';
import { redeemPairing } from '../src/peers/pairing.js';
import { signRecord } from '../src/peers/records.js';
import { createPerson, readPerson, signingFile, signingKey, vouchFor } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { readDeviceRequest } from '../src/peers/holder.js';
import { nameXwing, xwingNamedHere } from '../src/peers/xwingNamed.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1);
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const log = (who: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${who}] ${m}`) : undefined);

async function until(cond: () => boolean | Promise<boolean>, ms = 20_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

let testnet: Testnet;
const dirs: string[] = [];
let kuraa: RunningHost | null = null;
let notes: NotesHost | null = null;

beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  await notes?.close().catch(() => undefined);
  await kuraa?.close().catch(() => undefined);
  notes = null;
  kuraa = null;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const temp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-notes-${name}-`));
  dirs.push(d);
  return d;
};

/** Kuraa on a notes workspace it made, and the notes app joined into it by an invite link: both online. */
async function bothDevices(): Promise<{ kuraaDir: string; notesDir: string; told: (string[] | null)[] }> {
  const kuraaDir = join(temp('kuraa'), 'Notes');
  mkdirSync(kuraaDir);
  writeFileSync(join(kuraaDir, 'tides.md'), '# Tides\n\nThe tide was out.\n\nWe counted crabs.\n');
  await initWorkspace(kuraaDir, 'Notes', { kind: NOTES });
  const ada = await createPerson('Ada', join(temp('ada'), 'person.json'));
  kuraa = await startHost({ dir: kuraaDir, peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: ada }, log: log('kuraa') });
  const invitation = await kuraa.host.peers!.inviteLink({ hours: 24, once: true });
  const notesDir = join(temp('app'), 'Notes');
  const bo = await createPerson('Bo', join(temp('bo'), 'person.json'));
  const signing = crypto.keyPair();
  await joinWorkspace({ dir: notesDir, invitation, name: 'notes', person: bo, signing, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
  const told: (string[] | null)[] = [];
  notes = await startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing, person: bo }, commitMs: 200, changed: (p) => told.push(p), log: log('notes') });
  await until(async () => (await kuraa!.host.peers!.status()).devices.some((d) => d.online) && (await notes!.peers!.status()).devices.some((d) => d.online), 20_000, 'both online');
  return { kuraaDir, notesDir, told };
}

const text = (dir: string, path: string) => (existsSync(join(dir, path)) ? readFileSync(join(dir, path), 'utf8') : null);

describe('the notes host (0601)', () => {
  it('reads and merges as Kuraa does in a notes workspace', async () => {
    const { notesDir } = await bothDevices();
    expect(notes!.mergeSignature).toBe(kuraa!.host.mergeSignature);
    expect(text(notesDir, 'tides.md')).toContain('We counted crabs.');
  });

  it('brings what Kuraa writes into the app’s folder, and takes what the app writes to Kuraa', async () => {
    const { kuraaDir, notesDir, told } = await bothDevices();
    // Written in the app: committed by the notes host, signed as Kuraa's are, and in Kuraa's folder; the system's own
    // files beside it left out (outside-files.ts).
    writeFileSync(join(notesDir, '.DS_Store'), 'Finder’s');
    writeFileSync(join(notesDir, 'gulls.md'), '# Gulls\n\nThree on the jetty.\n');
    await until(() => text(kuraaDir, 'gulls.md') === '# Gulls\n\nThree on the jetty.\n', 20_000, 'the app’s note in Kuraa');
    expect(git(notesDir, 'log', '-1', '--format=%s')).toBe('Create gulls.md');
    expect(git(notesDir, 'cat-file', '-p', 'HEAD')).toContain('gpgsig -----BEGIN SSH SIGNATURE-----');
    expect(git(notesDir, 'ls-files')).not.toContain('.DS_Store');
    // It edits nothing live: it says so, and Kuraa sends it no room's changes.
    const link = [...kuraa!.host.peers!.node.links.values()].find((l) => l.hello);
    expect(link?.hello?.rooms).toBe(0);
    // Written in Kuraa: in the app's folder, and the app told.
    const res = await fetch(`${kuraa!.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${kuraa!.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path: 'shells.md', content: '# Shells\n\nA whelk.\n' }) });
    expect(res.status).toBe(201);
    // The app told once the note is written, and what changed read from git: a moment after the file is there.
    await until(() => text(notesDir, 'shells.md') === '# Shells\n\nA whelk.\n', 20_000, 'Kuraa’s note in the app');
    await until(() => told.some((p) => p?.includes('shells.md')), 20_000, 'the app told of Kuraa’s note');
  });

  it('keeps a note another device deleted a while in its own folder, never removing it outright (0823)', async () => {
    const { kuraaDir, notesDir } = await bothDevices();
    const res = await fetch(`${kuraa!.url}/api/files?path=tides.md`, { method: 'DELETE', headers: { authorization: `Bearer ${kuraa!.token}` } });
    expect(res.ok).toBe(true);
    expect(existsSync(join(kuraaDir, 'tides.md'))).toBe(false);
    await until(() => !existsSync(join(notesDir, 'tides.md')), 20_000, 'the note gone from the app’s folder');
    // The notes app has no Trash: kept beside its history, by the day it was put away.
    const kept = join(git(notesDir, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'work', 'deleted-kept');
    await until(() => existsSync(kept) && readdirSync(kept).length > 0, 10_000, 'kept');
    const [folder] = readdirSync(kept);
    expect(folder).toMatch(/^Notes \(deleted on another device\) \(deleted \d{4}-\d{2}-\d{2}\)/);
    expect(readFileSync(join(kept, folder!, 'tides.md'), 'utf8')).toContain('We counted crabs.');
  });

  it('merges one note edited on both at once alike on each, by its blocks', async () => {
    const { kuraaDir, notesDir } = await bothDevices();
    writeFileSync(join(kuraaDir, 'tides.md'), '# Tides\n\nThe tide was far out.\n\nWe counted crabs.\n');
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n\nThe tide was out.\n\nWe counted forty crabs.\n');
    const both = '# Tides\n\nThe tide was far out.\n\nWe counted forty crabs.\n';
    await until(() => text(kuraaDir, 'tides.md') === both && text(notesDir, 'tides.md') === both, 30_000, 'both edits on both devices');
    await until(() => git(kuraaDir, 'rev-parse', 'HEAD') === git(notesDir, 'rev-parse', 'HEAD'), 20_000, 'one history');
  });

  it('lets Kuraa join the notes the notes app made, by its invite link', async () => {
    // The notes app first, alone: its folder made a notes workspace, as its host does on its first start (notes.ts).
    const notesDir = join(temp('app'), 'Notes');
    mkdirSync(notesDir);
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n\nThe tide was out.\n');
    await initWorkspace(notesDir, 'Notes', { kind: NOTES });
    const bo = await createPerson('Bo', join(temp('bo'), 'person.json'));
    notes = await startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: bo }, commitMs: 200, log: log('notes') });
    // Its window's Invite a Device…, then Kuraa's Add a workspace… › Join from an invite link.
    const invitation = await notes.peers!.inviteLink({ hours: 24, once: true });
    const kuraaDir = join(temp('kuraa'), 'Notes');
    const ada = await createPerson('Ada', join(temp('ada'), 'person.json'));
    const signing = crypto.keyPair();
    await joinWorkspace({ dir: kuraaDir, invitation, name: 'kuraa', person: ada, signing, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    expect(text(kuraaDir, 'tides.md')).toBe('# Tides\n\nThe tide was out.\n');
    kuraa = await startHost({ dir: kuraaDir, peers: { bootstrap: testnet.bootstrap as never, signing, person: ada }, log: log('kuraa') });
    // Kuraa reads it as a notes workspace (Markdown alone), merging as the notes host does.
    expect(kuraa.host.mergeSignature).toBe(notes.mergeSignature);
    writeFileSync(join(kuraaDir, 'gulls.md'), '# Gulls\n\nThree on the jetty.\n');
    await until(() => text(notesDir, 'gulls.md') === '# Gulls\n\nThree on the jetty.\n', 30_000, 'Kuraa’s note in the app');
  });

  it('carries its workspace to how this version has it as it starts, as Kuraa does, and once (0754; 1000 A2)', async () => {
    const notesDir = join(temp('app'), 'Notes');
    mkdirSync(notesDir);
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n\nThe tide was out.\n');
    await initWorkspace(notesDir, 'Notes', { kind: NOTES });
    // As a version before 1013 left it: a checkpoint that says no state, read by no device, among its records.
    const state = join(git(notesDir, 'rev-parse', '--absolute-git-dir'), 'kuraa');
    mkdirSync(join(state, 'shared'), { recursive: true });
    const file = join(state, 'shared', 'records.json');
    const held = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as unknown[]) : [];
    writeFileSync(file, JSON.stringify([...held, signRecord({ kind: 'checkpoint', workspace: 'ab'.repeat(16), subject: 'a1'.repeat(32), placed: [`p:${'cd'.repeat(32)}`] }, crypto.keyPair())]));
    const checkpoints = () => (JSON.parse(readFileSync(file, 'utf8')) as { kind: string }[]).filter((r) => r.kind === 'checkpoint').length;
    const bo = await createPerson('Bo', join(temp('bo'), 'person.json'));
    const signing = crypto.keyPair();
    const start = () => startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing, person: bo }, commitMs: 200, log: log('notes') });
    notes = await start();
    expect(await notes.carried).toMatchObject([{ id: 'log-begun-again', carried: true }]);
    expect(checkpoints()).toBe(0);
    // Started again: nothing needed, nothing carried.
    await notes.close();
    notes = await start();
    expect(await notes.carried).toEqual([]);
  });

  it('going away, waits for its devices to be let go of only so long, as Kuraa’s hub does (0984; 1000 B6)', async () => {
    const notesDir = join(temp('app'), 'Notes');
    mkdirSync(notesDir);
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n');
    await initWorkspace(notesDir, 'Notes', { kind: NOTES });
    const bo = await createPerson('Bo', join(temp('bo'), 'person.json'));
    const lines: string[] = [];
    notes = await startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing: crypto.keyPair(), person: bo }, commitMs: 200, log: (m) => void lines.push(m) });
    // Leaving the DHT answered by no one (10 s and more on an iPhone): it never ends here.
    const node = notes.peers!.node;
    const suspend = node.suspend.bind(node);
    node.suspend = () => new Promise<void>(() => undefined);
    const began = Date.now();
    await notes.suspend();
    expect(Date.now() - began).toBeLessThan(LET_GO_MS + 2000 * SLOW);
    expect(lines.some((l) => l.includes('its devices not let go of after'))).toBe(true);
    node.suspend = suspend;
  });

  it('becomes one of its person’s devices by the words it shows, handing them the notes it owned', async () => {
    // The notes app's workspace, Kuraa joined into it, as above.
    const notesDir = join(temp('app'), 'Notes');
    mkdirSync(notesDir);
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n\nThe tide was out.\n');
    await initWorkspace(notesDir, 'Notes', { kind: NOTES });
    const boFile = join(temp('bo'), 'person.json');
    const bo = await createPerson('Bo', boFile);
    const signing = await signingKey(signingFile(boFile));
    notes = await startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing, person: bo }, keys: new PersonKeys(boFile), commitMs: 200, log: log('notes') });
    // Asked before Kuraa is in the notes: refused, nothing changed.
    await expect(askToBeYours(notes, { file: boFile, name: 'notes', bootstrap: testnet.bootstrap as never, words: () => undefined })).rejects.toThrow(/Invite Kuraa/);
    const invitation = await notes.peers!.inviteLink({ hours: 24, once: true });
    const kuraaDir = join(temp('kuraa'), 'Notes');
    // Her file given, so that Kuraa states itself as her device, with the box key kept beside it (0702).
    const adaFile = join(temp('ada'), 'person.json');
    const ada = await createPerson('Ada', adaFile);
    const kuraaSigning = crypto.keyPair();
    await joinWorkspace({ dir: kuraaDir, invitation, name: 'kuraa', person: ada, keys: new PersonKeys(adaFile), signing: kuraaSigning, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    kuraa = await startHost({ dir: kuraaDir, keys: new PersonKeys(adaFile), peers: { bootstrap: testnet.bootstrap as never, signing: kuraaSigning, person: ada }, log: log('kuraa') });
    await until(async () => (await notes!.peers!.node.identity.people()).some((p) => p.key === ada.id), 30_000, 'Ada in the app’s notes');
    // The app's words, typed in Kuraa (Settings › You › Add a device…), which vouches for the key they carry.
    const made = Promise.withResolvers<{ name: string }>();
    const seen: { asked?: ReturnType<typeof readDeviceRequest> } = {};
    const shown = new Promise<string>((resolve) => {
      void askToBeYours(notes!, { file: boFile, name: 'notes', bootstrap: testnet.bootstrap as never, words: resolve }).then(made.resolve, made.reject);
    });
    await redeemPairing(await shown, {
      bootstrap: testnet.bootstrap as never,
      ms: 20_000,
      respond: async (_kind, line) => {
        // As a device, naming the box key its words carry (0702), and its X-Wing key in the same act (0779), as the holder does.
        const r = readDeviceRequest(line);
        seen.asked = r;
        const xwing = r.xwing ? nameXwing(ada, r.signing, r.xwing.xwing, r.xwing.proof) : undefined;
        return JSON.stringify({ vouched: vouchFor(ada, r.signing, ada.name, { box: r.box }), ...(xwing ? { xwing } : {}) });
      },
    });
    expect(await made.promise).toEqual({ name: 'Ada' });
    // The app asked with its X-Wing key, and keeps her identity's statement naming it, to say in its notes from the first.
    const asked = seen.asked!;
    expect(asked.xwing).toBeDefined();
    expect(await xwingNamedHere(asked.signing, asked.xwing!.xwing, boFile)).toMatchObject({ person: ada.id, key: asked.signing });
    // Ada owns the notes now; the app keeps her identity's public half, Bo's put aside.
    expect((await kuraa.host.peers!.node.policy()).policy.isOwner(ada.id)).toBe(true);
    const now = (await readPerson(boFile))!;
    expect([now.id, now.name, now.secretKey]).toEqual([ada.id, 'Ada', null]);
    // Started again with its new key, as the app does: one of Ada's devices, syncing.
    await notes.close();
    const again = await signingKey(signingFile(boFile));
    expect(again.publicKey.equals(signing.publicKey)).toBe(false);
    notes = await startNotesHost({ dir: notesDir, types: [pandocMarkdown], peers: { bootstrap: testnet.bootstrap as never, signing: again, person: now }, keys: new PersonKeys(boFile), commitMs: 200, log: log('notes') });
    writeFileSync(join(notesDir, 'gulls.md'), '# Gulls\n\nThree on the jetty.\n');
    await until(() => text(kuraaDir, 'gulls.md') === '# Gulls\n\nThree on the jetty.\n', 30_000, 'the app’s note in Kuraa');
    expect((await kuraa.host.peers!.node.identity.people()).find((p) => p.key === ada.id)?.keys).toContain(again.publicKey.toString('hex'));
  });

  it('saves what the app wrote merged with what came to the file since the app read it', async () => {
    const { notesDir } = await bothDevices();
    const read = text(notesDir, 'tides.md')!;
    // Another device's edit on the disk first, then the app's save of the note as it read it, edited.
    writeFileSync(join(notesDir, 'tides.md'), '# Tides\n\nThe tide was far out.\n\nWe counted crabs.\n');
    const both = '# Tides\n\nThe tide was far out.\n\nWe counted forty crabs.\n';
    expect(await notes!.save('tides.md', read, '# Tides\n\nThe tide was out.\n\nWe counted forty crabs.\n')).toBe(both);
    expect(text(notesDir, 'tides.md')).toBe(both);
    // A note new to the disk: as written.
    expect(await notes!.save('new.md', null, '# New\n')).toBe('# New\n');
    expect(text(notesDir, 'new.md')).toBe('# New\n');
  });
});
