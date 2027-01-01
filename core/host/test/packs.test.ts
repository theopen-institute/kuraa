// Devices fetching from each other by packs of Kuraa's own (0227: peers/packs.ts), and what such a pack brings
// checked as git checks a fetch (peers/objectCheck.ts). Both ends over a pair of streams, through the git program
// and, where it is built here, libgit2, each with the other.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duplexPair, type Duplex } from 'node:stream';
import { deflateSync } from 'node:zlib';
import { libgit } from '@kuraa-writer/git-native';
import type { Repository } from '../src/repository.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { ProgramRepository } from './programRepository.js';
import { GitProgram } from '../src/gitProgram.js';
import { checkReached, commitProblem, gitmodulesProblem, treeProblem } from '../src/peers/objectCheck.js';
import { VERSIONS_SERVICE } from '../src/peers/pastVersions.js';
import { fetchPack, frame, isHidden, NO_ANSWER, PACK_SERVICE, Reader, refNameOk, servePack } from '../src/peers/packs.js';
import { rm } from 'node:fs/promises';
import { whenLetGo } from '../src/heldFiles.js';
import { challengesFor, letGoFile, letGoListFor, proofOf, type WholeCopies } from '../src/peers/letGo.js';
import { Access } from '../src/peers/access.js';
import type { Policy } from '../src/peers/policy.js';
import type { Identity } from '../src/peers/identity.js';
import type { PeerLink } from '../src/peers/link.js';
import { GitTransfer, inRoomTurn, type TransferContext } from '../src/peers/transfer.js';
import { SEALED_PACK_SERVICE, SEALED_VERSION } from '../src/peers/sealedRefs.js';

const lg = libgit();
const dirs: string[] = [];
const opened: Repository[] = [];
afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  // On Windows a repository's files are held a while after it closes (heldFiles.ts): let go of, and tried again.
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
});

let minute = 0;
function git(dir: string, ...args: string[]): string {
  const at = `@${1700000000 + 60 * minute++} +0000`;
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }).trim();
}

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-packs-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  // No housekeeping started in the background by the test's own commits, to write while the folder is taken away.
  git(dir, 'config', 'maintenance.auto', 'false');
  git(dir, 'config', 'gc.auto', '0');
  return dir;
}

/** A version let go of, as a device does (0756): its loose object taken away. */
function letGo(dir: string, oid: string): void {
  const at = join(dir, '.git', 'objects', oid.slice(0, 2), oid.slice(2));
  expect(existsSync(at)).toBe(true);
  rmSync(at);
}

function commitFile(dir: string, path: string, text: string, message = `Write ${path}`): string {
  writeFileSync(join(dir, path), text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
  return git(dir, 'rev-parse', 'HEAD');
}

const kinds = [['program', (d: string) => ProgramRepository.at(d)]] as [string, (d: string) => Repository][];
if (lg) kinds.push(['libgit2', (d: string) => new LibgitRepository(lg, d, {}, GitProgram.at(d))]);

function open(kind: (d: string) => Repository, dir: string): Repository {
  const r = kind(dir);
  opened.push(r);
  return r;
}

/** One fetch: `from` serves (these hidden), `to` asks. */
async function exchange(from: Repository, to: Repository, o: { hidden?: string[]; refspecs?: string[]; maxBytes?: number; thin?: false; onBytes?: (got: number, size: number) => void } = {}) {
  const [asking, serving] = duplexPair();
  // As a link does: one end closed, the other is too.
  asking.once('close', () => serving.destroy());
  const served = servePack(from, serving, { hidden: o.hidden ?? [] });
  const got = await fetchPack(to, asking, { refspecs: o.refspecs ?? ['+refs/heads/*:refs/remotes/laptop/*', '+refs/spaces/*:refs/kuraa/peer-spaces/laptop/*'], maxBytes: o.maxBytes ?? 1e9, timeoutMs: 30_000, ...(o.thin === false ? { thin: false as const } : {}), ...(o.onBytes ? { onBytes: o.onBytes } : {}) });
  await served;
  // Sent from a file it was written to as it was made, and that file gone once sent.
  const outgoing = join(await from.gitDir(), 'kuraa', 'cache', 'outgoing');
  expect(existsSync(outgoing) ? readdirSync(outgoing) : []).toEqual([]);
  return got;
}

/**
 * A fetch from a device that answers with these refs and a pack of exactly these objects (`git pack-objects`, in
 * `from`), whatever they reach: as only a broken or hostile device would (0804).
 */
async function servedOdd(to: Repository, from: string, refs: Record<string, string>, objects: string[]) {
  return served(to, refs, execFileSync('git', ['pack-objects', '--stdout'], { cwd: from, input: `${objects.join('\n')}\n` }));
}

/** A fetch from a device that answers with these refs and this pack. */
async function served(to: Repository, refs: Record<string, string>, pack: Buffer) {
  const [asking, serving] = duplexPair();
  asking.once('close', () => serving.destroy());
  const answered = (async () => {
    await new Reader(serving).frame();
    serving.write(frame({ refs, size: pack.length }));
    // Done once sent, as a device serving ends its stream.
    serving.end(pack);
  })().catch(() => undefined);
  const got = await fetchPack(to, asking, { refspecs: ['+refs/heads/*:refs/remotes/laptop/*'], maxBytes: 1e9, timeoutMs: 30_000 });
  await answered;
  return got;
}

/** A commit's objects: itself, its trees and its files (`git rev-list --objects`). */
function objectsOf(dir: string, commit: string): string[] {
  return git(dir, 'rev-list', '--objects', commit).split('\n').map((l) => l.split(' ')[0]!);
}

describe('what a pack brings, checked as git checks a fetch', () => {
  const id = 'a'.repeat(40);
  const tree = (...entries: [string, string][]) => Buffer.concat(entries.flatMap(([mode, name]) => [Buffer.from(`${mode} ${name}\0`), Buffer.from(id, 'hex')]));

  it('takes what git writes', () => {
    expect(treeProblem(tree(['100644', 'a.md'], ['40000', 'b'], ['100755', 'run.sh'], ['120000', 'z']))).toBeNull();
    // Old histories' modes, let through as git lets them (0136).
    expect(treeProblem(tree(['100664', 'old.md'], ['040000', 'p']))).toBeNull();
    expect(commitProblem(Buffer.from(`tree ${id}\nparent ${id}\nauthor Ada <a@x> 1700000000 +0100\ncommitter Ada <a@x> 1700000000 +0100\n\nHi\n`))).toBeNull();
    // A time zone written oddly, let through as 0136 does.
    expect(commitProblem(Buffer.from(`tree ${id}\nauthor Ada <a@x> 1700000000 +01\ncommitter Ada <a@x> 1700000000 +01\n\nHi\n`))).toBeNull();
    expect(gitmodulesProblem(Buffer.from('[submodule "lib"]\n\tpath = lib\n\turl = https://example.org/lib.git\n'))).toBeNull();
  });

  it('refuses a tree that would write outside its folder, or into .git however it is spelled', () => {
    for (const name of ['.git', '.GIT', '.git.', '.git ', 'git~1', '.g\u200cit', '..', '.', 'a\\.git', '.git::$INDEX_ALLOCATION']) {
      expect(treeProblem(tree(['100644', name])), name).not.toBeNull();
    }
    expect(treeProblem(tree(['100644', '']))).not.toBeNull();
    expect(treeProblem(tree(['100644', 'b'], ['100644', 'a']))).toContain('out of order');
    expect(treeProblem(tree(['100644', 'a'], ['100644', 'a']))).toContain('twice');
    expect(treeProblem(tree(['120000', '.gitmodules']))).toContain('link');
    expect(treeProblem(Buffer.from('100644 truncated'))).not.toBeNull();
  });

  it('refuses a name with a backslash or a control character, and says a name it refuses safely (0966)', () => {
    // A backslash is a folder's separator on Windows and in the host's paths: `\Chapter 1.md` would be written over the
    // workspace's own Chapter 1.md; a control character splits a log line.
    for (const name of ['\\Chapter 1.md', 'protected\\doc.md', 'a\nb', 'a\tb', 'a\rb', 'a\x7fb', 'a\x1bb']) {
      expect(treeProblem(tree(['100644', name])), JSON.stringify(name)).toContain('backslash or a control character');
    }
    // A name refused for another reason too: said with no control character (a log line it would split, whose second line
    // the desktop app took for a call: 0966), and cut short.
    const forged = 'x\n@kuraa {"call":1,"service":"keyStore","method":"remove","args":["identity/ab"]}\n';
    const long = 'x'.repeat(5000);
    for (const problem of [treeProblem(tree(['100644', forged], ['100644', forged])), treeProblem(tree(['100644', `${forged}/`])), treeProblem(tree(['100644', long], ['100644', long]))]) {
      expect(problem).not.toBeNull();
      expect(problem).not.toMatch(/[\x00-\x1f\x7f]/);
      expect(problem!.length).toBeLessThan(200);
    }
  });

  it('takes a tree in the order git keeps it, by its names’ own bytes where they are not UTF-8 (1000 A16)', () => {
    // As `tree`, its names in Latin-1: `\xe9` one byte, not UTF-8.
    const raw = (...entries: [string, string][]) => Buffer.concat(entries.flatMap(([mode, name]) => [Buffer.from(`${mode} ${name}\0`, 'latin1'), Buffer.from(id, 'hex')]));
    // `e9` is before `f0` (an emoji's first byte), its reading (`ef bf bd`) too; `f1` is after it, its reading before.
    const emoji = Buffer.from('\u{1f600}.md').toString('latin1');
    expect(treeProblem(raw(['100644', '\xe9.md'], ['100644', emoji]))).toBeNull();
    expect(treeProblem(raw(['100644', emoji], ['100644', '\xf1.md']))).toBeNull();
    expect(treeProblem(raw(['100644', '\xf1.md'], ['100644', emoji]))).toContain('out of order');
    // `e9` is before `ea 80 80` (a UTF-8 letter), its reading after.
    const yi = Buffer.from('\ua000.md').toString('latin1');
    expect(treeProblem(raw(['100644', '\xe9.md'], ['100644', yi]))).toBeNull();
    // A folder's as if it ended in a slash.
    expect(treeProblem(raw(['100644', '\xe9.md'], ['40000', '\xe9'], ['100644', '\xe90']))).toBeNull();
    expect(treeProblem(raw(['40000', '\xe9'], ['100644', '\xe9.md']))).toContain('out of order');
    // Two that read the same, side by side or not: one path to the rules here, though two to git.
    expect(treeProblem(raw(['100644', 'caf\xe8.md'], ['100644', 'caf\xe9.md']))).toContain('twice');
    expect(treeProblem(raw(['100644', '\xe8'], ['100644', '\xe80'], ['100644', '\xe9']))).toContain('twice');
  });

  it('refuses a folder, a link or a submodule whose mode git would read as one and the checks here as a file (1000 A16)', () => {
    for (const mode of ['0040000', '40755', '040755', '0120000', '120777', '0160000', '160755']) expect(treeProblem(tree([mode, 'notes'])), mode).toContain('mode is not as git writes it');
    // A file's, however an old program wrote it (0136).
    for (const mode of ['100644', '100664', '100600', '0100644']) expect(treeProblem(tree([mode, 'notes'])), mode).toBeNull();
  });

  it('refuses a commit git would not write, and a .gitmodules that runs a command', () => {
    expect(commitProblem(Buffer.from('author Ada <a@x> 1 +0000\n\nHi\n'))).toContain('without a tree');
    expect(commitProblem(Buffer.from(`tree ${id}\ncommitter Ada <a@x> 1 +0000\n\nHi\n`))).toContain('without an author');
    expect(commitProblem(Buffer.from(`tree ${id}\nauthor Ada a@x 1 +0000\ncommitter Ada <a@x> 1 +0000\n\n`))).toContain('no email');
    expect(commitProblem(Buffer.from(`tree ${id}\nauthor Ada <a@x> 0001 +0000\ncommitter Ada <a@x> 1 +0000\n\n`))).toContain('zeros');
    expect(gitmodulesProblem(Buffer.from('[submodule "x"]\n\turl = --upload-pack=touch /tmp/x\n'))).toContain('dash');
    expect(gitmodulesProblem(Buffer.from('[submodule "x"]\n\tupdate = !rm -rf ~\n'))).toContain('command');
    expect(gitmodulesProblem(Buffer.from('[submodule "../../hooks"]\n\tpath = a\n'))).toContain('..');
  });

  for (const [kind, make] of kinds) {
    it(`says each file the new snapshots hold that is not here, with the commit and path it was seen at, and refuses those not accounted for (0804; ${kind})`, async () => {
      const dir = repo();
      const had = commitFile(dir, 'a.md', 'kept\n');
      // A file in a folder that was never written here: its id alone, as a pack that lacked it would name it.
      const absent = execFileSync('git', ['hash-object', '--stdin'], { cwd: dir, input: 'nowhere\n', encoding: 'utf8' }).trim();
      const inner = execFileSync('git', ['mktree', '--missing'], { cwd: dir, input: `100644 blob ${absent}\tlost.md\n`, encoding: 'utf8' }).trim();
      const kept = git(dir, 'rev-parse', `${had}:a.md`);
      const root = execFileSync('git', ['mktree', '--missing'], { cwd: dir, input: `100644 blob ${kept}\ta.md\n040000 tree ${inner}\tnotes\n`, encoding: 'utf8' }).trim();
      const tip = git(dir, 'commit-tree', root, '-p', had, '-m', 'Lose a file');
      const r = open(make, dir);
      const asked: { absent: string[]; at: unknown }[] = [];
      const said = (unaccounted: boolean) => async (a: string[], where: (oid: string) => unknown) => {
        asked.push({ absent: a, at: where(a[0]!) });
        return unaccounted ? a : [];
      };
      expect(await checkReached(r, [tip], [had], { blobs: said(false) })).toBeNull();
      expect(asked).toEqual([{ absent: [absent], at: { commit: tip, path: 'notes/lost.md' } }]);
      expect(await checkReached(r, [tip], [had], { blobs: said(true) })).toContain(`the file ${absent} is not here`);
    });
  }

  it('takes a ref\'s name only as git takes one (check-ref-format, 0804)', () => {
    for (const ok of ['refs/heads/main', 'refs/spaces/abc/heads/draft-2', 'refs/heads/a.b', 'refs/heads/ünïcode']) expect(refNameOk(ok), ok).toBe(true);
    for (const bad of ['heads/main', 'refs/heads/a..b', 'refs/heads/x.lock', 'refs/heads/.hidden', 'refs/heads/end.', 'refs/heads/end/', 'refs/heads//two', 'refs/heads/a b', 'refs/heads/a~1', 'refs/heads/a^', 'refs/heads/a:b', 'refs/heads/a?', 'refs/heads/a*', 'refs/heads/a[', 'refs/heads/a\\b', 'refs/heads/a@{1}', 'refs/heads/tab\there', `refs/heads/${'x'.repeat(1100)}`]) {
      expect(refNameOk(bad), bad).toBe(false);
    }
  });

  it('hides refs as git\'s transfer.hideRefs: the last that names one decides', () => {
    const hidden = ['refs/kuraa/peer-spaces/', 'refs/spaces/', '!refs/spaces/abc/'];
    expect(isHidden('refs/spaces/abc/heads/main', hidden)).toBe(false);
    expect(isHidden('refs/spaces/def/heads/main', hidden)).toBe(true);
    expect(isHidden('refs/spaces/abcd/heads/main', hidden)).toBe(true);
    expect(isHidden('refs/kuraa/peer-spaces/x/a', hidden)).toBe(true);
    expect(isHidden('refs/heads/main', hidden)).toBe(false);
  });
});

for (const [kind, make] of kinds) {
  describe(`a pack from a device that sends what it should not, taken by ${kind} (0804)`, () => {
    it('refuses a pack without a file its snapshot holds, keeping nothing of it and setting no ref', async () => {
      const a = repo();
      writeFileSync(join(a, 'a.md'), '# A\n');
      const c = commitFile(a, 'b.md', '# B\n');
      const b = git(a, 'rev-parse', `${c}:b.md`);
      const to = repo();
      const r = await servedOdd(open(make, to), a, { 'refs/heads/main': c }, objectsOf(a, c).filter((o) => o !== b));
      expect(r.ok).toBe(false);
      expect(r.said).toContain(`the file ${b} is not here`);
      expect(git(to, 'for-each-ref', 'refs/remotes/')).toBe('');
      expect(() => git(to, 'cat-file', '-e', c)).toThrow();
      expect(readdirSync(join(to, '.git', 'objects')).filter((f) => f.startsWith('incoming-'))).toEqual([]);
    });

    it('refuses a pack holding objects nothing it sends reaches', async () => {
      const a = repo();
      const c = commitFile(a, 'a.md', '# A\n');
      const stray = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: a, input: 'reached by nothing\n', encoding: 'utf8' }).trim();
      const to = repo();
      const r = await servedOdd(open(make, to), a, { 'refs/heads/main': c }, [...objectsOf(a, c), stray]);
      expect(r.ok).toBe(false);
      expect(r.said).toContain(`sent that nothing it sent reaches (${stray})`);
      expect(git(to, 'for-each-ref', 'refs/remotes/')).toBe('');
      expect(() => git(to, 'cat-file', '-e', stray)).toThrow();
    });

    it('refuses a pack whose snapshot names a file with a backslash, which would be written over the workspace\'s own (0966)', async () => {
      const a = repo();
      const mine = commitFile(a, 'Chapter 1.md', '# Mine\n');
      // `\Chapter 1.md` beside Chapter 1.md, as plain git on a Mac makes one (in a space, it was written over the other).
      const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: a, input: 'Theirs\n', encoding: 'utf8' }).trim();
      // By mktree, not the index: Git for Windows' index refuses a path that starts with a backslash, its separator.
      const entries = execFileSync('git', ['ls-tree', mine], { cwd: a, encoding: 'utf8' });
      const tree = execFileSync('git', ['mktree'], { cwd: a, input: `${entries}100644 blob ${blob}\t\\Chapter 1.md\n`, encoding: 'utf8' }).trim();
      const c = git(a, 'commit-tree', tree, '-p', mine, '-m', 'Theirs');
      const to = repo();
      const r = await servedOdd(open(make, to), a, { 'refs/heads/main': c }, objectsOf(a, c));
      expect(r.ok).toBe(false);
      expect(r.said).toContain('backslash');
      expect(git(to, 'for-each-ref', 'refs/remotes/')).toBe('');
      expect(() => git(to, 'cat-file', '-e', c)).toThrow();
    });

    it('takes a pack whose objects are all reached, and of its refs only those named as git names one', async () => {
      const a = repo();
      const c = commitFile(a, 'a.md', '# A\n');
      const to = repo();
      const refs = Object.fromEntries(['main', 'a..b', 'x.lock', '.hidden', 'end.', 'a b'].map((n) => [`refs/heads/${n}`, c]));
      const r = await servedOdd(open(make, to), a, refs, objectsOf(a, c));
      expect(r).toEqual({ ok: true, said: '' });
      expect(git(to, 'for-each-ref', '--format=%(refname)', 'refs/remotes/')).toBe('refs/remotes/laptop/main');
    });

    // git takes such a pack; libgit2, which went round for good taking it in, its memory growing, refuses it.
    it.skipIf(kind !== 'libgit2')('refuses a thin pack that has a file it has too, as a change of one that is a change of it, and asks again (1151)', async () => {
      // As a Kuraa before 1151 sends a change undone.
      const from = repo();
      commitFile(from, 'one.md', 'One, as it was.\n');
      const to = open(make, repo());
      expect((await exchange(open(make, from), to)).ok).toBe(true);
      commitFile(from, 'one.md', 'Another.\n');
      const back = commitFile(from, 'one.md', 'One, as it was.\n', 'Back');
      const raw = (kind: string, name: string) => execFileSync('git', ['cat-file', kind, name], { cwd: from });
      const [was, is] = [git(from, 'rev-parse', 'HEAD:one.md'), git(from, 'rev-parse', 'HEAD~1:one.md')];
      const entry = (type: number, body: Buffer, base?: string) => {
        // Its type and its size, then the base it is a change of, then its bytes.
        const head = [(type << 4) | (body.length & 15)];
        for (let n = body.length >> 4; n; n >>= 7) {
          head[head.length - 1]! |= 0x80;
          head.push(n & 0x7f);
        }
        return Buffer.concat([Buffer.from(head), Buffer.from(base ?? '', 'hex'), deflateSync(body)]);
      };
      // A change that puts in the whole of the new text.
      const change = (base: string, of: string) => entry(7, Buffer.concat([Buffer.from([raw('blob', base).length, raw('blob', of).length, raw('blob', of).length]), raw('blob', of)]), base);
      const entries = [entry(1, raw('commit', 'HEAD~1')), entry(2, raw('tree', 'HEAD~1^{tree}')), change(was, is), entry(1, raw('commit', 'HEAD')), change(is, was)];
      const pack = Buffer.concat([Buffer.from('PACK'), Buffer.from([0, 0, 0, 2, 0, 0, 0, entries.length]), ...entries]);
      const sum = createHash('sha1').update(pack).digest();
      expect(await served(to, { 'refs/heads/main': back }, Buffer.concat([pack, sum]))).toMatchObject({ ok: false, thinRefused: true });
      expect((await to.readMany([is])).get(is)).toBeFalsy();
      // Asked again for none of what it has to be a base (transfer.ts), it comes.
      expect(await exchange(open(make, from), to, { thin: false })).toEqual({ ok: true, said: '' });
      expect((await to.readMany([is])).get(is)?.data.toString()).toBe('Another.\n');
    });

    it('takes away an incoming folder left an hour or more as a quarantine opens, and leaves one still written in', async () => {
      const dir = repo();
      commitFile(dir, 'a.md', '# A\n');
      const objects = join(dir, '.git', 'objects');
      const longAgo = new Date(Date.now() - 2 * 3600_000);
      const folder = (name: string, packAt: Date | null) => {
        const at = join(objects, name);
        mkdirSync(join(at, 'objects', 'pack'), { recursive: true });
        const pack = join(at, 'objects', 'pack', 'part.pack');
        writeFileSync(pack, 'part of a pack');
        if (packAt) utimesSync(pack, packAt, packAt);
        // Its folders' own times last: a file written in a folder changes the folder's.
        utimesSync(join(at, 'objects', 'pack'), longAgo, longAgo);
        utimesSync(at, longAgo, longAgo);
        return at;
      };
      // Left by a stop part way: nothing written in it for two hours.
      const left = folder('incoming-left', longAgo);
      // Made two hours ago, its pack still coming: written in now.
      const coming = folder('incoming-coming', null);
      const q = await open(make, dir).quarantine();
      await q.drop();
      expect(existsSync(left)).toBe(false);
      expect(existsSync(coming)).toBe(true);
    });
  });
}

for (const [serverKind, server] of kinds) {
  for (const [clientKind, client] of kinds) {
    describe(`a pack from ${serverKind} taken by ${clientKind}`, () => {
      it('brings their branches and the spaces this person may read, and nothing a hidden space alone holds', async () => {
        const a = repo();
        const first = commitFile(a, 'notes.md', '# Notes\n');
        const second = commitFile(a, 'more.md', 'More.\n');
        // Two spaces: one this person may read, one not, each with a file only it holds.
        git(a, 'checkout', '-q', '-b', 'open');
        const readable = commitFile(a, 'open.md', 'For everyone who may read it.\n');
        git(a, 'checkout', '-q', 'main');
        git(a, 'checkout', '-q', '-b', 'shut');
        const shut = commitFile(a, 'secret.md', 'Nobody else.\n');
        const secretBlob = git(a, 'rev-parse', 'HEAD:secret.md');
        git(a, 'checkout', '-q', 'main');
        git(a, 'update-ref', 'refs/spaces/abc/heads/main', readable);
        git(a, 'update-ref', 'refs/spaces/def/heads/main', shut);
        git(a, 'branch', '-q', '-D', 'open', 'shut');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        const r = await exchange(from, to, { hidden: ['refs/kuraa/peer-spaces/', 'refs/spaces/', '!refs/spaces/abc/'] });
        expect(r).toEqual({ ok: true, said: '' });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(second);
        expect(git(b, 'rev-parse', 'refs/kuraa/peer-spaces/laptop/abc/heads/main')).toBe(readable);
        expect(git(b, 'for-each-ref', 'refs/kuraa/peer-spaces/laptop/def/')).toBe('');
        expect(() => git(b, 'cat-file', '-e', shut)).toThrow();
        expect(() => git(b, 'cat-file', '-e', secretBlob)).toThrow();
        expect(git(b, 'cat-file', '-p', `${first}:notes.md`)).toBe('# Notes');
        expect(git(b, 'fsck', '--no-dangling', '--connectivity-only', 'refs/remotes/laptop/main')).toBe('');
      });

      it('says how much of the pack has come of its size, from none to all of it (0927)', async () => {
        const a = repo();
        commitFile(a, 'notes.md', 'x'.repeat(200_000));
        const b = repo();
        const said: [number, number][] = [];
        expect((await exchange(open(server, a), open(client, b), { onBytes: (got, size) => void said.push([got, size]) })).ok).toBe(true);
        const size = said[0]![1];
        expect(size).toBeGreaterThan(0);
        expect(said[0]).toEqual([0, size]);
        expect(said.at(-1)).toEqual([size, size]);
        expect(said.every(([, s], i) => s === size && (i === 0 || said[i - 1]![0] <= said[i]![0]))).toBe(true);
      });

      it('sends again only what is new, and takes away what they no longer have', async () => {
        const a = repo();
        commitFile(a, 'notes.md', '# Notes\n');
        git(a, 'branch', 'gone');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        expect(git(b, 'for-each-ref', '--format=%(refname)', 'refs/remotes/laptop/').split('\n')).toEqual(['refs/remotes/laptop/gone', 'refs/remotes/laptop/main']);
        const objects = (dir: string) => Number(/^count: (\d+)/m.exec(git(dir, 'count-objects', '-v'))![1]) + Number(/^in-pack: (\d+)/m.exec(git(dir, 'count-objects', '-v'))![1]);
        const before = objects(b);
        const next = commitFile(a, 'later.md', 'Later.\n');
        git(a, 'branch', '-q', '-D', 'gone');
        expect((await exchange(from, to)).ok).toBe(true);
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(next);
        expect(git(b, 'for-each-ref', 'refs/remotes/laptop/gone')).toBe('');
        // A commit, its tree and the new file: not the history again.
        expect(objects(b) - before).toBe(3);
        // Nothing new: nothing sent, nothing changed.
        expect((await exchange(from, to)).ok).toBe(true);
        expect(objects(b) - before).toBe(3);
      });

      it('sends a file changed as its change, not whole again: a thin pack, its base taken from what it has (0073’s spike)', async () => {
        const a = repo();
        // A chapter of about 30 KB compressed, which would not fit in the room given below if sent whole.
        const words = Array.from({ length: 6000 }, () => randomBytes(4).toString('hex')).join(' ');
        commitFile(a, 'chapter.md', `${words}\n`);
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        // Two words changed: the commit, its tree and the change, in 4 KB.
        const edited = commitFile(a, 'chapter.md', `${words.replace(/^\S+ \S+/, 'Once upon')}\n`);
        expect(await exchange(from, to, { maxBytes: 4000 })).toEqual({ ok: true, said: '' });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(edited);
        expect(git(b, 'cat-file', '-p', `${edited}:chapter.md`)).toBe(`${words.replace(/^\S+ \S+/, 'Once upon')}`);
        expect(git(b, 'fsck', '--no-dangling', '--connectivity-only', 'refs/remotes/laptop/main')).toBe('');
      });

      it.skipIf(serverKind !== 'libgit2')('sends a file changed whole where the version it changed is not on this device (0756)', async () => {
        const a = repo();
        const words = Array.from({ length: 6000 }, () => randomBytes(4).toString('hex')).join(' ');
        commitFile(a, 'chapter.md', `${words}\n`);
        const before = git(a, 'rev-parse', 'HEAD:chapter.md');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        const edited = commitFile(a, 'chapter.md', `${words.replace(/^\S+ \S+/, 'Once upon')}\n`);
        // Let go of here: the change cannot be made, the file goes whole.
        letGo(a, before);
        expect(await exchange(from, to)).toEqual({ ok: true, said: '' });
        expect(git(b, 'cat-file', '-p', `${edited}:chapter.md`)).toBe(`${words.replace(/^\S+ \S+/, 'Once upon')}`);
        expect(git(b, 'fsck', '--no-dangling', '--connectivity-only', 'refs/remotes/laptop/main')).toBe('');
      });

      it('asks again for a pack with no change of a version it let go of, and takes that (0756)', async () => {
        const a = repo();
        const words = Array.from({ length: 6000 }, () => randomBytes(4).toString('hex')).join(' ');
        commitFile(a, 'chapter.md', `${words}\n`);
        const before = git(a, 'rev-parse', 'HEAD:chapter.md');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        const edited = commitFile(a, 'chapter.md', `${words.replace(/^\S+ \S+/, 'Once upon')}\n`);
        letGo(b, before);
        // The thin pack names it: refused, nothing of it kept, and said to be asked again.
        const thin = await exchange(from, to);
        expect(thin).toMatchObject({ ok: false, thinRefused: true });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).not.toBe(edited);
        expect(await exchange(from, to, { thin: false })).toEqual({ ok: true, said: '' });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(edited);
        expect(git(b, 'cat-file', '-p', `${edited}:chapter.md`)).toBe(`${words.replace(/^\S+ \S+/, 'Once upon')}`);
      });

      it('sends nothing they have again where a change was undone, so no tree is sent as a change of itself (0724)', async () => {
        const a = repo();
        // A tree large enough to go as a change (64 bytes or more).
        for (const n of ['one', 'two', 'three', 'four']) commitFile(a, `${n}.md`, `${n}\n`);
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        // A file made and taken away again before they ask: the tree is back to the one they have. Sent as a change of
        // the tree with the file, itself sent as a change of that one, libgit2's indexer waited on itself for good.
        commitFile(a, 'plan.md', 'A plan.\n');
        git(a, 'rm', '-q', 'plan.md');
        git(a, 'commit', '-q', '-m', 'Take the plan away');
        const back = git(a, 'rev-parse', 'HEAD');
        expect(await exchange(from, to)).toEqual({ ok: true, said: '' });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(back);
        expect(git(b, 'fsck', '--no-dangling', '--connectivity-only', 'refs/remotes/laptop/main')).toBe('');
      });

      it('sends no version they have again from a folder the first change left alone, so none is a change of itself (1151)', async () => {
        const a = repo();
        mkdirSync(join(a, 'book'));
        const long = (title: string) => `# ${title}\n${Array.from({ length: 30 }, (_, i) => `Line ${i} of it.`).join('\n')}\n`;
        commitFile(a, 'plan.md', long('Plan'));
        commitFile(a, 'book/one.md', long('One'));
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        expect((await exchange(from, to)).ok).toBe(true);
        // The folder's file changed and changed back, another changing before each: the folder is first met unchanged,
        // and then its old file is one of the versions changed from, and one changed to.
        commitFile(a, 'plan.md', long('Plan, again'));
        commitFile(a, 'book/one.md', long('Another'));
        commitFile(a, 'plan.md', long('Plan, once more'));
        const back = commitFile(a, 'book/one.md', long('One'));
        expect(await exchange(from, to)).toEqual({ ok: true, said: '' });
        expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(back);
        expect(git(b, 'fsck', '--no-dangling', '--connectivity-only', 'refs/remotes/laptop/main')).toBe('');
      });

      it('counts as had only what their refs reach: a commit hidden from this device neither cuts the pack nor is answered about', async () => {
        const a = repo();
        commitFile(a, 'notes.md', '# Notes\n');
        git(a, 'checkout', '-q', '-b', 'shut');
        const shut = commitFile(a, 'secret.md', 'Nobody else.\n');
        git(a, 'checkout', '-q', 'main');
        git(a, 'update-ref', 'refs/spaces/def/heads/main', shut);
        git(a, 'branch', '-q', '-D', 'shut');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        // This device claims the hidden commit (as if it had learned its id): the answer is as if it had not.
        await to.setRef('refs/heads/main', await to.writeCommit({ tree: await to.emptyTree(), parents: [], message: 'Mine\n' }));
        const [asking, serving] = duplexPair();
        const served = servePack(from, serving, { hidden: ['refs/spaces/', 'refs/kuraa/peer-spaces/'] });
        const frame = (v: unknown) => {
          const json = Buffer.from(JSON.stringify(v));
          const head = Buffer.alloc(4);
          head.writeUInt32BE(json.length);
          return Buffer.concat([head, json]);
        };
        asking.end(frame({ want: ['refs/heads/', 'refs/spaces/'], have: [shut] }));
        const chunks: Buffer[] = [];
        for await (const c of asking) chunks.push(c as Buffer);
        await served;
        const all = Buffer.concat(chunks);
        const header = JSON.parse(all.subarray(4, 4 + all.readUInt32BE(0)).toString());
        expect(Object.keys(header.refs)).toEqual(['refs/heads/main']);
        const pack = all.subarray(4 + all.readUInt32BE(0));
        expect(pack.length).toBe(header.size);
        // The whole of main (its commit, tree and file): the hidden commit, which reaches it, not taken for had.
        expect(pack.subarray(0, 4).toString()).toBe('PACK');
        expect(pack.readUInt32BE(8)).toBe(3);
      });

      it('keeps a small pack as objects of their own and a large one as a pack, as git\'s fetch does', async () => {
        const a = repo();
        commitFile(a, 'notes.md', '# Notes\n');
        const b = repo();
        const from = open(server, a);
        const to = open(client, b);
        const packs = () => readdirSync(join(b, '.git', 'objects', 'pack')).filter((f) => f.endsWith('.pack')).length;
        expect((await exchange(from, to)).ok).toBe(true);
        expect(packs()).toBe(0);
        expect(git(b, 'cat-file', '-p', 'refs/remotes/laptop/main:notes.md')).toBe('# Notes');
        // A hundred files and more: a pack.
        for (let i = 0; i < 120; i++) writeFileSync(join(a, `scene-${i}.md`), `Scene ${i}.\n`);
        git(a, 'add', '-A');
        git(a, 'commit', '-q', '-m', 'Many');
        expect((await exchange(from, to)).ok).toBe(true);
        expect(packs()).toBe(1);
        expect(git(b, 'cat-file', '-p', 'refs/remotes/laptop/main:scene-119.md')).toBe('Scene 119.');
        expect(readdirSync(join(b, '.git', 'objects')).filter((f) => f.startsWith('incoming-'))).toEqual([]);
      });

      it('takes nothing larger than there is room for, and sets no ref', async () => {
        const a = repo();
        commitFile(a, 'big.md', randomBytes(150_000).toString('base64'));
        const b = repo();
        const r = await exchange(open(server, a), open(client, b), { maxBytes: 1000 });
        expect(r.ok).toBe(false);
        expect(r.said).toContain('room');
        expect(git(b, 'for-each-ref', 'refs/remotes/')).toBe('');
      });

      it('refuses a pack holding what git would refuse, and sets no ref to it', async () => {
        const a = repo();
        commitFile(a, 'notes.md', '# Notes\n');
        // A tree with an entry named .git, made as only a hostile device would.
        const blob = git(a, 'hash-object', '-w', '--stdin');
        const bad = execFileSync('git', ['hash-object', '-t', 'tree', '-w', '--literally', '--stdin'], {
          cwd: a,
          input: Buffer.concat([Buffer.from('100644 .git\0'), Buffer.from(blob, 'hex')]),
        }).toString().trim();
        const evil = git(a, 'commit-tree', bad, '-p', 'HEAD', '-m', 'Evil');
        git(a, 'update-ref', 'refs/heads/main', evil);
        const b = repo();
        const r = await exchange(open(server, a), open(client, b));
        expect(r.ok).toBe(false);
        expect(r.said).toContain('.git');
        expect(git(b, 'for-each-ref', 'refs/remotes/')).toBe('');
        // Nothing of it kept (0136): not the tree, nor its commit, nor the folder it was held in.
        expect(() => git(b, 'cat-file', '-e', bad)).toThrow();
        expect(() => git(b, 'cat-file', '-e', evil)).toThrow();
        expect(readdirSync(join(b, '.git', 'objects')).filter((f) => f.startsWith('incoming-'))).toEqual([]);
      });
    });
  }
}

if (lg) {
  describe('a pack that leaves past versions out, for a device that lets them go (0769)', () => {
    const libgit2 = (d: string) => new LibgitRepository(lg!, d, {}, GitProgram.at(d));
    /** Bytes that do not pack smaller: a file's version as a picture's would be. */
    const noise = (n: number) => randomBytes(n).toString('base64');

    /** A history with a large file changed once: its first version now only a past one. */
    function history() {
      const a = repo();
      const first = commitFile(a, 'paper.pdf', noise(3000));
      const v1 = git(a, 'rev-parse', `${first}:paper.pdf`);
      commitFile(a, 'notes.md', '# Notes\n');
      const last = commitFile(a, 'paper.pdf', noise(3000));
      const v2 = git(a, 'rev-parse', `${last}:paper.pdf`);
      return { a, first, v1, last, v2 };
    }

    /** A whole copy over `dir`: what it answers for each challenge, and each version it gives, as it holds them. */
    function wholeCopy(dir: string, o: { proves?: boolean; gives?: boolean } = {}): WholeCopies {
      const read = (oid: string) => execFileSync('git', ['cat-file', 'blob', oid], { cwd: dir });
      return {
        prove: async (asked) => new Map(o.proves === false ? [] : asked.map((x) => [x.oid, proofOf(x.word, read(x.oid))])),
        get: async (wanted) => new Map(o.gives === false ? [] : wanted.map((w) => [w.oid, read(w.oid)])),
      };
    }

    async function leaving(from: Repository, to: Repository, copies: WholeCopies) {
      const [asking, serving] = duplexPair();
      asking.once('close', () => serving.destroy());
      const served = servePack(from, serving, { hidden: [] });
      const got = await fetchPack(to, asking, { refspecs: ['+refs/heads/*:refs/remotes/laptop/*'], maxBytes: 1e9, timeoutMs: 30_000, leaveOut: { minBytes: 1000, copies } });
      await served;
      return got;
    }

    it('leaves a past version out, and lists it as let go of once a whole copy proves it holds it', async () => {
      const { a, v1, last, v2 } = history();
      const b = repo();
      expect(await leaving(open(libgit2, a), open(libgit2, b), wholeCopy(a))).toEqual({ ok: true, said: '' });
      expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(last);
      // The current version came, the past one did not: listed, with where a whole copy finds it and three challenges left.
      expect(git(b, 'cat-file', '-e', v2)).toBe('');
      expect(() => git(b, 'cat-file', '-e', v1)).toThrow();
      const item = await letGoListFor(join(b, '.git')).get(v1);
      expect(item).toMatchObject({ type: 'blob', space: '', path: 'paper.pdf', size: 4000 });
      // A commit that has it there, as a whole copy is asked for it.
      expect(git(b, 'rev-parse', `${item!.commit}:paper.pdf`)).toBe(v1);
      expect(item!.challenges).toHaveLength(3);
    });

    it('fetches a past version left out whole where no whole copy proves it holds it', async () => {
      const { a, v1 } = history();
      const b = repo();
      expect((await leaving(open(libgit2, a), open(libgit2, b), wholeCopy(a, { proves: false }))).ok).toBe(true);
      expect(git(b, 'cat-file', '-e', v1)).toBe('');
      expect(existsSync(letGoFile(join(b, '.git')))).toBe(false);
    });

    it('fails, setting no ref, where a version left out can be had from no whole copy', async () => {
      const { a } = history();
      const b = repo();
      const r = await leaving(open(libgit2, a), open(libgit2, b), wholeCopy(a, { proves: false, gives: false }));
      expect(r.ok).toBe(false);
      expect(git(b, 'for-each-ref', 'refs/remotes/')).toBe('');
    });

    it('lets a device that let a version go serve its history to one that lets it go too, giving up half its challenges', async () => {
      const { a, first, v1, last } = history();
      // The serving device let the first version go, as housekeeping does (0756): listed, then taken out of its objects.
      const served = repo();
      git(served, 'fetch', '-q', '--update-head-ok', a, 'main:main');
      const data = execFileSync('git', ['cat-file', 'blob', v1], { cwd: served });
      await letGoListFor(join(served, '.git')).add(new Map([[v1, { type: 'blob' as const, size: data.length, space: '', commit: first, path: 'paper.pdf', challenges: challengesFor(data, 4) }]]));
      const from = open(libgit2, served);
      await from.dropVersions([v1]);
      expect(() => git(served, 'cat-file', '-e', v1)).toThrow();
      const b = repo();
      expect(await leaving(from, open(libgit2, b), wholeCopy(a))).toEqual({ ok: true, said: '' });
      expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(last);
      expect(() => git(b, 'cat-file', '-e', v1)).toThrow();
      // Two of its four challenges given: one asked as it was listed there, one kept; the serving device keeps two.
      expect((await letGoListFor(join(b, '.git')).get(v1))!.challenges).toHaveLength(1);
      expect((await letGoListFor(join(served, '.git')).get(v1))!.challenges).toHaveLength(2);
    });
  });
}

// 0970: what a device is served was a deny-list (PEER_SPACES, SEALED_SPACES, packs, `refs/spaces/` but the readable),
// so a namespace it did not name was served to whoever asked for it: a personal backup's copies of the spaces
// (`refs/kuraa/backup-spaces/`), the device data fetched of others (`refs/kuraa/fetched/`). Now only what a fetch asks
// for and the device's person is let have.
describe('what a device is served of its refs (0970)', () => {
  const reads = 'a'.repeat(32);
  const shut = 'b'.repeat(32);
  /** The access of a device whose only other member is `them`, `person`'s, who reads `reads` and not `shut`. */
  async function accessFor(o: { server?: boolean; sealed?: boolean } = {}): Promise<Access> {
    const policy = {
      founded: true, sealed: !!o.sealed, spaces: new Map([[reads, {}], [shut, {}]]), rules: new Map(),
      mayRead: (p: string | null, id: string) => p === 'person' && id === reads,
      isServer: (p: string | null) => !!o.server && p === 'person',
      can: () => false,
    } as unknown as Policy;
    const identity = { membersOfRecord: async () => [{ key: 'them' }], whoIs: async (d: string) => (d === 'them' ? 'person' : 'me'), policy: async () => policy, withheldReaders: async () => new Map() } as unknown as Identity;
    const access = new Access({ git: () => { throw new Error('not here'); }, myKey: () => 'mine', identity, closing: () => false, sayHealth: async () => undefined, isThere: () => false });
    await access.update();
    return access;
  }

  /** A device's repository holding every namespace it keeps, each but the shown ones at a commit only they reach. */
  function holding(): { dir: string; main: string; hiddenOnly: string } {
    const dir = repo();
    const main = commitFile(dir, 'notes.md', '# Notes\n');
    git(dir, 'checkout', '-q', '-b', 'other');
    const hiddenOnly = commitFile(dir, 'secret.md', 'Only for its readers.\n');
    git(dir, 'checkout', '-q', 'main');
    git(dir, 'branch', '-q', '-D', 'other');
    git(dir, 'update-ref', `refs/spaces/${reads}/heads/main`, main);
    git(dir, 'update-ref', `refs/kuraa/data/code/${'d'.repeat(64)}`, main);
    for (const ref of [
      `refs/spaces/${shut}/heads/main`, `refs/kuraa/backup-spaces/backup/${shut}/heads/main`, `refs/kuraa/fetched/laptop/code/${'c'.repeat(64)}`,
      `refs/kuraa/peer-spaces/laptop/${shut}/heads/main`, `refs/kuraa/sealed-spaces/${shut}/heads/main`, 'refs/kuraa/outputs/x', 'refs/tags/v1',
      'refs/remotes/laptop/main', 'refs/kuraa/somewhere-new/x',
    ]) git(dir, 'update-ref', ref, hiddenOnly);
    return { dir, main, hiddenOnly };
  }

  /** The refs a device answers an ask for `want` with, as a changed device would ask: its first frame's. */
  async function servedRefs(dir: string, hidden: string[], want: string[]): Promise<string[]> {
    const [asking, serving] = duplexPair();
    asking.once('close', () => serving.destroy());
    const served = servePack(open(kinds[0]![1], dir), serving, { hidden });
    asking.write(frame({ want, have: [] }));
    const said = (await new Reader(asking).frame()) as { refs: Record<string, string> };
    asking.destroy();
    await served;
    return Object.keys(said.refs).sort();
  }

  it('serves a member only the branches, the shelves and the spaces its person reads, whatever it asks for', async () => {
    const { dir } = holding();
    const hidden = (await accessFor()).hiddenRefs('them');
    const shown = [`refs/heads/main`, `refs/kuraa/data/code/${'d'.repeat(64)}`, `refs/spaces/${reads}/heads/main`].sort();
    // Every namespace there is, asked at once (`refs/` itself is no prefix a want may name).
    const everything = ['refs/heads/', 'refs/spaces/', 'refs/kuraa/', 'refs/tags/', 'refs/remotes/'];
    expect(await servedRefs(dir, hidden, everything)).toEqual(shown);
    for (const want of ['refs/kuraa/backup-spaces/', 'refs/kuraa/fetched/', 'refs/kuraa/peer-spaces/', 'refs/kuraa/sealed-spaces/', 'refs/tags/', 'refs/remotes/', 'refs/kuraa/somewhere-new/']) {
      expect(await servedRefs(dir, hidden, [want]), want).toEqual([]);
    }
    expect(await servedRefs(dir, hidden, ['refs/kuraa/'])).toEqual([`refs/kuraa/data/code/${'d'.repeat(64)}`]);
  });

  it('serves a server of a sealed workspace neither branches nor shelves, nor any copy of a space it does not read (0757)', async () => {
    const { dir } = holding();
    const access = await accessFor({ server: true, sealed: true });
    expect(access.withholdsBranches('them')).toBe(true);
    // Its person reads `reads` in this stand-in policy, so that one space is all it is shown.
    expect(await servedRefs(dir, access.hiddenRefs('them'), ['refs/heads/', 'refs/spaces/', 'refs/kuraa/', 'refs/tags/', 'refs/remotes/'])).toEqual([`refs/spaces/${reads}/heads/main`]);
  });

  it('serves the fetches the current release makes as before: branches, spaces and shelves, each asked apart', async () => {
    const { dir, main } = holding();
    const b = repo();
    const access = await accessFor();
    const hidden = access.hiddenRefs('them');
    expect(await exchange(open(kinds[0]![1], dir), open(kinds[0]![1], b), { hidden })).toEqual({ ok: true, said: '' });
    expect(git(b, 'rev-parse', 'refs/remotes/laptop/main')).toBe(main);
    expect(git(b, 'for-each-ref', '--format=%(refname)', 'refs/kuraa/peer-spaces/')).toBe(`refs/kuraa/peer-spaces/laptop/${reads}/heads/main`);
    expect((await exchange(open(kinds[0]![1], dir), open(kinds[0]![1], b), { hidden, refspecs: ['+refs/kuraa/data/*:refs/kuraa/fetched/laptop/*'] })).ok).toBe(true);
    expect(git(b, 'for-each-ref', '--format=%(refname)', 'refs/kuraa/fetched/')).toBe(`refs/kuraa/fetched/laptop/code/${'d'.repeat(64)}`);
    expect((await exchange(open(kinds[0]![1], dir), open(kinds[0]![1], b), { hidden, refspecs: [`+refs/spaces/${reads}/heads/*:refs/whole/*`] })).ok).toBe(true);
    expect(git(b, 'rev-parse', 'refs/whole/main')).toBe(main);
  });
});

/** A workspace's transfer (transfer.ts) fetching into `to` by the git program, from the link `linkTo` gives; what it logs in `said`. */
function transferInto(to: string, linkTo: () => PeerLink | undefined, said: string[]): GitTransfer {
  const repository = open(kinds[0]![1], to);
  return new GitTransfer({
    git: () => repository, dir: () => to, log: (m) => void said.push(m), closing: () => false, linkTo: async () => linkTo(),
    spacesSealedOnly: () => false, branchesWithheld: () => false, readsNoSpace: () => true, letGoOfSpaces: () => undefined,
    can: () => false, myKey: () => 'm'.repeat(64), links: () => new Map(), isOut: () => false, hintsFrom: () => false, hiddenRefs: () => [], webOrigin: () => null,
  });
}

// 1000 A5: a sync's fetch was stopped ten minutes in, however much was still coming, and the pack asked whole again: on a
// slow link, for ever. A sync's fetch is stopped only once nothing has come for ten minutes (a join's, five, as ever).
describe('a sync\'s fetch from a device (transfer.ts, 1000 A5)', () => {
  afterEach(() => void vi.useRealTimers());

  /** A device whose pack comes a piece at a time, a minute between pieces, `pieces` of them; then nothing (`stops`), or its end. */
  async function slowly(o: { pieces: number; stops?: boolean }) {
    const from = repo();
    const tip = commitFile(from, 'notes.md', `${randomBytes(4096).toString('hex')}\n`);
    const pack = execFileSync('git', ['pack-objects', '--stdout'], { cwd: from, input: `${objectsOf(from, tip).join('\n')}\n` });
    const to = repo();
    const [asking, serving] = duplexPair();
    asking.once('close', () => serving.destroy());
    const link = { key: 'k'.repeat(64), accepted: true, openGit: () => asking } as unknown as PeerLink;
    const said: string[] = [];
    const transfer = transferInto(to, () => link, said);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let result: boolean | null = null;
    const fetched = transfer.fetch('laptop').then((ok) => (result = ok));
    await new Reader(serving).frame();
    serving.write(frame({ refs: { 'refs/heads/main': tip }, size: pack.length }));
    const piece = Math.ceil(pack.length / (o.pieces + 1));
    for (let i = 0; i < o.pieces; i++) {
      serving.write(pack.subarray(i * piece, (i + 1) * piece));
      await vi.advanceTimersByTimeAsync(60_000);
    }
    if (o.stops) await vi.advanceTimersByTimeAsync(10 * 60_000);
    else serving.end(pack.subarray(o.pieces * piece));
    // What is left is libgit2's and git's own (real time): waited for with the timers as they are.
    await vi.waitFor(() => expect(result).not.toBeNull(), { timeout: 20_000 });
    await fetched;
    return { result, said, to, tip };
  }

  it('is not stopped while the pack keeps coming, however long it takes', async () => {
    const { result, said, to, tip } = await slowly({ pieces: 15 });
    expect(said).toEqual([]);
    expect(result).toBe(true);
    expect(git(to, 'rev-parse', 'refs/remotes/laptop/main')).toBe(tip);
  });

  it('is stopped once nothing has come for ten minutes', async () => {
    const { result, said, to } = await slowly({ pieces: 2, stops: true });
    expect(result).toBe(false);
    expect(said.join('\n')).toContain('nothing came for 600 s');
    expect(git(to, 'for-each-ref', 'refs/remotes/')).toBe('');
  });
});

// 1000 A16: a thin pack refused (0756) was asked again on the link the fetch began with, though it may have been replaced
// meanwhile, or closed: a stream asked of a closed link threw. Asked again on the link the device has now, or not at all.
describe('a thin pack refused, asked again (transfer.ts, 1000 A16)', () => {
  /** A device that answers with a pack thin against a version `to` has not, then (asked for none) with a whole one. */
  function thinThenWhole() {
    const from = repo();
    const base = commitFile(from, 'notes.md', `${Array.from({ length: 400 }, (_, i) => `line ${i} of the notes`).join('\n')}\n`);
    const tip = commitFile(from, 'notes.md', `${Array.from({ length: 401 }, (_, i) => `line ${i} of the notes`).join('\n')}\n`);
    const thin = execFileSync('git', ['pack-objects', '--stdout', '--thin', '--revs'], { cwd: from, input: `${tip}\n^${base}\n` });
    const whole = execFileSync('git', ['pack-objects', '--stdout'], { cwd: from, input: `${objectsOf(from, tip).join('\n')}\n` });
    const asked: unknown[] = [];
    const answering = () => {
      const [asking, serving] = duplexPair();
      asking.once('close', () => serving.destroy());
      void (async () => {
        const ask = (await new Reader(serving).frame()) as { thin?: false };
        asked.push(ask.thin);
        const pack = ask.thin === false ? whole : thin;
        serving.write(frame({ refs: { 'refs/heads/main': tip }, size: pack.length }));
        serving.end(pack);
      })().catch(() => undefined);
      return asking;
    };
    // This device has work of its own (so it says what it has, and a thin pack may be sent it).
    const to = repo();
    commitFile(to, 'mine.md', 'mine\n');
    return { to, tip, asked, answering };
  }

  it('asks again on the link its device has now, the first having closed meanwhile', async () => {
    const { to, tip, asked, answering } = thinThenWhole();
    let now: PeerLink;
    const first = {
      key: 'k'.repeat(64), accepted: true, closed: false,
      openGit: () => {
        // Asked once, then replaced by another link to the device: a stream asked of it now would throw, as one did.
        if (first.closed) throw new TypeError('Cannot read properties of null (reading \'addMessage\')');
        first.closed = true;
        now = { key: first.key, accepted: true, closed: false, openGit: answering } as unknown as PeerLink;
        return answering();
      },
    };
    now = first as unknown as PeerLink;
    const said: string[] = [];
    expect(await transferInto(to, () => now, said).fetch('laptop')).toBe(true);
    expect(asked).toEqual([undefined, false]);
    expect(git(to, 'rev-parse', 'refs/remotes/laptop/main')).toBe(tip);
  });

  it('asks nothing again where the device has no link now', async () => {
    const { to, asked, answering } = thinThenWhole();
    let now: PeerLink | undefined;
    const first = { key: 'k'.repeat(64), accepted: true, closed: false, openGit: () => ((first.closed = true), (now = undefined), answering()) };
    now = first as unknown as PeerLink;
    const said: string[] = [];
    expect(await transferInto(to, () => now, said).fetch('laptop')).toBe(false);
    expect(asked).toEqual([undefined]);
    expect(git(to, 'for-each-ref', 'refs/remotes/')).toBe('');
  });
});

// 0901: a stream the other device closed with nothing on it said "the stream ended before its frame", as one cut short
// in its first bytes did: one is a refusal or a link replaced, asked again; the other a fault.
describe('the room on the disk, fetch by fetch (0121; 1000 R9)', () => {
  /** A fetch that waits at a gate, saying when it began. */
  const held = () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    return { gate, open };
  };

  it('while room is short, one fetch at a time, of branches or of sealed refs alike, each measuring the room in its turn', async () => {
    let free = 5 * 1024 ** 3;
    let measured = 0;
    const measure = async () => (measured++, free);
    const began: string[] = [];
    const first = held();
    const branches = inRoomTurn(measure, async (room) => {
      began.push(`branches ${room}`);
      await first.gate;
      free -= 1024 ** 3;
    });
    const sealed = inRoomTurn(measure, async (room) => void began.push(`sealed refs ${room}`));
    await new Promise((r) => setTimeout(r, 20));
    // The second waits for the first, and sees the room the first left.
    expect(began).toEqual([`branches ${5 * 1024 ** 3}`]);
    first.open();
    await Promise.all([branches, sealed]);
    expect(began).toEqual([`branches ${5 * 1024 ** 3}`, `sealed refs ${4 * 1024 ** 3}`]);
    expect(measured).toBe(4);
  });

  it('with room enough, each at once', async () => {
    const measure = async () => 100 * 1024 ** 3;
    const first = held();
    const began: string[] = [];
    const one = inRoomTurn(measure, async () => {
      began.push('branches');
      await first.gate;
    });
    await inRoomTurn(measure, async () => void began.push('sealed refs'));
    expect(began).toEqual(['branches', 'sealed refs']);
    first.open();
    await one;
  });
});

describe('fetches served a device at once (transfer.ts, 1000 R9)', () => {
  it('counts its fetches of sealed refs with its packs: past the most at once, either refused saying it is busy', async () => {
    const dir = repo();
    const serving: Duplex[] = [];
    const ctx = {
      dir: () => dir, log: () => undefined, closing: () => false, isOut: () => false, myKey: () => 'a'.repeat(64),
      can: () => false, hiddenRefs: () => [],
      // Its sealed refs served until the stream closes.
      sealedRefs: () => ({ serve: (stream: Duplex) => (serving.push(stream), new Promise<void>((done) => stream.once('close', () => done()))) }),
    } as unknown as TransferContext;
    const transfer = new GitTransfer(ctx);
    const link = { key: 'b'.repeat(64), accepted: true } as unknown as PeerLink;
    const ask = (service: string, protocol: string) => {
      const [asking, served] = duplexPair();
      transfer.serveGit(link, service, protocol, served);
      return { asking, served };
    };
    const refused = async (s: Duplex) => ((await new Reader(s).frame()) as { error?: string }).error;
    const sealed = Array.from({ length: 5 }, () => ask(SEALED_PACK_SERVICE, SEALED_VERSION));
    expect(serving).toHaveLength(5);
    expect(await refused(ask(SEALED_PACK_SERVICE, SEALED_VERSION).asking)).toMatch(/busy: 5 fetches of yours are going already/);
    expect(await refused(ask(PACK_SERVICE, '').asking)).toMatch(/busy/);
    expect(serving).toHaveLength(5);
    // One done, another may begin.
    sealed[0]!.served.destroy();
    await new Promise((r) => setTimeout(r, 10));
    ask(SEALED_PACK_SERVICE, SEALED_VERSION);
    expect(serving).toHaveLength(6);
    for (const s of serving) s.destroy();
  });

  it.each([PACK_SERVICE, VERSIONS_SERVICE])('counts one no longer whose stream closed before it was answered, its link replaced meanwhile: %s', async (service) => {
    const dir = repo();
    const tip = commitFile(dir, 'a.md', 'One.\n');
    const git = open((d) => ProgramRepository.at(d), dir);
    // Its refs read a moment longer than its link stays.
    let read!: () => void;
    const reading = new Promise<void>((r) => (read = r));
    let asked = false;
    const refs = git.refs.bind(git);
    git.refs = async (...prefixes) => {
      asked = true;
      await reading;
      return refs(...prefixes);
    };
    const transfer = new GitTransfer({
      dir: () => dir, git: () => git, log: () => undefined, closing: () => false, isOut: () => false, myKey: () => 'a'.repeat(64),
      can: () => true, hiddenRefs: () => [],
    } as unknown as TransferContext);
    const [asking, served] = duplexPair();
    transfer.serveGit({ key: 'b'.repeat(64), accepted: true } as unknown as PeerLink, service, '', served);
    // It has all there is: nothing to send but the refs, or the word that it is here.
    asking.write(frame(service === PACK_SERVICE ? { want: ['refs/heads/'], have: [tip] } : { kind: 'have', items: [{ space: '', commit: tip, path: 'a.md', oid: '0'.repeat(40) }] }));
    await vi.waitFor(() => expect(asked).toBe(true));
    expect(transfer.busy()).toBe(true);
    const closed = new Promise((r) => served.once('close', r));
    served.destroy();
    await closed;
    read();
    await vi.waitFor(() => expect(transfer.busy()).toBe(false));
  });
});

describe('a stream closed unanswered (0901)', () => {
  it('is said as unanswered where nothing came on it, and as ended before its frame where a part of one did', async () => {
    const [x, y] = duplexPair();
    y.end();
    await expect(new Reader(x).frame()).rejects.toThrow(NO_ANSWER);
    const [p, q] = duplexPair();
    q.end(Buffer.from([0, 0]));
    await expect(new Reader(p).frame()).rejects.toThrow('the stream ended before its frame');
  });
});
