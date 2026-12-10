// The notes app's host (0601) and Kuraa's, on a local DHT, in one notes workspace: two devices of it, each writing the
// notes in its own folder; what one writes comes to the other's, both ways, and edits of one note made on both at once
// are merged alike on each, as both read it by the same type (Markdown alone).
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { initWorkspace, joinWorkspace, startHost, type RunningHost } from '../src/index.js';
import { startNotesHost, type NotesHost } from '../src/notes-host.js';
import { createPerson } from '../src/peers/person.js';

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
  await initWorkspace(kuraaDir, 'Notes', { notes: true });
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
    await until(() => text(notesDir, 'shells.md') === '# Shells\n\nA whelk.\n', 20_000, 'Kuraa’s note in the app');
    expect(told.some((p) => p?.includes('shells.md'))).toBe(true);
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
    await initWorkspace(notesDir, 'Notes', { notes: true });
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
