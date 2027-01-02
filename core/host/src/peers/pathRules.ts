// Who may change and read what, by path (0066, 0069, 0072, 0110), and a file's pages published (0268): a file's access
// for the editor, the file list's marks, a file's or folder's permissions and who reads it (its space), the groups and
// rules as the policy says them, and publishing. Peers' (peers.ts), which answers for it; an admin's operations made
// as Peers makes them (PathRulesPort).
import { join } from 'node:path';
import { randomBytes } from '../base/crypto.js';
import type { SyncHost } from './sync-host.js';
import { besideOne, mayChangeHere } from './gate.js';
import { ownerOf } from '@kuraa-writer/kernel/references';
import { isThereAsync } from '../base/files.js';
import { clashWords, type ClashInfo } from './clashes.js';
import { changersOf } from './changers.js';
import type { PeerNode } from './node.js';
import { WORKSPACE, documentsBeside, hashedPath, pathsAbove, type Perm, type Policy, type Role } from './policy.js';
import { isRulePath, isWriter, type PolicyOp } from './policyOps.js';
import { HttpError, NotAllowed } from '../base/errors.js';
import { interchangeOf, runsCode } from '@kuraa-writer/kernel/semantics';
import type { Publications } from '@kuraa-writer/page-kit';

/** A file with changes of this person's that were not kept lately (1084). */
export interface NotKeptFile {
  path: string;
  /** Those changes' commits, the latest first; and the file they changed, where it is their own beside `path`. */
  commits: string[];
  file: string;
  /** When the latest was made. */
  date: string;
  /** Whether the file is here, to be opened. */
  here: boolean;
}

/** Why someone may not change who reads a space (0110). */
const SPACE_CHANGERS = 'Only whoever chose its readers, or the owner, can change that';

/** Who may change a file (0066). */
export interface FileAccess {
  canWrite: boolean;
  /** The rule that counts for it: its path, who it names in words, and as the policy says it; null if none (anyone may). */
  rule: { path: string; by: string[]; who: string[] } | null;
  /** Whether this person may make rules (an admin of the workspace). */
  admin: boolean;
  /** This person (identity ID). */
  you: string | null;
  /** Who reads it: null for everyone in the workspace; else its space's audience, and that in words (0066). */
  /** Sealed (0073, step 2b): `proposed`, whom it names that no reader agreed to yet; `asked`, yours to say yes or no to, as you read it. */
  readers: { audience: string[]; words: string; proposed?: string[]; asked?: true } | null;
  /** This person's changes to it that were not kept (0072: they could not change it), newest first: to tell them, once. */
  notKept: { commit: string; date: string }[];
  /**
   * Not this person's to read (0960): a file of a space whose audience leaves them out, held here (the owner's, 0687)
   * or not, under a folder fewer read; absent where it is theirs, or nothing says it is not (a private file of
   * someone else's leaves nothing of it here, not even its name).
   */
  notYours?: true;
  /**
   * Where this person only reads the workspace (0508: not among those chosen to change it): the admins' names, to
   * ask, the owner first; absent otherwise.
   */
  onlyReading?: string[];
}

/** An audience in words: "Only you", "Ada and Bo", "editors", "admins", "the owner". */
export function audienceWords(audience: string[], me: string | null, names: Map<string, string>, owner: string | null = null): string {
  const words = audienceList(audience, me, names, owner);
  return words.length === 1 && words[0] === 'You' ? 'Only you' : listWords(words);
}

/**
 * Who reads a space in words (0110): its audience, and the owner, who reads
 * every space: "You, Bo and the owner". The workspace's servers read every
 * space too, but work for the owner: not named. Sealed (0073, step 5: readers
 * only), the audience its readers agreed to alone (readAudience), the owner
 * among it only where it names them, by name or as the owner.
 */
export function readersWords(audience: string[], me: string | null, names: Map<string, string>, policy: Policy): string {
  const owner = policy.owner;
  const words = audienceList(audience, me, names, owner);
  if (!policy.sealed && owner && !policy.audienceHolds(audience, owner)) words.push(owner === me ? (words.length ? 'you' : 'You') : 'the owner');
  return words.length === 1 && words[0] === 'You' ? 'Only you' : listWords(words);
}

/** The audience of a space that its readers read by (0073, step 2b): sealed, the one they agreed to; whom it proposes not yet. */
export function readAudience(policy: Policy, space: string): string[] {
  const s = policy.spaces.get(space);
  return !s ? [] : policy.sealed ? s.agreed ?? s.audience : s.audience;
}

/** An audience's entries in words, you first: "You", "Bo", "editors", "admins", "the owner" (`owner`, 0073 step 5). */
function audienceList(audience: string[], me: string | null, names: Map<string, string>, owner: string | null = null): string[] {
  // The owner as the owner, said once: where they are named too, by their name.
  const entries = audience.flatMap((w) => (w !== 'owner' ? [w] : owner && audience.includes(owner) ? [] : [owner === me && me ? me : w]));
  const ordered = [...entries].sort((x, y) => Number(y === me) - Number(x === me));
  return ordered.map((w, i) => (w === me ? (i === 0 ? 'You' : 'you') : w === 'admins' ? 'admins' : w === 'owner' ? 'the owner' : w.startsWith('group:') ? names.get(w) ?? w.slice(6) : names.get(w) ?? `${w.slice(0, 8)}…`));
}

/** What the people chosen to change the workspace are called, wherever their group is named in words (0508), rather than its name. */
export const CHANGERS_WORDS = 'whoever can change the workspace';

/** People's names, with the group of those chosen to change the workspace (0508) in words, where there is one. */
function namesWithChangers(names: Map<string, string>, policy: Policy): Map<string, string> {
  const c = policy.founded ? changersOf(policy) : null;
  return c?.state === 'chosen' ? new Map([...names, [`group:${c.group}`, CHANGERS_WORDS]]) : names;
}

const listWords = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** The workspace's groups and write rules (0066). */
export interface RulesInfo {
  /** Whether this person may change them. */
  admin: boolean;
  rules: { path: string; by: string[] }[];
  /**
   * The owner's alone (0687): the files they hold but their file list leaves out, as their audience does not hold
   * them, each with who reads it in words.
   */
  notListed?: { path: string; readers: string }[];
  groups: { name: string; entries: { who: string; role: Role; name: string | null }[] }[];
  /** Every file's and folder's permission (0069): its path (null: private, not one this device knows), who may change it, who reads what is made there. */
  permissions: { path: string | null; private: boolean; write: string[] | null; read: string[] | null }[];
  /**
   * Clashes (0078), the latest first: changes that did not count where they
   * fell in the order (0504); each in words, and whether this person may make
   * the one that lost again (an admin, as the change needs).
   */
  clashes: ClashInfo[];
  /**
   * Sealed (0073, step 5): the spaces this person reads whose audience proposes someone they have not agreed to (the owner,
   * by the rule; someone added by one who does not read it), each by one of its files: how many it holds, who reads it
   * now and who is proposed, in words. Theirs to say yes or no to.
   */
  asked?: { path: string; files: number; readers: string; proposed: string }[];
}

/** A file's pages published (0268), for its Publish dialog: the feature contract's (0328). */
export type PublicationsInfo = Publications;

/** A file's or folder's permissions (0069), for its Permissions… dialog. */
export interface PermissionsInfo {
  path: string;
  folder: boolean;
  /** Its own: who may change it, and (a folder's) who reads what is made in it; null for none. */
  own: { write: string[] | null; read: string[] | null } | null;
  /** What it has from the folders above it, or the workspace: who may change it, who reads it. */
  fromAbove: { write: { path: string; by: string[] } | null; read: { path: string; audience: string[] } | null };
  /** A file's readers now: its space's audience; null for everyone. */
  readers: string[] | null;
  /** Whether this person is an admin (says who changes what, and who reads a folder). */
  admin: boolean;
  /** Whether this person may change it (a file: says who reads it). */
  canWrite: boolean;
  /** Its readers are a space's that someone else chose, which only they or the owner change (0110). */
  readersLocked?: boolean;
  /** In a space sealed for its readers (0938, 0073): kept from the workspace's servers. A folder's: what is made in it. */
  sealed?: true;
}

/** What the path rules are given of Peers' own: an admin's operation, as this person, told to the others. */
export interface PathRulesPort {
  adminOp(op: Extract<PolicyOp, { t: 'grant' | 'revoke' | 'perm' }>): Promise<void>;
}

/**
 * Whom a space proposes to its readers: those its audience names and they have not agreed to (Policy.proposed), and
 * those a beginning of the log named there that this device did not know to read it (1039: Identity.withheldReaders),
 * agreed to in the state it carried, which this device has only its writer's word for.
 */
function proposedIn(policy: Policy, withheld: Map<string, Set<string>>, space: string): string[] {
  return [...new Set([...policy.proposed(space), ...(withheld.get(space) ?? [])])].sort();
}

/** Who may change and read each path, and its pages published (0066, 0069, 0268). */
export class PathRules {
  constructor(
    private readonly host: SyncHost,
    private readonly node: PeerNode,
    private readonly port: PathRulesPort,
  ) {}

  /**
   * Who may change a file (0066), for the editor: whether this person may, the
   * rule that says so (its path, and who it names, in words). A file this
   * person may not change opens read only.
   */
  async access(path: string): Promise<FileAccess> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const rule = policy.founded ? policy.ruleFor(path) : null;
    const names = namesWithChangers(new Map((await this.node.identity.people()).map((p) => [p.key, p.name])), policy);
    const words = (w: string) => (w === 'admins' ? 'admins' : w === 'owner' ? 'the owner' : w.startsWith('group:') ? names.get(w) ?? w.slice(6) : names.get(w) ?? `${w.slice(0, 8)}…`);
    // As other devices judge it (the gate's mayChange, 1000 R1): `.kuraa/format.json` its admins' alone (0975).
    const canWrite = await this.mayChangeHere(path, { space });
    const withheld = await this.node.identity.withheldReaders();
    // Read only by the whole workspace's permission, where it names the people chosen (0508): whom to ask.
    const onlyReading = !canWrite && rule?.path === '' && changersOf(policy).state === 'chosen'
      ? policy.people().filter((p) => policy.isAdmin(p.id) && p.id !== me).sort((a, b) => Number(policy.isOwner(b.id)) - Number(policy.isOwner(a.id))).map((p) => names.get(p.id) || `${p.id.slice(0, 8)}…`)
      : null;
    return {
      canWrite,
      ...(onlyReading ? { onlyReading } : {}),
      // In words, and as the policy says it (for the document's Permissions… to show and change: 0067).
      rule: rule && { path: rule.path, by: rule.by.map(words), who: rule.by },
      // Whether this person may say who changes it (make a rule): the workspace's admins (0066).
      admin: policy.founded && policy.isAdmin(me),
      you: me,
      // Who reads it: everyone in the workspace (null), or a space's audience (0066).
      // Of them, in a sealed workspace, whom someone who did not read it added, not agreed to by a reader yet (0073, 2b).
      // And whom a beginning of the log named there that this device did not know to read it (1039), asked of its person as those are.
      readers: space ? { audience: policy.spaces.get(space)?.audience ?? [], words: readersWords(readAudience(policy, space), me, names, policy), ...(proposedIn(policy, withheld, space).length ? { proposed: proposedIn(policy, withheld, space), ...(me && policy.spaceHolds(space, me) ? { asked: true as const } : {}) } : {}) } : null,
      notKept: (await this.yoursNotKept(me)).filter((c) => c.path === path).slice(0, 5).map((c) => ({ commit: c.commit, date: new Date(c.at).toISOString() })),
      ...((await this.notYours(policy, me, path, space)) ? { notYours: true as const } : {}),
    };
  }

  /** Whether a path is not this person's to read (FileAccess.notYours, 0960). */
  private async notYours(policy: Policy, me: string | null, path: string, space: string | null): Promise<boolean> {
    if (!policy.founded || !me) return false;
    // Held here, as the owner holds every space (0110), but not theirs by its audience: kept from their list (notListed).
    if (space) return policy.spaces.has(space) && !policy.spaceHolds(space, me);
    // Not here: under a folder whose readers leave them out, its name matched by its hash, and not the workspace's own.
    const folder = policy.readFor(path);
    return !!folder?.space && !policy.spaceHolds(folder.space, me) && !(await this.host.git.has(`HEAD:${path}`));
  }

  /**
   * Whether this person may make a file in a folder ('' the top, else without its `/`): by the permission nearest it,
   * which a file made there would have (0508: ＋, dropping and adding files offered only where they would be kept).
   */
  async mayMake(folder: string): Promise<boolean> {
    return this.mayChangeHere(folder ? `${folder}/` : '');
  }

  /**
   * Whether this person (or another, `person`) may change a path here, as the gate will judge the commit (1000 R1:
   * gate.ts, mayChangeHere): the space it is in (`space`, else the one it is in now), and, for a person's own file,
   * whether a document is beside it, at the branch's tip or on the disk (but one `going`: as it will be judged once
   * that is deleted, 1120). Every way of the host's own to a commit asks it
   * (the file routes, a room's edits, FileAccess.canWrite, mayMake), and refuses what it says no to.
   */
  async mayChangeHere(path: string, o: { person?: string | null; space?: string | null; going?: (doc: string) => boolean } = {}): Promise<boolean> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded) return true;
    const space = o.space !== undefined ? o.space : this.host.spaceOf(path);
    const beside = ownerOf(path) ? await besideOne(path, async (doc) => !o.going?.(doc) && ((await this.host.git.has(`HEAD:${doc}`)) || (await isThereAsync(join(this.host.dir, doc))))) : undefined;
    return mayChangeHere(policy, o.person !== undefined ? o.person : me, path, space, beside);
  }

  /** This person's changes not kept lately, of every file (1084), the latest first: whose each is, by its signature. */
  private async yoursNotKept(me: string | null): Promise<{ path: string; commit: string; at: number }[]> {
    if (!me) return [];
    const out: { path: string; commit: string; at: number }[] = [];
    for (const c of await this.host.notKeptLately()) if (c.signer && (await this.node.identity.personOfKey(c.signer)) === me) out.push(c);
    return out;
  }

  /**
   * The files with changes of this person's that were not kept lately (1084), the latest first, to tell them wherever
   * they are: each with those changes, and whether it is here to be opened. Their own file beside a document (0082) is
   * said as the document.
   */
  async notKept(): Promise<NotKeptFile[]> {
    const { me } = await this.node.policy();
    const files = new Map<string, NotKeptFile>();
    for (const c of await this.yoursNotKept(me)) {
      const path = (ownerOf(c.path) && documentsBeside(c.path).at(-1)) || c.path;
      const had = files.get(path);
      if (had) had.commits.push(c.commit);
      else files.set(path, { path, commits: [c.commit], file: c.path, date: new Date(c.at).toISOString(), here: await isThereAsync(join(this.host.dir, path)) });
    }
    return [...files.values()];
  }

  /**
   * What the file list marks (0069): for each file, who reads it (if not
   * everyone) and who may change it (if not anyone), in words; and each folder
   * with permissions of its own.
   */
  async marks(paths: string[]): Promise<{ files: Map<string, { readers?: string; writers?: string }>; folders: { path: string; readers?: string; writers?: string }[] }> {
    const { policy, me } = await this.node.policy();
    const names = namesWithChangers(new Map((await this.node.identity.people()).map((p) => [p.key, p.name])), policy);
    const words = (who: string[]) => audienceWords(who, me, names, policy.owner);
    const readers = await this.readersInWords();
    const files = new Map<string, { readers?: string; writers?: string }>();
    const folders = new Set<string>();
    // The whole workspace's permission naming the people chosen (0508) marks no file: it is the workspace's, said in
    // its settings, and whoever only reads is told above each document.
    const chosen = policy.founded && changersOf(policy).state === 'chosen';
    for (const path of paths) {
      const space = this.host.spaceOf(path);
      const found = policy.founded ? policy.ruleFor(path) : null;
      const rule = found && !(chosen && found.path === '') ? found : null;
      const m = { ...(space ? { readers: readers.get(space) ?? '' } : {}), ...(rule ? { writers: words(rule.by) } : {}) };
      if (m.readers !== undefined || m.writers !== undefined) files.set(path, m);
      for (const f of pathsAbove(path).slice(1)) if (f) folders.add(f);
    }
    const marked: { path: string; readers?: string; writers?: string }[] = [];
    for (const f of [...folders].sort()) {
      const own = policy.permAt(f)?.perm;
      if (own) marked.push({ path: f, ...(own.read ? { readers: readersWords(own.read, me, names, policy) } : {}), ...(own.write ? { writers: words(own.write) } : {}) });
    }
    return { files, folders: marked };
  }

  /** Who reads each space, in words ("You, Bo and the owner", "editors and the owner"), for the file list (0066, 0110). */
  async readersInWords(): Promise<Map<string, string>> {
    const { policy, me } = await this.node.policy();
    const names = new Map((await this.node.identity.people()).map((p) => [p.key, p.name]));
    const out = new Map<string, string>();
    for (const id of policy.spaces.keys()) out.set(id, readersWords(readAudience(policy, id), me, names, policy));
    return out;
  }

  /**
   * Who may read a file (0066, 0072): everyone in the workspace (`null`), or
   * an audience (people's IDs, `group:<name>`, `admins`), which must include
   * this person. The audience its folder has puts it in the folder's space.
   * Any other is a space of the file's own: where it has one already (it alone
   * is in it, and it is no folder's), that space's readers change, its history
   * going to whoever is added; else one is made, and the file moves there as
   * it is now, its history staying with those who read it then.
   */
  async setAudience(path: string, audience: string[] | null): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('Who reads what is for a workspace shared with other people, once it has a policy');
    if (!(await this.access(path)).canWrite) throw new NotAllowed('Only someone who may change this file says who reads it');
    const wanted = audience && this.cleanAudience(audience);
    const current = this.host.spaceOf(path);
    const folder = policy.readFor(path);
    let target: string | null;
    if (!wanted) target = null;
    else if (folder && folder.audience.join() === wanted.join()) target = folder.space ?? (await this.spaceFor(wanted));
    else if (current && this.ownSpace(policy, current, path)) {
      if (!policy.mayChangeSpace(me, current)) throw new NotAllowed(SPACE_CHANGERS);
      await this.changeSpace(current, wanted);
      if (!(await this.node.policy()).policy.mayRead(me, current)) throw new NotAllowed('You would not be able to read it yourself: include yourself');
      return;
    } else target = await this.newSpace(wanted);
    if (target && !(await this.node.policy()).policy.mayRead(me, target)) throw new NotAllowed('You would not be able to read it yourself: include yourself');
    await this.host.moveToSpace(path, target);
  }

  /**
   * A space for a new file read by its maker alone (0687: New private file): a space of its own, as a file's own
   * audience makes one (0072), so people added to it later are added to it alone. The owner and the workspace's
   * servers read it, as they read every space (0110); it is only kept out of the owner's file list. Sealed (0073, step
   * 5), only you, and the owner only where they read everything by the workspace's rule.
   */
  async privateSpace(): Promise<string> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('A private file is for a workspace shared with other people, once it has a policy');
    return this.newSpace([me]);
  }

  /**
   * A folder about to be made, read by its maker alone (1111: New private folder): its permission, as Permissions… says
   * one, so an admin's to say. Not where the name has a reading permission already, of a folder that was there: its
   * space, and the files in it, are of whoever read that.
   */
  async permitPrivateFolder(folder: string): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('A private folder is for a workspace shared with other people, once it has a policy');
    if (policy.permAt(`${folder}/`)?.perm.read) throw new HttpError(409, `Who reads ${folder} is already set, from a folder of that name before: choose another name`);
    await this.setPermissions(`${folder}/`, { read: [me] });
  }

  /**
   * The files of spaces whose audience does not hold this person (0687): the owner's (and a server's), who hold every
   * space (0110) but see in their file list only what is theirs to read by its audience. Anyone else holds none.
   */
  async notListed(paths: readonly string[]): Promise<Set<string>> {
    const { policy, me } = await this.node.policy();
    const out = new Set<string>();
    if (!policy.founded || !me) return out;
    for (const path of paths) {
      const space = this.host.spaceOf(path);
      // Read by its audience, as its readers agreed to it (0073, step 2b: Policy.spaceHolds).
      if (space && policy.spaces.has(space) && !policy.spaceHolds(space, me)) out.add(path);
    }
    return out;
  }

  /** An audience as the policy names one: sorted, each entry someone it can name. */
  private cleanAudience(audience: string[]): string[] {
    const wanted = [...new Set(audience)].sort();
    if (!wanted.length || !wanted.every(isWriter)) throw new NotAllowed('An audience names people, groups, admins or the owner');
    return wanted;
  }

  /** Whether a space is a file's own (0072): it alone is in it, and it is no folder's. */
  private ownSpace(policy: Policy, space: string, path: string): boolean {
    return !policy.isFolderSpace(space) && this.host.spaces.entries().every(([p, s]) => s !== space || p === path);
  }

  /** A new space for an audience (0072: a folder's own, or a file's). */
  private async newSpace(audience: string[]): Promise<string> {
    // Its ID its maker's (0121): no one makes it again at the same time, naming others.
    const id = await this.node.identity.newSpace(this.cleanAudience(audience), await this.node.signingKeyNow());
    await this.node.membersChanged();
    return id;
  }

  /** Who reads a space, changed (0072): no file moves; whoever is added is sent its history. */
  /** Agree, as a reader of a file's space, to whom its audience now names (0073, step 2b). */
  async agree(path: string): Promise<void> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    if (!space || !me || !policy.spaceHolds(space, me)) throw new NotAllowed('Only someone who reads this file agrees to who else reads it');
    await this.node.identity.agree(space, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /** Say no, as a reader of a file's space, to whom its audience proposes (0073, step 5). */
  async decline(path: string): Promise<void> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    if (!space || !me || !policy.spaceHolds(space, me)) throw new NotAllowed('Only someone who reads this file says no to who else would read it');
    await this.node.identity.decline(space, await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  private async changeSpace(space: string, audience: string[]): Promise<void> {
    await this.node.identity.makeSpace(space, this.cleanAudience(audience), await this.node.signingKeyNow());
    await this.node.membersChanged();
  }

  /**
   * The space with an audience, for a folder's permission from before 0072,
   * which names none: one this person made that has it, or one made for it
   * now; null for everyone in the workspace. Never another's (0702, low): its
   * maker, not this folder's admin, would say who reads what is made in it.
   */
  private async spaceFor(audience: string[] | null): Promise<string | null> {
    if (!audience) return null;
    const wanted = this.cleanAudience(audience);
    const { policy, me } = await this.node.policy();
    const same = [...policy.spaces].find(([, s]) => s.by === me && s.audience.join() === wanted.join());
    return same ? same[0] : this.newSpace(wanted);
  }

  /** Who reads a file now: its space's audience; null for everyone in the workspace. */
  private audienceOf(policy: Policy, path: string): string[] | null {
    const space = this.host.spaceOf(path);
    return space ? policy.spaces.get(space)?.audience ?? [] : null;
  }

  /** Every file this device holds (the workspace's and its spaces'), and every folder they are in (`dir/`). */
  private async knownPaths(): Promise<{ files: string[]; folders: string[] }> {
    const listed = await this.host.git.files({ others: true });
    const files = [...new Set([...listed, ...this.host.spaces.entries().map(([p]) => p)])];
    const folders = new Set<string>();
    for (const f of files) for (const p of pathsAbove(f).slice(1)) if (p) folders.add(p);
    return { files, folders: [...folders] };
  }

  /**
   * A file's pages published (0268), for its Publish dialog: each with its links on the workspace's servers and how
   * far the file has moved on since; and whether this person may publish it, or why not.
   */
  async publications(path: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const key = space ? hashedPath(policy.origin, path) : path;
    const servers = (await this.node.serverWebOrigins()).map((s) => s.web);
    const names = new Map((await this.node.identity.people()).map((p) => [p.key, p.name]));
    const head = space ? this.host.spaces.refOf(space) : 'HEAD';
    const now = head ? await this.host.git.commitAt(head) : null;
    const log = now ? await this.host.git.fileLog(now, path, { max: 100 }).catch(() => []) : [];
    const text = now ? await this.host.git.objectAt(now, path) : null;
    const pages: PublicationsInfo['pages'] = [];
    for (const pub of policy.publications.values()) {
      if (pub.path !== key || pub.space !== space) continue;
      const shown = await this.host.git.commit(pub.version).catch(() => null);
      let changes = 0;
      for (const c of log) if (c.oid !== pub.version && !(await this.host.git.isAncestor(c.oid, pub.version).catch(() => false))) changes++;
      pages.push({
        id: pub.id,
        version: pub.version,
        at: shown ? shown.committer.time * 1000 : null,
        by: pub.by === me ? 'you' : names.get(pub.by) ?? 'someone no longer here',
        mine: pub.by === me,
        links: servers.map((s) => `${s}/p/${pub.id}`),
        changes,
        changed: text !== (await this.host.git.objectAt(pub.version, path).catch(() => null)),
      });
    }
    return { path, ...this.mayPublishHere(policy, me, path, space, servers, await this.isFolder(path)), inSpace: !!space, servers, pages };
  }

  /** Whether a path is a folder of the workspace's, published as a book (1159). */
  private async isFolder(path: string): Promise<boolean> {
    return (await this.host.git.list('HEAD', { paths: [path], mayFail: true }))[0]?.type === 'tree';
  }

  /** Whether this person may publish a file here, and why not (0268). */
  private mayPublishHere(policy: Policy, me: string | null, path: string, space: string | null, servers: string[], folder: boolean): { may: boolean; why: string | null } {
    const no = (why: string) => ({ may: false, why });
    if (!policy.founded || !me) return no('Pages are published from a workspace shared through a server.');
    if (!policy.mayPublish(me, space)) return no(space ? 'Only whoever chose who reads this file, or the workspace’s owner, publishes it.' : 'Only the workspace’s admins publish its files: they say who reads them.');
    // What the server renders with no environment (0107): as this host's renderers say, or, where it loads none
    // (running nothing), by its type, as a server's say for a document whose type gives a form
    // renderers read (0428 §4: its `interchange`) and runs no code.
    const type = this.host.typeFor(path);
    const renderer = this.host.runner?.standaloneFor(path, type);
    if (folder ? !this.host.noBookAt : !(renderer ? renderer.formats.includes('html') : !!type && Object.keys(interchangeOf(type)).length > 0 && !runsCode(type))) return no(type && runsCode(type) ? 'A document whose code runs cannot be published yet: a server runs no code.' : 'Only Markdown documents can be published.');
    if (!servers.length) return no('Pages are published by a server with a web address, and none of this workspace’s servers has one.');
    return { may: true, why: null };
  }

  /**
   * Publish a file (0268), or a folder as a book (1159), of what in it everyone in the workspace reads: its page made from the commit that holds it as it is now, what is being typed committed
   * first; `update`, a page of it already published, shown from now on as it is now instead, at the same link.
   */
  async publish(path: string, update?: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const space = this.host.spaceOf(path);
    const servers = (await this.node.serverWebOrigins()).map((s) => s.web);
    const folder = await this.isFolder(path);
    const may = this.mayPublishHere(policy, me, path, space, servers, folder);
    if (!may.may) throw new NotAllowed(may.why!);
    const key = space ? hashedPath(policy.origin, path) : path;
    if (update) {
      const had = policy.publications.get(update);
      if (!had || had.path !== key || had.space !== space) throw new HttpError(404, 'This page is not published');
    }
    const version = await this.host.committedAt(path);
    if (!version) throw new HttpError(409, 'This file is not saved in the workspace’s history yet: try again in a moment.');
    const no = folder ? await this.host.noBookAt!(version, path) : null;
    if (no) throw new HttpError(409, no);
    const id = update ?? randomBytes(16).toString('hex');
    await this.node.identity.makePolicy({ t: 'publish', id, path: key, ...(space ? { space } : {}), version, kind: 'document' }, await this.node.signingKeyNow());
    await this.node.membersChanged();
    return this.publications(path);
  }

  /** Take a file's page away (0268): its link shows nothing from now on, for good. */
  async unpublish(path: string, id: string): Promise<PublicationsInfo> {
    const { policy, me } = await this.node.policy();
    const pub = policy.publications.get(id);
    const space = this.host.spaceOf(path);
    if (!pub || pub.space !== space || pub.path !== (space ? hashedPath(policy.origin, path) : path)) throw new HttpError(404, 'This page is not published');
    if (!policy.mayPublish(me, pub.space)) throw new NotAllowed(pub.space ? 'Only whoever chose who reads this file, or the workspace’s owner, unpublishes it.' : 'Only the workspace’s admins unpublish its pages.');
    await this.node.identity.makePolicy({ t: 'unpublish', id }, await this.node.signingKeyNow());
    await this.node.membersChanged();
    return this.publications(path);
  }

  /**
   * A file's or folder's permissions (0069), for its Permissions… dialog: its
   * own (who may change it; a folder's, who reads what is made in it), what it
   * has from above (the nearest folder's, or the workspace's), who reads it (a
   * file: its space), and what this person may say.
   */
  async permissions(path: string): Promise<PermissionsInfo> {
    const { policy, me } = await this.node.policy();
    const folder = path === '' || path.endsWith('/');
    const parent = path === '' ? null : pathsAbove(path)[1] ?? null;
    const own = policy.permAt(path);
    const access = folder ? null : await this.access(path);
    const space = folder ? policy.readFor(path)?.space : this.host.spaceOf(path);
    return {
      path,
      folder,
      own: own ? { write: own.perm.write ?? null, read: own.perm.read ?? null } : null,
      fromAbove: {
        write: parent === null ? null : policy.ruleFor(parent),
        read: parent === null ? null : folder ? policy.readFor(parent) : policy.readFor(path),
      },
      readers: folder ? null : this.audienceOf(policy, path),
      admin: policy.founded && policy.isAdmin(me),
      canWrite: access ? access.canWrite : policy.founded && policy.isAdmin(me),
      readersLocked: this.readersLocked(policy, me, path, folder, own?.perm.space),
      ...(space && policy.spaceSealed(space) ? { sealed: true as const } : {}),
    };
  }

  /** Whether who reads a path is a space someone else chose, not this person's to change (0110): a file's own, or a folder's. */
  private readersLocked(policy: Policy, me: string | null, path: string, folder: boolean, folderSpace: string | undefined): boolean {
    if (!policy.founded) return false;
    const space = folder ? folderSpace : this.host.spaceOf(path);
    if (!space || !policy.spaces.has(space)) return false;
    if (!folder && !this.ownSpace(policy, space, path)) return false;
    return !policy.mayChangeSpace(me, space);
  }

  /**
   * Say a file's or folder's permissions (0069): who may change it (`write`:
   * people, groups, admins; null takes its own away, so it follows its folder's),
   * and who reads it (`read`: a file moves to that audience's space, whoever may
   * change it says; a folder's is who reads what is made in it, its files that
   * followed it moving with it). What it says of changing, and a folder's of
   * reading, is an admin's to say. A private path is named by its hash.
   */
  async setPermissions(path: string, change: { write?: string[] | null; read?: string[] | null }): Promise<void> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || !me) throw new NotAllowed('Permissions are for a workspace shared with other people, once it has a policy');
    if (path !== '' && !isRulePath(path)) throw new NotAllowed('Not a file or folder');
    const folder = path === '' || path.endsWith('/');
    const clean = (list: string[] | null | undefined) => (list === undefined ? undefined : list && list.length ? [...new Set(list)].sort() : null);
    const write = clean(change.write);
    const read = clean(change.read);
    for (const l of [write, read]) if (l && !l.every(isWriter)) throw new NotAllowed('Name people, groups or admins');
    if (write !== undefined || (folder && read !== undefined)) {
      if (!policy.isAdmin(me)) throw new NotAllowed('Only an admin of this workspace says who can change what, and who reads a folder');
      const own = policy.permAt(path);
      // A folder's readers changed where it has a space: that space's, whoever made it or the owner says (0110).
      const ownSpace = folder && own?.perm.space && policy.spaces.has(own.perm.space) ? own.perm.space : undefined;
      if (folder && read && ownSpace && read.join() !== (policy.spaces.get(ownSpace)?.audience ?? []).join() && !policy.mayChangeSpace(me, ownSpace)) throw new NotAllowed(SPACE_CHANGERS);
      const nextWrite = write === undefined ? own?.perm.write : write ?? undefined;
      const nextRead = folder ? (read === undefined ? own?.perm.read : read ?? undefined) : undefined;
      const parent = path === '' ? null : pathsAbove(path)[1] ?? null;
      // Named by its hash where it is private: in a space, under a folder fewer read, or a folder fewer read itself.
      const hidden = !!this.host.spaceOf(path) || !!nextRead || (parent !== null && !!policy.readFor(folder ? parent : path));
      const key = hidden && path !== '' ? hashedPath(policy.origin, path) : path;
      // A folder read by fewer has a space of its own (0072): who reads it is that space's audience.
      const hadSpace = folder && own?.perm.space && policy.spaces.has(own.perm.space) ? own.perm.space : undefined;
      const before = folder ? (own?.perm.read ? policy.readFor(path)?.audience ?? own.perm.read : (parent !== null ? policy.readFor(parent)?.audience : undefined) ?? null) : null;
      let space = folder && nextRead ? hadSpace : undefined;
      // Readers changed: the same space, its readers changed; no file moves, whoever is added is sent its history.
      if (folder && read && hadSpace) await this.changeSpace(hadSpace, read);
      // Read by fewer from now: a space of its own, which its files that read as it did move into.
      if (folder && read && !hadSpace) space = await this.newSpace(read);
      if (own && own.key !== key) await this.port.adminOp({ t: 'perm', path: own.key });
      await this.port.adminOp({ t: 'perm', path: key, ...(nextWrite ? { write: nextWrite } : {}), ...(nextRead ? { read: nextRead } : {}), ...(nextRead && space ? { space } : {}) });
      if (folder && read !== undefined && !(read && hadSpace)) {
        // Its files that followed it (who read them was who read the folder) follow it still.
        const now = (await this.node.policy()).policy;
        const above = parent !== null ? now.readFor(parent) : null;
        const target = read ? space! : above?.space ?? (await this.spaceFor(above?.audience ?? null));
        const after = read ?? above?.audience ?? null;
        if ((before ?? []).join() !== (after ?? []).join() || hadSpace) {
          for (const f of (await this.knownPaths()).files.filter((x) => x.startsWith(path))) {
            const followed = hadSpace ? this.host.spaceOf(f) === hadSpace : (this.audienceOf(now, f) ?? []).join() === (before ?? []).join();
            if (!followed || !now.mayWrite(me, f)) continue;
            await this.host.moveToSpace(f, target);
          }
        }
      }
    }
    if (!folder && read !== undefined) await this.setAudience(path, read);
  }

  /**
   * What a new file is made into (0069): the space of who reads what is made in
   * its folder (made for that audience if none has it), or null for everyone.
   * Not one this person could not read.
   */
  async spaceForNew(path: string): Promise<string | null> {
    const { policy, me } = await this.node.policy();
    const folder = policy.founded ? policy.readFor(path) : null;
    if (!folder) return null;
    const id = folder.space ?? (await this.spaceFor(folder.audience));
    return id && (await this.node.policy()).policy.mayRead(me, id) ? id : null;
  }

  /** The permissions of a path (a folder's, with those under it) that a move would take with it. */
  private async ownPermissions(from: string, isFolder: boolean): Promise<{ path: string; key: string; perm: Perm }[]> {
    const { policy } = await this.node.policy();
    const known = await this.knownPaths();
    const paths = isFolder ? [`${from}/`, ...known.files.filter((f) => f.startsWith(`${from}/`)), ...known.folders.filter((f) => f.startsWith(`${from}/`) && f !== `${from}/`)] : [from];
    const out: { path: string; key: string; perm: Perm }[] = [];
    for (const p of new Set(paths)) {
      const at = policy.permAt(p);
      if (at) out.push({ path: p, ...at });
    }
    return out;
  }

  /** Why a move may not be made (a path with permissions of its own, moved by someone who cannot carry them: 0069); null if it may. */
  async whyNotMove(from: string, isFolder: boolean): Promise<string | null> {
    const { policy, me } = await this.node.policy();
    if (!policy.founded || policy.isAdmin(me) || !(await this.ownPermissions(from, isFolder)).length) return null;
    return isFolder ? 'This folder, or something in it, has permissions of its own: only an admin can move it, so they go with it' : 'This file has permissions of its own: only an admin can move it, so they go with it';
  }

  /**
   * After a move (0069): its permissions go with it (an admin's: whyNotMove
   * refused anyone else's), and a file that read as its folder said reads as
   * its new folder says.
   */
  async moved(from: string, to: string, isFolder: boolean): Promise<void> {
    const before = (await this.node.policy()).policy;
    const carried = await this.ownPermissions(from, isFolder);
    for (const c of carried) {
      const path = isFolder ? `${to}/${c.path.slice(from.length + 1)}`.replace(/\/\/$/, '/') : to;
      const key = c.key.startsWith('h:') ? hashedPath(before.origin, path) : path;
      await this.port.adminOp({ t: 'perm', path: c.key });
      await this.port.adminOp({ t: 'perm', path: key, ...c.perm });
    }
    if (isFolder) return;
    const was = before.readFor(from)?.audience ?? null;
    const now = (await this.node.policy()).policy;
    const next = now.readFor(to)?.audience ?? null;
    const has = this.audienceOf(now, to);
    // It followed its old folder: it follows its new one.
    if ((has ?? []).join() === (was ?? []).join() && (next ?? []).join() !== (has ?? []).join() && now.mayWrite((await this.node.policy()).me, to)) {
      await this.host.moveToSpace(to, now.readFor(to)?.space ?? (await this.spaceFor(next)));
    }
  }

  /** Say who may change a path (an admin's to do): people's IDs, `group:<name>`, or `admins`; none takes the rule away (as setPermissions). */
  async setRule(path: string, by: string[]): Promise<void> {
    if (!isRulePath(path)) throw new NotAllowed('Not a path a rule can name: a file, a folder ending in /, or nothing for the whole workspace');
    await this.setPermissions(path, { write: by.length ? by : null });
  }

  /** The workspace's groups and rules, as its policy says, for those who manage them; with its clashes, and whether it is to be founded again. */
  async rules(): Promise<RulesInfo> {
    const { policy, me } = await this.node.policy();
    const id = this.node.identity;
    const names = new Map((await id.people()).map((p) => [p.key, p.name]));
    // Private paths by their hash: shown as the path where this device knows it, else as private.
    const known = await this.knownPaths();
    const byHash = new Map(['', ...known.files, ...known.folders].map((p) => [hashedPath(policy.origin, p), p]));
    const shown = (key: string) => (key.startsWith('h:') ? byHash.get(key) ?? null : key);
    return {
      admin: policy.founded ? policy.isAdmin(me) : false,
      rules: [...policy.rules].map(([key, by]) => ({ path: shown(key) ?? key, by })).filter((r) => !r.path.startsWith('h:')).sort((a, b) => (a.path < b.path ? -1 : 1)),
      permissions: [...policy.perms].map(([key, p]) => ({ path: shown(key), private: key.startsWith('h:'), write: p.write ?? null, read: p.read ?? null }))
        .sort((a, b) => ((a.path ?? '\uffff') < (b.path ?? '\uffff') ? -1 : 1)),
      groups: [...policy.groups].filter(([g]) => g !== WORKSPACE).map(([name, entries]) => ({
        name,
        entries: [...entries].map(([who, role]) => ({ who, role, name: who.startsWith('group:') ? who.slice(6) : names.get(who) ?? null })),
      })),
      // Everyone sees them (every device holds the operations anyway); admins may make the one that lost again (0078).
      // Each said with the day it was made (0937); none dismissed here.
      clashes: await this.clashes(policy, names, me, shown),
      // The owner's: what their file list leaves out (0687), to open from here.
      ...(policy.founded && me && policy.owner === me ? { notListed: await this.notListedInWords(known.files, names, policy, me) } : {}),
      ...(policy.founded && policy.sealed && me ? { asked: this.asked(known.files, names, policy, me, await this.node.identity.withheldReaders()) } : {}),
    };
  }

  /** Changes that had no effect, in words (clashes.ts), with the day each was made; those dismissed left out (0937). */
  private async clashes(policy: Policy, names: Map<string, string>, me: string | null, shown: (key: string) => string | null): Promise<ClashInfo[]> {
    const id = this.node.identity;
    const ws = await id.workspace();
    const made = new Map((await id.records()).filter((r) => r.kind === 'policy' && r.workspace === ws?.id).map((r) => [r.subject, r.at]));
    const yours = ws && this.host.options.yourDismissed?.();
    const dismissed = new Set([...(await id.dismissedClashes()), ...(yours ? await yours.dismissed(ws.id) : [])]);
    const all = await clashWords(policy, await id.policyEntries(), (key) => id.personOfKey(key), names, me, shown, (op) => made.get(op), await id.refusals());
    return all.filter((c) => !dismissed.has(c.lost));
  }

  /** The spaces this person reads that propose someone (RulesInfo.asked), sorted by the path they are named by. */
  private asked(files: string[], names: Map<string, string>, policy: Policy, me: string, withheld: Map<string, Set<string>>): NonNullable<RulesInfo['asked']> {
    const by = new Map<string, string[]>();
    for (const path of files) {
      const space = this.host.spaceOf(path);
      if (!space || path.endsWith('/.gitkeep') || !policy.spaceHolds(space, me) || !proposedIn(policy, withheld, space).length) continue;
      by.set(space, [...(by.get(space) ?? []), path]);
    }
    return [...by].map(([space, paths]) => {
      const proposed = proposedIn(policy, withheld, space);
      const s = policy.spaces.get(space)!;
      // The owner proposed by the rule, said as the owner; anyone else by name.
      const who = proposed.map((id) => (id === policy.owner && s.audience.includes('owner') && !s.audience.includes(id) ? 'owner' : id));
      return { path: [...paths].sort()[0]!, files: paths.length, readers: readersWords(readAudience(policy, space), me, names, policy), proposed: audienceWords(who, me, names, policy.owner) };
    }).sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  /** The files left out of this person's list (notListed), sorted, each with who reads it in words. */
  private async notListedInWords(files: string[], names: Map<string, string>, policy: Policy, me: string): Promise<{ path: string; readers: string }[]> {
    const left = [...(await this.notListed(files))].filter((p) => !p.endsWith('/.gitkeep')).sort();
    return left.map((path) => ({ path, readers: readersWords(readAudience(policy, this.host.spaceOf(path)!), me, names, policy) }));
  }
}
