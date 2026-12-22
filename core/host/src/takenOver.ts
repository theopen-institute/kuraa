// What passes from an identity retired into this one (docs/decisions/1010-an-identity-retired-without-a-new-rule.md), as the
// successor's hub takes it: its settings, themes and credentials, filled in beside yours (succession.ts, 0752); its
// servers, kept among yours; and its workspaces. From someone signed in on this device, each workspace's folder is
// yours as it is, once their identity has left it (hub-retire.ts). From another device, each is copied here, as from a
// computer of yours: one where an admin is to give you their place first, once they have.
//
// Said in `taken-over.json` beside your identity's file, with the workspaces still to be copied, for a stop to go on from.
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { HttpError } from './base/errors.js';
import { absent, writeAtomic } from './base/files.js';
import { writePrivate } from './base/keys.js';
import { credentialsIn, forgetCredentials, PersonCredentials, type KeptCredential } from './credentials.js';
import type { Copied, CopiedHere, DeviceSource, Entry, HubWorkspace, JoinStatus } from './hub-types.js';
import type { PeerNode, ServerLine, ServerPeopleRole, Successor } from './peers/index.js';
import { carryOver, type Carried, type CarryInto } from './succession.js';
import { YOU_FILE } from './you.js';
import { THEMES_DIR } from './your-themes.js';

const FILE = 'taken-over.json';
/** How long before a workspace not reached, or not yours to have yet, is tried again; longer each time, to a while. */
const AGAIN_MS = 30_000;
const AGAIN_MOST_MS = 5 * 60_000;
/** How long one is asked for at all: no admin answered by then, or the other identity went on as itself. */
const ASKED_MS = 90 * 24 * 60 * 60_000;
/** The most the settings, themes and credentials sent with an answer may be: the workspaces go first, and all in one message. */
const MOST_CARRIED = 6 * 1024 * 1024;
/** The most an answer may be, opened again. */
const MOST_OPENED = 256 * 1024 * 1024;

/** A server passed on: how it is reached, and your role there. */
export interface TakenServer { line: ServerLine; role: ServerPeopleRole }

/** What someone signed in on this device passes on of their own, their folder on this device it is read from. */
export interface TakenHere {
  from: { id: string; name: string };
  folder: string;
}

/** What another device passes on, in its answer to the words shown here. */
export interface TakenAway {
  from: { id: string; name: string };
  workspaces: DeviceSource[];
  servers: TakenServer[];
  /** Their settings, themes and credentials, by path from their folder (base64), as carryOver reads them. */
  carried: Record<string, string>;
}

/** One identity retired into this one, as kept until all of it is here. */
interface Taken {
  person: string;
  name: string;
  at: number;
  carried?: Carried;
  copies?: DeviceSource[];
}

/** The successor of someone signed in on this device (PeopleOnHub.successorHere): their hub, as the retiring one's asks it. */
export interface SuccessorHere {
  said(): Promise<Successor>;
  /** Those of these workspaces (their own ids) it has open already, in a folder of its own. */
  held(ids: string[]): Promise<Set<string>>;
  keepServers(servers: TakenServer[], name: string): Promise<void>;
  /** Whether a folder is on its list; and one passed on, listed and opened there, once their hub has let go of it. */
  lists(dir: string): Promise<boolean>;
  takeFolder(w: { name: string; dir: string }): Promise<void>;
  takeOver(t: TakenHere): Promise<void>;
}

export interface TakenOverPort {
  readonly personFile: string;
  said(): Promise<Successor>;
  /** Where what is carried goes; null while your settings are not open here. */
  into(): Pick<CarryInto, 'fill' | 'host'> | null;
  keepServer(s: TakenServer): Promise<void>;
  entries(): Entry[];
  heldWorkspaceIds(): Promise<Set<string>>;
  repositoryBeside(dir: string): Promise<void>;
  addFolder(dir: string, name: string): Promise<HubWorkspace>;
  copyHere(workspace: DeviceSource['workspace'], name: string, copy: (dir: string, id: string, tell: (p: JoinStatus) => void) => Promise<Copied>): Promise<CopiedHere>;
  copyFromDevices(dir: string, id: string, src: DeviceSource, also: { key: string; name: string }[], reachMs?: number, tell?: (p: JoinStatus) => void): Promise<{ node: PeerNode | undefined; sealedWait: boolean }>;
  closing(): boolean;
  log(m: string): void;
}

export class TakenOver implements SuccessorHere {
  constructor(private readonly p: TakenOverPort) {}

  private running: Promise<void> = Promise.resolve();
  private again: ReturnType<typeof setTimeout> | undefined;

  private get file(): string {
    return join(dirname(this.p.personFile), FILE);
  }

  private async read(): Promise<Taken[]> {
    const text = await readFile(this.file, 'utf8').catch((e) => absent(e, null));
    return text === null ? [] : (JSON.parse(text) as Taken[]);
  }

  private async write(list: Taken[]): Promise<void> {
    await writePrivate(this.file, JSON.stringify(list));
  }

  /** One change at a time, each reading what is kept as it is then. */
  private inTurn<T>(act: () => Promise<T>): Promise<T> {
    const run = this.running.then(act);
    this.running = run.then(() => undefined, () => undefined);
    return run;
  }

  /** What is kept of one retired identity changed. */
  private async change(person: string, f: (t: Taken) => Taken): Promise<void> {
    await this.write((await this.read()).map((t) => (t.person === person ? f(t) : t)));
  }

  /** Who takes over: said only where what passes on could be taken, as nothing is asked again once it is signed. */
  async said(): Promise<Successor> {
    this.carryInto();
    return this.p.said();
  }

  async held(ids: string[]): Promise<Set<string>> {
    const here = await this.p.heldWorkspaceIds();
    return new Set(ids.filter((id) => here.has(id)));
  }

  /** The identities retired into this one, and how many of their workspaces are still to come: Settings › You says. */
  async shown(): Promise<{ name: string; at: number; carried: Carried | null; waiting: string[] }[]> {
    return (await this.read()).map((t) => ({ name: t.name, at: t.at, carried: t.carried ?? null, waiting: (t.copies ?? []).map((w) => w.name) }));
  }

  /** Thrown where your settings are not open here: nothing could be carried, so nothing may be let go of there. */
  private carryInto(): CarryInto {
    const into = this.p.into();
    if (!into?.host) throw new HttpError(409, 'The settings of the identity that stays are not open on its device yet. Try again in a moment.');
    return { ...into, dir: dirname(this.p.personFile), log: (m) => this.p.log(m) };
  }

  async keepServers(servers: TakenServer[], name: string): Promise<void> {
    for (const s of servers) await this.p.keepServer(s).catch((e: Error) => this.p.log(`${s.line.name}, from ${name}, not kept among your servers: ${e.message}`));
  }

  takeOver(t: TakenHere): Promise<void> {
    return this.inTurn(async () => {
      const personDir = dirname(this.p.personFile);
      const carried = await carryOver(join(dirname(personDir), t.folder), t.folder, this.carryInto(), t.from.name);
      await this.write([...(await this.read()).filter((x) => x.person !== t.from.id), { person: t.from.id, name: t.from.name, at: Date.now(), carried }]);
      this.p.log(`${t.from.name} retired into this identity: ${carried.settings} settings, ${carried.themes} themes, ${carried.credentials} credentials carried over (1010)`);
    });
  }

  lists(dir: string): Promise<boolean> {
    return Promise.resolve(this.p.entries().some((e) => e.dir === dir));
  }

  async takeFolder(w: { name: string; dir: string }): Promise<void> {
    if (this.p.closing()) throw new HttpError(409, 'Kuraa is closing');
    await this.p.repositoryBeside(w.dir);
    await this.p.addFolder(w.dir, w.name);
    this.p.log(`${w.name} is yours here now, from an identity of yours retired into this one (1010)`);
  }

  /** The answer to the words shown here (takenLine): all of it kept, then its workspaces copied, in the background. */
  async answered(line: string): Promise<{ name: string }> {
    const t = readTaken(line);
    await this.inTurn(async () => {
      const into = this.carryInto();
      await this.write([...(await this.read()).filter((x) => x.person !== t.from.id), { person: t.from.id, name: t.from.name, at: Date.now(), copies: t.workspaces }]);
      // As their folder was, for the time it is read (credentials in it: this person's alone to read, and gone after).
      // Named in the key store by that folder, so none of theirs takes the place of a credential here, and forgotten there.
      const folder = `taken-${t.from.id.slice(0, 16)}`;
      const as = join(into.dir, folder);
      try {
        await rm(as, { recursive: true, force: true });
        for (const [path, bytes] of Object.entries(t.carried)) {
          await mkdir(dirname(join(as, path)), { recursive: true, mode: 0o700 });
          await writeAtomic(join(as, path), Buffer.from(bytes, 'base64'), { mode: 0o600 });
        }
        const carried = await carryOver(as, folder, into, t.from.name);
        await this.change(t.from.id, (x) => ({ ...x, carried }));
      } finally {
        await forgetCredentials(await credentialsIn(as));
        await rm(as, { recursive: true, force: true });
      }
      await this.keepServers(t.servers, t.from.name);
    });
    this.p.log(`${t.from.name} retired into this identity: ${t.workspaces.length} workspaces to copy here (1010)`);
    this.wait = AGAIN_MS;
    void this.copyAll();
    return { name: t.from.name };
  }

  /** What was left to do when the hub last closed, gone on with. */
  start(): void {
    void this.copyAll();
  }

  close(): void {
    clearTimeout(this.again);
  }

  private copying = false;
  private wait = AGAIN_MS;
  /** Each workspace still to come copied from the device it was on, one after another; those not reached tried again later. */
  private async copyAll(): Promise<void> {
    if (this.copying) return;
    this.copying = true;
    clearTimeout(this.again);
    let left = 0;
    try {
      for (const t of await this.read()) {
        for (const src of t.copies ?? []) {
          if (this.p.closing()) return;
          if (Date.now() - t.at > ASKED_MS) continue;
          try {
            await this.p.copyHere(src.workspace, src.name, async (dir, id, tell) => ({ node: (await this.p.copyFromDevices(dir, id, src, [], undefined, tell)).node }));
            await this.inTurn(() => this.change(t.person, (x) => ({ ...x, copies: (x.copies ?? []).filter((y) => y.workspace.id !== src.workspace.id) })));
          } catch (e) {
            left++;
            this.p.log(`${src.name}, from ${t.name}, not copied yet: ${(e as Error).message}`);
          }
        }
      }
    } catch (e) {
      this.p.log(`what an identity retired into this one passed on could not be read: ${(e as Error).message}`);
    } finally {
      this.copying = false;
    }
    if (!left || this.p.closing()) return;
    this.again = setTimeout(() => void this.copyAll(), this.wait);
    this.wait = Math.min(this.wait * 2, AGAIN_MOST_MS);
    this.again.unref?.();
  }
}

/** What is passed on to another device, as one line. */
export const takenLine = (t: TakenAway): string => deflateSync(JSON.stringify(t)).toString('base64');

/** The same, read as it came: refused where it is not one. */
export function readTaken(line: string): TakenAway {
  const t = JSON.parse(inflateSync(Buffer.from(line, 'base64'), { maxOutputLength: MOST_OPENED }).toString('utf8')) as Partial<TakenAway> | null;
  const text = (v: unknown): v is string => typeof v === 'string';
  if (!t || !text(t.from?.id) || !text(t.from.name) || !Array.isArray(t.workspaces) || !Array.isArray(t.servers) || !t.carried || typeof t.carried !== 'object') throw new Error('What came from the other device could not be read. Update Kuraa on both.');
  const carried = Object.fromEntries(Object.entries(t.carried).filter(([path, v]) => CARRIED_PATH.test(path) && !path.includes('..') && text(v)));
  const workspaces = t.workspaces.filter((w) => text(w?.workspace?.id) && text(w.workspace.secret) && Array.isArray(w.workspace.records) && text(w.from?.key) && text(w.name));
  return { from: t.from, workspaces, servers: t.servers, carried };
}
/** Beneath the folder they are read in, never above it. */
const CARRIED_PATH = /^[A-Za-z0-9][A-Za-z0-9._ -]*(\/[A-Za-z0-9][A-Za-z0-9._ -]*){1,4}$/;

/**
 * Someone's settings, themes and credentials, as files by their path from their folder (`dir`), for another device to
 * carry over. A theme whose fonts would make them too large for one message is left out, and named.
 */
export async function carriedFrom(dir: string): Promise<{ carried: Record<string, string>; left: string[] }> {
  const carried: Record<string, string> = {};
  const left: string[] = [];
  let size = 0;
  const settings = await readFile(join(dir, 'you', YOU_FILE)).catch((e) => absent(e, null));
  if (settings) carried[`you/${YOU_FILE}`] = settings.toString('base64');
  for (const c of await credentialsIn(dir)) {
    const [kind = '', id = ''] = [c.name.slice(0, c.name.indexOf('/')), c.name.slice(c.name.indexOf('/') + 1)];
    // From the key store where it is there: kept so on the other device, as given there.
    const was = await new PersonCredentials<KeptCredential>(join(dir, kind), () => true).readSure(id);
    if (was) carried[`${c.name}.json`] = Buffer.from(JSON.stringify(was)).toString('base64');
  }
  const themes = join(dir, 'you', THEMES_DIR);
  for (const t of (await readdir(themes, { withFileTypes: true }).catch((e) => absent(e, []))).filter((e) => e.isDirectory())) {
    const files = await Promise.all((await readdir(join(themes, t.name))).map(async (n) => ({ n, bytes: await readFile(join(themes, t.name, n)) })));
    const more = files.reduce((n, f) => n + f.bytes.length, 0);
    if (size + more > MOST_CARRIED) {
      left.push(t.name);
      continue;
    }
    size += more;
    for (const f of files) carried[`you/${THEMES_DIR}/${t.name}/${f.n}`] = f.bytes.toString('base64');
  }
  return { carried, left };
}
