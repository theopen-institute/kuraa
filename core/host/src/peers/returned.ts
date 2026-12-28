// What a device wrote before its person removed it and it was signed in again (0433), put back by it (1005).
//
// Its key revoked, what it signed and had not sent counts for nothing on any device: each merge leaves it out, keeping it
// on record (gate.ts, `Kuraa-Refused`). That is right of the key, which may be in someone else's hands, and wrong of the
// device, once its person signed in on it again: the work is theirs, and went from its folder with nothing said (the
// iPhone of 21 December: eight documents). So as a device starts signing with a new key, it notes where its branches
// and spaces were; and once a merge has left out work of its old key's, it makes those changes again as one commit, on
// what the merge's two sides shared, signed with its key now, and brings it in as any work is: merged with what the
// others changed meanwhile, judged by the rules as any change of its person's.
//
// Only what it held itself as it was signed in again: what else was signed by the old key, on whatever device, is left
// out as before. What the others ask of a commit does not change.
import { signCommitObject, commitSigner } from '../signing.js';
import { readIfThere } from '../base/files.js';
import { writePrivate, type KeyPair } from '../base/keys.js';
import { SPACES } from '../base/spaceRefs.js';
import { commitUnder, type Cut } from './cuts.js';
import { POLICY_TRAILER, REFUSED_TRAILER, WORKSPACE_TRAILER, trailers } from './gate.js';
import { isHexKey } from './shapes.js';
import type { FileChange, Repository } from '../repository.js';
import { inState } from '../base/stateFolder.js';

const HEADS = 'refs/heads/';

/** A signing key this device had, and where its branches and spaces were as it was given another: ref → commit. */
interface Left {
  key: string;
  refs: Record<string, string>;
}
interface Kept {
  /** The key it signs with, as last seen here. */
  key: string;
  left: Left[];
}

export interface ReturnedContext {
  git: Repository;
  stateDir: string;
  signingKeyNow(): Promise<KeyPair>;
  /** Who this device is for (their identity), or null. */
  me(): Promise<string | null>;
  cutKeys(): Promise<Map<string, Cut>>;
  /** The policy operations a commit made now is made under, and the workspace (gate.ts: POLICY_TRAILER, WORKSPACE_TRAILER). */
  made(): Promise<{ policy: string[]; workspace: string }>;
  /** Bring a commit into a branch, or into a space's (SyncHost.bringBranch, bringSpace), as work of this device's own. */
  bring(ref: { branch: string; space: string | null }, commit: string): Promise<unknown>;
  closed(): boolean;
  log(m: string): void;
}

export class ReturnedWork {
  constructor(private readonly ctx: ReturnedContext) {}

  private kept: Kept | null = null;
  private turn: Promise<void> = Promise.resolve();

  private get file(): string {
    return inState(this.ctx.stateDir, 'returned.json');
  }

  /** The key this device signs with noted, before it syncs: where it is another than last time, where its work was too. */
  async note(): Promise<void> {
    const key = (await this.ctx.signingKeyNow()).publicKey.toString('hex');
    const kept = await this.read();
    this.kept = kept ?? { key, left: [] };
    if (kept?.key === key) return;
    if (kept) {
      const refs = Object.fromEntries((await this.ctx.git.refs(HEADS, SPACES)).map((r) => [r.name, r.oid]));
      if (Object.keys(refs).length) kept.left.push({ key: kept.key, refs });
      kept.key = key;
    }
    await writePrivate(this.file, JSON.stringify(this.kept));
  }

  private async read(): Promise<Kept | null> {
    const text = await readIfThere(this.file);
    if (text === null) return null;
    try {
      const k = JSON.parse(text) as Partial<Kept>;
      if (typeof k.key === 'string' && isHexKey(k.key) && Array.isArray(k.left)) return k as Kept;
    } catch { /* said below */ }
    this.ctx.log(`peers: ${this.file} could not be read: the key this device signs with is noted anew`);
    return null;
  }

  /** What merges have left out since of its old keys' work, put back: as it starts, and each time a branch moves. */
  putBack(): Promise<void> {
    if (!this.kept?.left.length) return this.turn;
    this.turn = this.turn.then(() => this.round()).catch((e: Error) => {
      if (!this.ctx.closed()) this.ctx.log(`peers: what this device wrote before it was signed in again not put back yet: ${e.message}`);
    });
    return this.turn;
  }

  /** Done with what is under way (as it closes). */
  settled(): Promise<void> {
    return this.turn;
  }

  private async round(): Promise<void> {
    const kept = this.kept!;
    const cuts = await this.ctx.cutKeys();
    const me = await this.ctx.me();
    for (const left of [...kept.left]) {
      // Its person's own key, revoked: never what another person of this device signed.
      const cut = cuts.get(left.key);
      if (!cut || !me || cut.person !== me) continue;
      for (const [ref, had] of Object.entries(left.refs)) {
        if (this.ctx.closed()) return;
        const at = await this.ctx.git.commitAt(ref);
        if (!at) continue;
        const done = await this.putBackOn(ref, at, had, left.key, cut);
        if (!done) continue;
        delete left.refs[ref];
        if (!Object.keys(left.refs).length) kept.left = kept.left.filter((l) => l !== left);
        await writePrivate(this.file, JSON.stringify(kept));
      }
    }
  }

  /** One branch's, or one space's. Whether a merge had left any out (else it is asked again as the branch moves). */
  private async putBackOn(ref: string, at: string, had: string, key: string, cut: Cut): Promise<boolean> {
    const git = this.ctx.git;
    const inSpace = /^refs\/spaces\/([0-9a-f]{32})\/heads\/(.+)$/.exec(ref);
    const space = inSpace?.[1] ?? null;
    const branch = inSpace?.[2] ?? ref.slice(HEADS.length);
    /** Whether a commit is this device's own, held here as it was signed in again, and out for its key's cut. */
    const seen = new Map<string, boolean>();
    const own = async (c: string) => {
      if (!seen.has(c)) {
        seen.set(c, !!(await git.commitAt(c)) && (c === had || (await git.isAncestor(c, had))) && (await commitSigner(git, c)) === key
          && (await commitUnder(git, c, cut, space)) !== 'counts');
      }
      return seen.get(c)!;
    };
    let any = false;
    const merges = await git.log({ from: [at], merges: 'only', max: 500, grep: `^${REFUSED_TRAILER}: ` });
    for (const merge of merges.reverse()) {
      const paths = new Map<string, string>();
      for (const v of trailers(merge.message, REFUSED_TRAILER)) {
        const m = /^([0-9a-f]{40,64}) (.+)$/.exec(v);
        if (m && (await own(m[1]!))) paths.set(m[2]!, m[1]!);
      }
      const base = paths.size && merge.parents.length === 2 ? await git.mergeBase(merge.parents[0]!, merge.parents[1]!) : null;
      if (!base) continue;
      any = true;
      const changes: FileChange[] = [];
      for (const [path, c] of paths) changes.push({ path, entry: (await git.list(c, { paths: [path], mayFail: true })).find((e) => e.path === path) ?? null });
      const { policy, workspace } = await this.ctx.made();
      const signing = await this.ctx.signingKeyNow();
      const n = changes.length;
      const made = await git.commitFiles({
        base, parents: [base], changes,
        message: ['Put back what this device wrote before it was signed in again', '',
          ...(policy.length ? [`${POLICY_TRAILER}: ${policy.join(' ')}`] : []), `${WORKSPACE_TRAILER}: ${workspace}`, ''].join('\n'),
        sign: (raw) => signCommitObject(raw, signing),
      });
      if (!made) continue;
      await this.ctx.bring({ branch, space }, made.commit);
      this.ctx.log(`peers: put back ${n === 1 ? 'a file' : `${n} files`} this device changed before it was signed in again, left out by ${merge.oid.slice(0, 7)}`);
    }
    return any;
  }
}
