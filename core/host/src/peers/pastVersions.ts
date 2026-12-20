// Past versions a device let go of, asked of a whole copy (0756): a stream of the link's own (`kuraa-past-versions`,
// beside `kuraa-pack`), framed as packs are (packs.ts).
//
//   asking:   a frame { kind, items: [{ space, commit, path, oid, word? }] }, or for `blocks`
//             [{ oid, log, first, last, word }]
//   serving:  a frame { versions: [{ oid, has, size?, proof? }] }, then, for `get`, the bytes of each it has, one
//             after another, in the order asked
//
// `get` sends the versions; `have` says only whether it has them (a device confirms a whole copy holds a version
// before it lets go of its own); `prove` answers a challenge about each: SHA-256 of the word and the version, which
// a device worked out before it let go, so a whole copy shows it still has what it says without sending it.
//
// `blocks` is a carrier's (0756, step 8): in a sealed space a version is held whole in a pack of a device's log, which
// a carrier keeps unopened. The challenge is about the blocks its entry spans, as sealed: SHA-256 of the word and
// those blocks, one after another, answered only from blocks the carrier holds (never fetched to answer).
//
// Nothing is given by a bare id (0071): the asker names the space ('' for the workspace's own history), a commit and a
// path, and a version is given only where a branch of that space the asking person may read (not hidden from them,
// as packs hide) reaches the commit, and the commit's tree has that version at that path.
import type { Duplex } from 'node:stream';
import { proofOf, WORD_BYTES } from './letGo.js';
import type { Repository } from '../repository.js';
import { SPACES } from '../base/spaceRefs.js';
import { frame, isHidden, Reader } from './packs.js';
import { saidByPeer } from './said.js';

export const VERSIONS_SERVICE = 'kuraa-past-versions';
export const VERSIONS_VERSION = 'past=1';

const ID = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const SPACE = /^[A-Za-z0-9_-]{0,128}$/;
const WORD = new RegExp(`^[0-9a-f]{${WORD_BYTES * 2}}$`);
/** The most versions asked at once. */
export const MAX_ASKED = 64;

export type VersionsKind = 'get' | 'have' | 'prove' | 'blocks';

/** A challenge about a sealed log's blocks (0756, step 8): the log's key, its first and last block, the word. */
export interface BlocksAsked {
  /** The version they hold, by which the answer is known (not said to the carrier for anything else). */
  oid: string;
  log: string;
  first: number;
  last: number;
  word: string;
}

/** The most blocks one challenge spans (4 GiB of them): a version larger is not let go of by its blocks. */
export const MAX_PROVED_BLOCKS = 4096;
const LOG = /^[0-9a-f]{64}$/;

function blocksAsked(v: unknown): BlocksAsked | null {
  if (!v || typeof v !== 'object') return null;
  const { oid, log, first, last, word } = v as Record<string, unknown>;
  if (typeof oid !== 'string' || !ID.test(oid) || typeof log !== 'string' || !LOG.test(log) || typeof word !== 'string' || !WORD.test(word)) return null;
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || (first as number) < 0 || (last as number) < (first as number) || (last as number) - (first as number) >= MAX_PROVED_BLOCKS) return null;
  return { oid, log, first: first as number, last: last as number, word };
}

/** A version asked for: where it is, and what it is. */
export interface VersionAsked {
  /** The space whose history has it ('' for the workspace's own). */
  space: string;
  commit: string;
  path: string;
  oid: string;
  /** For `prove`: the challenge's word, 32 bytes as hex. */
  word?: string;
}

export interface VersionAnswer {
  oid: string;
  has: boolean;
  size?: number;
  /** For `prove`: SHA-256 of the word's bytes and the version, as hex. */
  proof?: string;
}


function asked(v: unknown): VersionAsked | null {
  if (!v || typeof v !== 'object') return null;
  const { space, commit, path, oid, word } = v as Record<string, unknown>;
  if (typeof space !== 'string' || !SPACE.test(space)) return null;
  if (typeof commit !== 'string' || !ID.test(commit) || typeof oid !== 'string' || !ID.test(oid)) return null;
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.split('/').some((p) => !p || p === '.' || p === '..')) return null;
  if (word !== undefined && (typeof word !== 'string' || !WORD.test(word))) return null;
  return { space, commit, path, oid, ...(word ? { word } : {}) };
}

/**
 * Serve a device's ask for versions (it asked on `stream`), from `repo`, which keeps the whole history. Only what a
 * branch of the space not hidden from its person reaches is given (`hidden`, as packs hide refs). A carrier answers
 * `blocks` (`blocks`, from the logs it keeps), and, where it is no whole copy too (`whole` false), nothing else.
 */
export async function serveVersions(
  repo: Repository,
  stream: Duplex,
  o: { hidden: string[]; whole?: boolean; blocks?: (log: string, first: number, last: number, word: string) => Promise<string | null> },
): Promise<void> {
  const reader = new Reader(stream);
  try {
    const ask = (await reader.frame()) as { kind?: unknown; items?: unknown };
    const kind = ask.kind === 'get' || ask.kind === 'have' || ask.kind === 'prove' || ask.kind === 'blocks' ? ask.kind : null;
    if (!kind || !Array.isArray(ask.items)) throw new Error('not an ask for versions');
    if (kind === 'blocks') {
      const versions: VersionAnswer[] = [];
      for (const a of ask.items.slice(0, MAX_ASKED).map(blocksAsked)) {
        const proof = a && o.blocks ? await o.blocks(a.log, a.first, a.last, a.word).catch(() => null) : null;
        versions.push({ oid: a?.oid ?? '', has: !!proof, ...(proof ? { proof } : {}) });
      }
      await new Promise<void>((done) => {
        stream.once('finish', done).once('close', done);
        stream.end(frame({ versions }));
      });
      return;
    }
    if (o.whole === false) throw new Error('not a whole copy: it keeps sealed logs alone');
    const items = ask.items.slice(0, MAX_ASKED).map(asked);
    const tips = new Map<string, string[]>();
    const tipsOf = async (space: string) => {
      let t = tips.get(space);
      if (!t) {
        const prefix = space ? `${SPACES}${space}/heads/` : 'refs/heads/';
        t = [...new Set((await repo.refs(prefix)).filter((r) => !isHidden(r.name, o.hidden)).map((r) => r.oid))];
        tips.set(space, t);
      }
      return t;
    };
    const reached = new Map<string, boolean>();
    const may = async (a: VersionAsked) => {
      const key = `${a.space}\0${a.commit}`;
      if (!reached.has(key)) {
        const t = await tipsOf(a.space);
        reached.set(key, t.includes(a.commit) || (t.length > 0 && (await repo.mergeBases(a.commit, t)).includes(a.commit)));
      }
      if (!reached.get(key)) return false;
      const at = (await repo.list(a.commit, { paths: [a.path], mayFail: true })).find((e) => e.path === a.path);
      return at?.oid === a.oid && at.type === 'blob' && (await repo.has(a.oid));
    };
    const versions: VersionAnswer[] = [];
    const sending: Buffer[] = [];
    for (const a of items) {
      if (!a || !(await may(a))) {
        versions.push({ oid: a?.oid ?? '', has: false });
        continue;
      }
      if (kind === 'have') {
        versions.push({ oid: a.oid, has: true });
        continue;
      }
      const bytes = await repo.read(a.oid);
      if (kind === 'prove') versions.push({ oid: a.oid, has: true, ...(a.word ? { proof: proofOf(a.word, bytes) } : {}) });
      else {
        versions.push({ oid: a.oid, has: true, size: bytes.length });
        sending.push(bytes);
      }
    }
    stream.write(frame({ versions }));
    for (const b of sending) stream.write(b);
    await new Promise<void>((done) => {
      stream.once('finish', done).once('close', done);
      stream.end();
    });
  } catch (e) {
    if (!stream.destroyed && !stream.writableEnded) stream.end(frame({ error: (e as Error).message.slice(0, 500) }));
  }
}

/**
 * Ask a device for versions over `stream` (opened for VERSIONS_SERVICE). Its answer for each, in the order asked; for
 * `get`, the bytes of each it has (not checked here: they are written as objects, whose ids their bytes make).
 */
export async function askVersions(
  stream: Duplex,
  kind: VersionsKind,
  items: (VersionAsked | BlocksAsked)[],
  o: { maxBytes: number; timeoutMs?: number },
): Promise<{ answers: VersionAnswer[]; bytes: Map<string, Buffer> }> {
  const timer = o.timeoutMs ? setTimeout(() => stream.destroy(new Error(`no answer within ${Math.round(o.timeoutMs! / 1000)} s`)), o.timeoutMs) : undefined;
  const reader = new Reader(stream);
  try {
    stream.write(frame({ kind, items: items.slice(0, MAX_ASKED) }));
    const said = (await reader.frame()) as { versions?: unknown; error?: unknown };
    if (typeof said.error === 'string') throw new Error(`the other device said: ${saidByPeer(said.error)}`);
    if (!Array.isArray(said.versions)) throw new Error('the other device answered with no versions');
    const answers: VersionAnswer[] = said.versions.slice(0, items.length).map((v, i) => {
      const { has, size, proof } = (v ?? {}) as Record<string, unknown>;
      const oid = items[i]!.oid;
      return {
        oid,
        has: has === true,
        ...(typeof size === 'number' && Number.isSafeInteger(size) && size >= 0 ? { size } : {}),
        ...(typeof proof === 'string' && WORD.test(proof) ? { proof } : {}),
      };
    });
    const bytes = new Map<string, Buffer>();
    const sized = kind === 'get' ? answers.filter((a) => a.has && a.size !== undefined) : [];
    const total = sized.reduce((n, a) => n + a.size!, 0);
    if (total > o.maxBytes) throw new Error(`the versions come to ${total} bytes, more than the ${o.maxBytes} there is room for`);
    // Read to the stream's end, none expected for `have` and `prove`, as packs are: the serving end closes it.
    const all: Buffer[] = [];
    for await (const piece of reader.bytes(total)) all.push(piece);
    const whole = Buffer.concat(all);
    let at = 0;
    for (const a of sized) {
      bytes.set(a.oid, whole.subarray(at, at + a.size!));
      at += a.size!;
    }
    return { answers, bytes };
  } finally {
    clearTimeout(timer);
    if (!stream.destroyed) stream.destroy();
  }
}
