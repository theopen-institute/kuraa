// Your settings' workspace (decision 0205): a workspace of your own, one member, you, beside your identity
// (~/.kuraa/you/), opened by the hub of the computer you run Kuraa on and shown on no list. It is a workspace like
// any other to the peer layer: founded with you as its owner, so your other computers are let in by your vouch, and
// kept in step among them as any workspace is. Its one file is you.ts's.
//
// One process on a computer holds it (a lock beside it): the desktop app and `pnpm host` both keep it, so whichever
// starts first does, and the other reads it as that one keeps it (0582), until it can take it. `pnpm dev` only ever
// reads it (`readOnly`): its branch's code changes nothing your other computers take.
import { readThemeFont, readThemes, removeTheme, saveTheme, type YourTheme } from './your-themes.js';
import { existsSync, unwatchFile, watchFile } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { randomBytes } from './crypto.js';
import { createTextType } from '@kuraa-writer/text-type';
import type { DocumentType, FormatType } from '@kuraa-writer/kernel';
import { HttpError } from './errors.js';
import { lockForProcess } from './processLock.js';
import { writeAtomic } from './files.js';
import { repositoryAt } from './repositoryAt.js';
import type { HostTimings } from './host.js';
import { startHost, type KeptHost } from './index.js';
import { copyFromDevice } from './peers/join.js';
import type { PeerOptions, Peers } from './peers/peers.js';
import { readPerson } from './peers/person.js';
import { readSealKey } from './sealing.js';
import { boxMessage } from './settingsKeys.js';
import crypto from 'hypercore-crypto';
import { changeBackups, changeKeys, changeSealed, changeServers, changeSettingsAllSigned, changeSettingsSigned, changeWorkspaces, changeYou, entriesText, MOST_BATCH, mergeYouFile, readBackups, readEntries, readKeys, readSealed, readServers, readSettingsAllSigned, readWorkspaces, readYou, YOU_FILE, type BackupChange, type Kept, type KeysChange, type SignEntry, type StoredBackup, type StoredKeys, type YouSettings } from './you.js';
import type { KeyPair } from './keys.js';
import { keepSignedSince, readSignedSince, signedSinceMessage, signer, sinceOf, storeSince, unsignedSealed, type Said } from './settingsSigned.js';
import { allSignedMessage, allSinceOf, changedSaid, keepTaken, readTaken, saidMessage, settingHash, signChanged, signKept, storeAllSince, take, unsignedSaid, type Judge, type Since } from './settingsTaken.js';
import { NOT_CONFIRMED, type PresentSigner } from './peers/present.js';
import { isHexKey, isSignature } from './peers/shapes.js';

/** The store's one file, as a type of its own, known only to the store's host: merged by setting (you.ts). */
export const youType: DocumentType = {
  ...createTextType({ id: 'kuraa-you', label: 'Your settings', files: [{ names: [YOU_FILE] }], priority: 100, version: 1 }),
  match: (path) => path === YOU_FILE,
  merge: (base, a, b) => mergeYouFile(base, a, b),
};

/**
 * The store as one of its devices knows it, for another computer of yours to copy (copyFromDevice): carried in the
 * `kuraa-id:` line (person.ts) with your identity.
 */
export interface YouSource {
  workspace: { id: string; secret: string; forkedFrom: string | null; genesis: string | null; branch: string; records: unknown[] };
  from: { key: string; name: string; tcp?: string };
  /**
   * The key what you share among your computers is sealed with (0206), as hex, where this computer has one: carried
   * only to your own computers, in the identity's line; never in what a seat is given.
   */
  seal?: string;
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4096;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * The store as a seat is given it (0384), from what a computer of yours sends with its approval, or null where it is
 * not one: never the key what you share is sealed with (0206), nor the computer's address on its own loopback, which
 * on the server would be another program's. The seat reaches the computer by its key, as any device of yours does.
 */
export function forSeat(v: unknown): YouSource | null {
  if (!isRecord(v) || !isRecord(v.workspace) || !isRecord(v.from)) return null;
  const w = v.workspace;
  const f = v.from;
  if (!isText(w.id) || !/^[0-9a-f]{16,128}$/.test(w.id) || !isText(w.secret) || !isText(w.branch) || !Array.isArray(w.records) || w.records.length > 10_000) return null;
  if (!isText(f.key) || !isHexKey(f.key) || typeof f.name !== 'string' || f.name.length > 200) return null;
  const orNull = (x: unknown) => (isText(x) ? x : null);
  return {
    workspace: { id: w.id, secret: w.secret, forkedFrom: orNull(w.forkedFrom), genesis: orNull(w.genesis), branch: w.branch, records: w.records },
    from: { key: f.key, name: f.name },
  };
}

/** Said where your settings are not kept by this host: the page keeps them, as before 0205. */
const NOT_KEPT = 'Your settings are not kept by this host';
/** Why a change is refused where your settings are only read (0582). */
const READ_ONLY = 'Your settings are kept by another Kuraa on this computer, and only read here: change them there';
const DEV_READ_ONLY = 'pnpm dev only reads your settings: change them in the Kuraa app';
/** How often a file read here, as another process keeps it, is looked at for a change. */
const READ_POLL_MS = 2_000;
/** The git config naming whose store this is: an identity replaced by another's leaves it for the new one's. */
const OWNER_KEY = 'kuraa.youperson';

export interface YouKeeperOptions {
  /** The store's folder (~/.kuraa/you). */
  dir: string;
  /** The peer options of the hub, as for any of its workspaces (its person, signing key, network). */
  peers: () => PeerOptions;
  /** The formats the hub's workspaces have: the store's host has them too, and youType. */
  types: FormatType[];
  timings?: Partial<HostTimings>;
  log: (m: string) => void;
  /** How often to try again for the lock another process holds. Default a minute. */
  retryMs?: number;
  /** Your settings changed: here, or merged from another computer of yours (the hub tells its pages). */
  changed?: () => void;
  /**
   * Kept by a seat on a server (0384): never founded as the hub starts. Joined from a computer of its person's, where
   * their approval brought the store (`source`); else, for someone who only uses a browser (`found`), founded when a
   * page of theirs first asks, by their browser's key once they confirm with their passkey. Never handed on (no source
   * for another), and never with the key what is shared among your computers is sealed with (0206). Where your computers
   * sign every setting (0673), a change from a page here is signed by that browser's present key, as the page confirms.
   */
  seat?: { found: boolean; source: () => Promise<YouSource | null> };
  /**
   * Never kept here, only read as another process on this computer keeps it (0582): `pnpm dev`'s, whose branch's code
   * must change nothing your other computers take, nor hold the lock the desktop app would wait for.
   */
  readOnly?: boolean;
  /**
   * On a computer of yours (0661): what it signs the sealed settings it writes with (its signing key), whose keys are
   * yours now (`mine`, as SettingsKeys has them), and whose identity's file this is (where the time your computers sign
   * from is kept). What is sealed in the store is then taken only where a computer of yours said it. None: taken as kept.
   */
  said?: {
    signing: () => Promise<KeyPair>;
    mine: () => Promise<Set<string> | null>;
    person: string;
    /** Every setting taken only where a key of yours signed it (0673): the keys known here surely not yours now (held by a server, cut, revoked). */
    cut?: () => Promise<Set<string>>;
  };
}

export class YouKeeper {
  private running: KeptHost | null = null;
  /** How to let go of the lock beside the store, while this process holds it. */
  private locked: (() => Promise<void>) | null = null;
  private closed = false;
  /** Joining a store from another computer of yours: nothing founds one meanwhile. */
  private joining: Promise<void> | null = null;
  /** Closing: a join under way given up on (0613 M7, as the hub's copies are), not waited for to its end. */
  private readonly stopping = new AbortController();
  /** One opening at a time. */
  private opening: Promise<void> = Promise.resolve();
  private retry: ReturnType<typeof setInterval> | undefined;
  /** The file as last read, to tell a change; and what stops watching the store's refs. */
  private lastText = '';
  private unwatch: (() => void) | null = null;
  /** Read here, as another process keeps it (0582): what stops watching its file. */
  private reading: (() => void) | null = null;

  constructor(private readonly o: YouKeeperOptions) {}

  private fileText(): Promise<string> {
    return readFile(join(this.o.dir, YOU_FILE), 'utf8').catch(() => '');
  }

  /** After the store's refs moved (a change here, or a merge of another computer's): said, if the file changed. */
  private async refsMoved(): Promise<void> {
    const text = await this.fileText();
    if (text === this.lastText) return;
    this.lastText = text;
    this.o.changed?.();
  }

  private get lockFile(): string {
    return `${this.o.dir}.lock`;
  }

  /** The store's host, while it is open here. */
  get host(): KeptHost | null {
    return this.running;
  }

  /** Whether your settings can be read here: kept here, or read as another process here keeps them (0582). */
  get readable(): boolean {
    return !!this.running || !!this.reading;
  }

  /** Read here, not kept (0582): every change refused, the keeper's to make. */
  get readOnly(): boolean {
    return !this.running && !!this.reading;
  }

  /** Why a change is refused here. */
  private notKept(): HttpError {
    return this.readOnly ? new HttpError(409, this.o.readOnly ? DEV_READ_ONLY : READ_ONLY) : new HttpError(404, NOT_KEPT);
  }

  /** Open it, if there is a person to keep it for and no other process here keeps it; again now and then until then. */
  start(): Promise<void> {
    this.retry ??= setInterval(() => {
      if (!this.running && !this.joining) void this.open().catch((e: Error) => this.o.log(`your settings: ${e.message}`));
    }, this.o.retryMs ?? 60_000);
    this.retry.unref?.();
    return this.open();
  }

  /**
   * Open the store (founding it the first time), unless open, or another process here keeps it. On a seat (0384): open
   * only one made; one not made yet taken from a computer of its person's where their approval brought it.
   */
  open(): Promise<void> {
    if (this.o.seat && !this.made) {
      return this.o.seat.source().then((src) => {
        if (src && !this.joining && !this.running) void this.join(src).catch((e: Error) => this.o.log(`your settings: ${e.message}`));
      });
    }
    const next = this.opening.then(() => this.openNow());
    this.opening = next.catch(() => undefined);
    return next;
  }

  /**
   * On a seat of someone who only uses a browser (0384), the store founded, as a page of theirs asks for it: its genesis
   * signed by their browser's key, once they confirm with their passkey. Not confirmed: nothing kept, and not asked
   * again while the seat runs (their page keeps their settings, as before). Whether it is open now.
   */
  found(): Promise<boolean> {
    const seat = this.o.seat;
    if (this.running) return Promise.resolve(true);
    if (!seat?.found || this.declined || this.closed) return Promise.resolve(false);
    const next = this.opening.then(async () => {
      if (this.running) return true;
      if (this.declined) return false;
      try {
        await this.openNow(undefined, true);
      } catch (e) {
        this.o.log(`your settings: not kept here: ${(e as Error).message}`);
      }
      const opened = this.host;
      const pinned = !!opened && !!(await opened.host.peers?.node.identity.pin().catch(() => null));
      if (pinned) return true;
      // Not confirmed (cancelled, or not in time): no store without its policy left behind, to be founded again.
      this.declined = true;
      await this.shut();
      await rm(this.o.dir, { recursive: true, force: true }).catch(() => undefined);
      return false;
    });
    this.opening = next.then(() => undefined, () => undefined);
    return next;
  }

  /** Founding was not confirmed in the browser (0384): not asked again while this keeper runs. */
  private declined = false;

  private async person(): Promise<{ id: string } | null> {
    const peers = this.o.peers();
    // A seat approved from its person's computer, or their browser (0170, 0174): theirs, by their identity's word.
    if (peers.vouched) return { id: peers.vouched.id };
    const p = peers.person;
    if (p === null) return null;
    return p ?? (await readPerson(peers.personFile));
  }

  /** Whether the store is here (made, or taken from another computer of yours). */
  private get made(): boolean {
    return existsSync(join(this.o.dir, '.git'));
  }

  private async openNow(joined?: Awaited<ReturnType<typeof copyFromDevice>>['node'], found = false): Promise<void> {
    if (this.closed || this.running) return;
    // A seat founds none but as a page of its person's asks (found), and opens one made or taken from their computer.
    if (this.o.seat && !joined && !found && !this.made) return;
    const person = await this.person();
    if (!person) return;
    // Kept by another process here, or never by this one (pnpm dev): read as that one keeps it (0582).
    if (this.o.readOnly || !(await this.lock())) return this.readNow(person);
    this.stopReading();
    // A store of another identity (this computer's was replaced): put aside, its settings filled into the new one.
    let aside: string | null = null;
    if (existsSync(join(this.o.dir, '.git'))) {
      const owner = (await repositoryAt(this.o.dir).setting(OWNER_KEY)) ?? '';
      if (owner && owner !== person.id) aside = await this.putAside();
    }
    const peers = this.o.peers();
    await mkdir(this.o.dir, { recursive: true });
    this.running = await startHost({
      dir: this.o.dir, init: true, label: 'Your settings', types: [...this.o.types, youType],
      // Nothing reaches it but this process: no access code given anyone, and no port (0497).
      token: randomBytes(24).toString('hex'), listens: false,
      peers: joined ? { ...peers, node: joined } : peers,
      ...(this.o.timings ? { timings: this.o.timings } : {}),
      log: (m) => this.o.log(`[your settings] ${m}`),
    });
    await this.running.host.git.setSetting(OWNER_KEY, person.id).catch(() => undefined);
    this.lastText = await this.fileText();
    this.unwatch = this.running.host.onRefsChanged(() => void this.refsMoved().catch(() => undefined));
    // Opened (again): pages that asked meanwhile were answered from their own; they ask again.
    this.o.changed?.();
    if (aside) await this.fillFrom(aside);
  }

  /**
   * Read the store as another process here keeps it (0582): its file watched, your pages told as it changes. Not where
   * none is made yet, nor another identity's (this computer's was replaced: the keeper makes the new one's), nor on a seat.
   */
  private async readNow(person: { id: string }): Promise<void> {
    const owner = this.made && !this.o.seat ? ((await repositoryAt(this.o.dir).setting(OWNER_KEY).catch(() => null)) ?? '') : null;
    if (owner === null || (owner && owner !== person.id)) {
      if (this.reading) {
        this.stopReading();
        this.o.changed?.();
      }
      return;
    }
    if (this.reading) return;
    const file = join(this.o.dir, YOU_FILE);
    const look = () => void this.refsMoved().catch(() => undefined);
    watchFile(file, { interval: READ_POLL_MS, persistent: false }, look);
    this.reading = () => unwatchFile(file, look);
    this.lastText = await this.fileText();
    this.o.log(`your settings: ${this.o.readOnly ? 'read' : 'read as another Kuraa on this computer keeps them'}, never changed here`);
    this.o.changed?.();
  }

  private stopReading(): void {
    this.reading?.();
    this.reading = null;
  }

  /**
   * Take the lock beside the store, unless another process here holds it: one running since the computer started
   * (processLock.ts), so that a lock left before a restart, naming a number another process has now, is taken over.
   */
  private async lock(): Promise<boolean> {
    if (this.locked) return true;
    const took = await lockForProcess(this.lockFile);
    if ('release' in took) this.locked = took.release;
    return !!this.locked;
  }

  private async unlock(): Promise<void> {
    const release = this.locked;
    if (!release) return;
    this.locked = null;
    await release();
  }

  /** Move the store aside (`you.replaced-<time>`), for its settings to fill the next one's; where it went. */
  private async putAside(): Promise<string> {
    const aside = `${this.o.dir}.replaced-${Date.now()}`;
    await rename(this.o.dir, aside);
    return aside;
  }

  /** What a store put aside had, filled into this one where it has nothing yet. */
  private async fillFrom(aside: string): Promise<void> {
    const before = await readFile(join(aside, YOU_FILE), 'utf8').catch(() => '');
    const kept = readYou(before);
    if (Object.keys(kept).length) await this.change(kept, { fill: true }).catch((e: Error) => this.o.log(`your settings: could not keep what was here: ${e.message}`));
  }

  /** Your settings, or null where this host does not keep them. */
  async read(): Promise<YouSettings | null> {
    if (!this.readable) return null;
    return readYou((await this.judged()).text);
  }

  /** Change some of your settings (with `fill`, only those not set yet), committed at once; what they are now. */
  async change(change: Partial<Record<keyof YouSettings, unknown>>, o: { fill?: boolean } = {}): Promise<YouSettings> {
    const r = this.running;
    if (!r) throw this.notKept();
    if (this.o.seat) return readYou((await this.changeOnSeat(r, (before) => changeYou(before, change, Date.now(), o), 'Change your settings', o.fill === true)).text);
    await this.write(r, (before) => changeYou(before, change, Date.now(), o), 'Change your settings');
    return readYou((await this.judged()).text);
  }

  /**
   * A change written into your store and committed at once, where it changes anything: on a computer of yours, each
   * setting it changes signed by this computer (0673). Whether it changed anything.
   */
  private async write(r: KeptHost, fn: (before: string) => string, message: string): Promise<boolean> {
    const signing = this.o.said && !this.o.seat ? await this.o.said.signing() : null;
    return r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      let after = fn(before);
      if (after === before) return false;
      if (signing) after = entriesText(signChanged(before, after, signing));
      await writeAtomic(file, after);
      await r.host.commitPaths([YOU_FILE], message);
      return true;
    });
  }

  /**
   * On a seat (0673): a change a page of its person's asks for. Where their computers sign every setting (the store says
   * since when), each setting it changes is signed by the page's present key (0174), the page asking them to confirm with
   * their passkey where it has not just done so: not confirmed, nothing changed. Nothing filled in then (`fill`), which
   * would ask as the page opens. For someone who only uses a browser, written as it is. The store's text now, and
   * whether it changed.
   */
  private async changeOnSeat(r: KeptHost, fn: (before: string) => string, message: string, fill = false): Promise<{ text: string; moved: boolean }> {
    const file = join(this.o.dir, YOU_FILE);
    const before = await readFile(file, 'utf8').catch(() => '');
    const signs = !!readSettingsAllSigned(before);
    if (signs && fill) return { text: before, moved: false };
    const changed = changedSaid(before, fn(before));
    if (!Object.keys(changed).length) return { text: before, moved: false };
    const present = this.o.peers().present?.signer;
    if (signs && !present) this.o.log('your settings: changed here unsigned, as this browser has no key of yours: your computers will not take it');
    const signed = signs && present ? await presentSigned(changed, present) : changed;
    return r.host.serial(async () => {
      const now = await readFile(file, 'utf8').catch(() => '');
      const e = readEntries(now);
      // Each where it is still the later: one changed meanwhile, later, stays.
      let moved = false;
      for (const [name, k] of Object.entries(signed)) {
        if (e[name] && e[name].at >= k.at) continue;
        e[name] = k;
        moved = true;
      }
      if (!moved) return { text: now, moved };
      const after = entriesText(e);
      await writeAtomic(file, after);
      await r.host.commitPaths([YOU_FILE], message);
      return { text: after, moved };
    });
  }

  /** Who signs here and whose keys are yours (0661, 0673), and how this computer signs; null where nothing is said here. */
  private async saying(): Promise<{ said: Said; judge: Judge; sign: SignEntry; signing: KeyPair } | null> {
    const o = this.o.said;
    if (!o) return null;
    const signing = await o.signing();
    const said = { me: signing.publicKey.toString('hex'), mine: await o.mine() };
    const judge = { ...said, gone: (await o.cut?.()) ?? null };
    return { said, judge, sign: signer(signing), signing };
  }

  /** Since when your computers sign (0661, 0673): the earliest of the store's, where one of yours said it, and the one kept here. */
  private async since(text: string, said: Said): Promise<Since> {
    const person = this.o.said!.person;
    return { sealed: sinceOf(text, said, await readSignedSince(person)), all: allSinceOf(text, said, await readSignedSince(person, 'all')) };
  }

  /**
   * Your store as this computer takes it (0673): only what a key of yours said, the later of it and what this computer
   * kept of it (`text`), and since when your computers sign. Where nothing is said here (a seat), the store as it is.
   */
  private async judged(): Promise<{ text: string; since: Since | null }> {
    const kept = await readFile(join(this.o.dir, YOU_FILE), 'utf8').catch(() => '');
    const s = await this.saying();
    if (!s) return { text: kept, since: null };
    const since = await this.since(kept, s.said);
    const owner = (await this.person())?.id;
    return { text: entriesText(take(kept, owner ? await readTaken(owner, this.o.said!.person) : {}, s.judge, since).entries), since };
  }

  /**
   * The credentials sealed in your store, and those you allow to travel (0206); null where this host does not keep it.
   * Only those a computer of yours said (0661): one not, neither there nor taken out.
   */
  async sealed(): Promise<ReturnType<typeof readSealed> | null> {
    // A seat opens nothing sealed (0384, 0206): none is given it, and the key here would be the server's.
    if (!this.running || this.o.seat) return null;
    return readSealed((await this.judged()).text);
  }

  /** Credentials sealed into your store or taken out of it, and travel allowed (0206), committed at once; signed (0661). */
  async changeSealed(change: Parameters<typeof changeSealed>[1]): Promise<void> {
    const r = this.running;
    if (!r || this.o.seat) throw this.notKept();
    const sign = (await this.saying())?.sign;
    await this.write(r, (before) => changeSealed(before, change, Date.now(), sign), 'Change which credentials your computers share');
    this.o.changed?.();
  }

  /** The workspaces your store lists for your computers (0376), sealed; null where this host does not keep it. */
  async workspaces(): Promise<ReturnType<typeof readWorkspaces> | null> {
    if (!this.readable) return null;
    return readWorkspaces((await this.judged()).text);
  }

  /** Workspaces' entries and their holders written into your store (0376), committed at once. */
  async changeWorkspaces(change: Parameters<typeof changeWorkspaces>[1]): Promise<void> {
    const r = this.running;
    if (!r) throw this.notKept();
    // On a seat, what it says of the workspaces it holds (0583), as it is: taken by your computers as a seat's word (0673).
    await this.write(r, (before) => changeWorkspaces(before, change, Date.now()), 'Change which workspaces your computers know of');
  }

  /** The servers paired with you (0442), sealed, by key; null where this host does not keep your settings. Only those a computer of yours said (0661). */
  async servers(): Promise<Record<string, string> | null> {
    if (!this.running || this.o.seat) return null;
    return readServers((await this.judged()).text);
  }

  /** The time your computers sign what they seal in your store from (0661), where it is known here; else null. */
  async signedSince(): Promise<number | null> {
    if (!this.running || this.o.seat) return null;
    return (await this.judged()).since?.sealed ?? null;
  }

  /**
   * What this computer writes in your store said by your computers (0661, 0673), as your settings are read: the times
   * your computers sign from kept here (the earliest seen) and said in the store where it says none as early; each entry
   * from before, unsigned, signed again as it is (what is sealed never opened), dated after it, so that none a seat
   * writes dated before that time wins over it; and what this computer takes of the store kept here, put back where the
   * store lacks it or has an older one, and signed again where a key of yours since removed signed it (settingsTaken.ts).
   */
  async signAgain(): Promise<void> {
    const r = this.running;
    if (!r || this.o.seat || !this.o.said) return;
    const s = await this.saying();
    if (!s) return;
    const person = this.o.said.person;
    const owner = (await this.person())?.id;
    if (!owner) return;
    await r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      const now = Date.now();
      const sign = (m: Buffer) => crypto.sign(m, s.signing.secretKey).toString('hex');
      const [keptSince, keptAll] = [await readSignedSince(person), await readSignedSince(person, 'all')];
      const [there, thereAll] = [storeSince(before, s.said), storeAllSince(before, s.said)];
      // The first pass to say each time (none known here, none said by a computer of yours there): every unsigned entry
      // is from before, and is signed again, once. Never after, whatever its date: a seat's, dated back (0673).
      const [firstSealed, firstAll] = [keptSince === null && there === null, keptAll === null && thereAll === null];
      const since = await keepSignedSince(sinceOf(before, s.said, keptSince) ?? now, person);
      const all = await keepSignedSince(allSinceOf(before, s.said, keptAll) ?? now, person, 'all');
      let after = before;
      if (there === null || there > since) after = changeSettingsSigned(after, { since, by: s.said.me, sig: sign(signedSinceMessage(s.said.me, since)) }, now);
      if (thereAll === null || thereAll > all) after = changeSettingsAllSigned(after, { since: all, by: s.said.me, sig: sign(allSignedMessage(s.said.me, all)) }, now);
      if (firstSealed) {
        const old = unsignedSealed(after);
        after = changeServers(changeSealed(after, { sealed: old.credentials }, now, s.sign), old.servers, now, s.sign);
      }
      if (firstAll) {
        const e = readEntries(after);
        for (const [name, k] of Object.entries(unsignedSaid(after))) e[name] = signKept(name, { value: k.value, at: Math.max(now, k.at + 1) }, s.signing);
        after = entriesText(e);
      }
      // What this computer takes, kept here; what it kept put back.
      const t = take(after, await readTaken(owner, person), s.judge, { sealed: since, all });
      if (Object.keys(t.back).length) {
        const e = readEntries(after);
        for (const [name, k] of Object.entries(t.back)) {
          const v = t.signs.has(name) ? signKept(name, k, s.signing) : k;
          e[name] = v;
          t.kept[name] = v;
        }
        after = entriesText(e);
      }
      await keepTaken(t.kept, owner, person);
      if (after === before) return;
      await writeAtomic(file, after);
      await r.host.commitPaths([YOU_FILE], 'Sign what your computers write in your settings');
    });
  }

  /**
   * What a seat may know of what is sealed in your store (0539): which credentials your computers share, by name, and
   * which servers you are paired with, by key; never what any holds. Its server can read as much in the store itself.
   */
  async seen(): Promise<{ credentials: string[]; servers: string[] } | null> {
    if (!this.running) return null;
    const text = await readFile(join(this.o.dir, YOU_FILE), 'utf8').catch(() => '');
    return { credentials: Object.keys(readSealed(text).sealed), servers: Object.keys(readServers(text)) };
  }

  /**
   * On a seat (0583): what its person's browsers may open of your settings' sealed part, by their present keys (`keys`):
   * which settings key is sealed with now, what is sealed to each of them (sealed to its box key: the seat cannot open
   * it), each one's box key said, and your workspaces as stored (sealed); with `credential`, what your computers share of
   * that credential, sealed (0587), where they share one. Null where the store is not here.
   */
  async forBrowsers(keys: readonly string[], credential?: string): Promise<{ current: string | null; sealedFor: Record<string, { id: string; sealed: string }>; boxes: Record<string, string>; workspaces: ReturnType<typeof readWorkspaces>; credential?: string } | null> {
    if (!this.running || !this.o.seat) return null;
    const text = await readFile(join(this.o.dir, YOU_FILE), 'utf8').catch(() => '');
    const k = readKeys(text);
    const pick = <T>(r: Record<string, T>) => Object.fromEntries(keys.filter((key) => r[key]).map((key) => [key, r[key]!]));
    const shared = credential ? readSealed(text).sealed[credential] : undefined;
    return { current: k.current?.id ?? null, sealedFor: pick(k.sealedFor), boxes: Object.fromEntries(Object.entries(pick(k.boxes)).map(([key, b]) => [key, b.box])), workspaces: readWorkspaces(text), ...(shared ? { credential: shared } : {}) };
  }

  /**
   * On a seat (0583): a browser's box key said in your settings, as its present key signed it (`proof`), for your
   * computers to seal your settings key to it as to any of theirs. Checked here, and by each computer before it seals.
   */
  async sayBrowserBox(key: string, box: string, proof: string): Promise<void> {
    const r = this.running;
    if (!r || !this.o.seat) throw this.notKept();
    if (!isHexKey(key) || !isHexKey(box) || !isSignature(proof) || !crypto.verify(boxMessage(box), Buffer.from(proof, 'hex'), Buffer.from(key, 'hex'))) {
      throw new HttpError(400, 'That is not your browser’s key’s word for its box');
    }
    await r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      if (readKeys(before).boxes[key]?.box === box) return;
      await writeAtomic(file, changeKeys(before, { boxes: { [key]: { box, proof } } }, Date.now()));
      await r.host.commitPaths([YOU_FILE], 'Say where your computers seal your settings key to this browser');
    });
  }

  /**
   * On a seat (0660): a new settings key asked of your computers, as a device of yours was removed here (a browser's
   * removal). Unsigned, as a seat has no key of yours: a computer makes it only where each device it names is yours no
   * longer there. Beside one asked before and not yet made.
   */
  async askKeyAnew(except: readonly string[]): Promise<void> {
    const r = this.running;
    if (!r || !this.o.seat) return;
    const named = except.filter(isHexKey);
    if (!named.length) return;
    await r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      const k = readKeys(before);
      const was = k.anew && !(k.current && k.current.at > k.anew.at) ? k.anew.except : [];
      const at = Math.max(Date.now(), (k.anew?.at ?? 0) + 1);
      await writeAtomic(file, changeKeys(before, { anew: { except: [...new Set([...was, ...named])], at } }, at));
      await r.host.commitPaths([YOU_FILE], 'Ask your computers for a new settings key');
    });
  }

  /** The settings key's entries (0454): which is sealed with now, each computer's box key, the key sealed to each. */
  async keys(): Promise<StoredKeys | null> {
    if (!this.running || this.o.seat) return null;
    return readKeys(await readFile(join(this.o.dir, YOU_FILE), 'utf8').catch(() => ''));
  }

  /** The settings key's entries changed (0454), committed at once. */
  async changeKeys(change: KeysChange): Promise<void> {
    const r = this.running;
    if (!r || this.o.seat) throw this.notKept();
    await r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      const after = changeKeys(before, change, Date.now());
      if (after === before) return;
      await writeAtomic(file, after);
      await r.host.commitPaths([YOU_FILE], 'Change the key your computers seal your settings with');
    });
  }

  /** Servers sealed (added, or changed) or removed (null) in your store (0442), committed at once. */
  async changeServers(change: Record<string, string | null>): Promise<void> {
    const r = this.running;
    if (!r || this.o.seat) throw this.notKept();
    const sign = (await this.saying())?.sign;
    await r.host.serial(async () => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await readFile(file, 'utf8').catch(() => '');
      const after = changeServers(before, change, Date.now(), sign);
      if (after === before) return;
      await writeAtomic(file, after);
      await r.host.commitPaths([YOU_FILE], 'Change which servers your computers know of');
    });
  }

  /** Your personal backups (0422), every workspace's; null where this host does not keep your settings. */
  /** Your pages told your settings changed: a style of yours kept or taken away here (0471, step 5). */
  told(): void {
    this.o.changed?.();
  }

  /** Your own themes (0471, step 5), or null where this host does not keep your settings. */
  async themes(): Promise<YourTheme[] | null> {
    if (!this.readable) return null;
    return readThemes(this.o.dir);
  }

  /** A font one of your themes brings, by its file; null where there is none such, or your settings are not kept here. */
  async themeFont(id: string, file: string): Promise<Uint8Array | null> {
    if (!this.readable) return null;
    return readThemeFont(this.o.dir, id, file);
  }

  /** One of your themes kept (its fonts, or with none given those it has; the colours it waits on, 0559; its base, 0566), committed at once; your pages told. */
  async saveTheme(id: string, theme: unknown, fonts: Uint8Array[] | null, draft: unknown = null, base: unknown = null): Promise<void> {
    const r = this.running;
    if (!r) throw this.notKept();
    await saveTheme(r.host, id, theme, fonts, 'Change a theme of yours', draft, base);
    this.o.changed?.();
  }

  /** One of your themes taken away, with its fonts; your pages told. */
  async removeTheme(id: string): Promise<void> {
    const r = this.running;
    if (!r) throw this.notKept();
    if (await removeTheme(r.host, id)) this.o.changed?.();
  }

  async backups(): Promise<StoredBackup[] | null> {
    if (!this.readable) return null;
    return readBackups((await this.judged()).text);
  }

  /** Personal backups added, changed or removed (0422), committed at once; your other computers told as they take it. */
  async changeBackups(change: readonly BackupChange[], message = 'Change your backups'): Promise<void> {
    const r = this.running;
    if (!r) throw this.notKept();
    const fn = (before: string) => changeBackups(before, change, Date.now());
    const changed = this.o.seat ? (await this.changeOnSeat(r, fn, message)).moved : await this.write(r, fn, message);
    if (changed) this.o.changed?.();
  }

  /** The store, for another computer of yours to copy; null where it is not open here, or not yet shared. */
  async source(): Promise<YouSource | null> {
    // A seat hands it on to no one (0384): your computers have it, and a seat never has what is sealed.
    if (this.o.seat) return null;
    const h = this.running?.host;
    const node = h?.peers?.node;
    const ws = node && (await node.identity.workspace());
    if (!h || !node || !ws?.secret) return null;
    const seal = await readSealKey(this.o.peers().personFile);
    return {
      workspace: { id: ws.id, secret: ws.secret, forkedFrom: ws.forkedFrom, genesis: await node.identity.pin(), branch: (await h.branchName()) ?? 'HEAD', records: await node.identity.records() },
      from: { key: node.myKey, name: node.name, ...(node.tcpPort ? { tcp: `127.0.0.1:${node.tcpPort}` } : {}) },
      ...(seal ? { seal: seal.toString('hex') } : {}),
    };
  }

  /**
   * Take your store from another computer of yours (its source came with your identity, in the `kuraa-id:` line):
   * the one here, if any, put aside, and what it had filled in where yours has nothing yet. Started at once; done
   * in the background, as the other computer is reached.
   */
  join(src: YouSource): Promise<void> {
    const next = (this.joining ?? Promise.resolve()).then(() => this.joinNow(src)).finally(() => {
      if (this.joining === next) this.joining = null;
    });
    this.joining = next;
    return next;
  }

  /** Being taken from another computer of yours now (join): what it holds is not here yet. */
  get arriving(): boolean {
    return !!this.joining;
  }

  /** Its syncing with your other devices, while it is open: renamed with the device (0332). */
  peers(): Peers | null {
    return this.running?.host.peers ?? null;
  }

  private async joinNow(src: YouSource): Promise<void> {
    await this.opening;
    if (this.closed) return;
    // Already this store: nothing to take.
    const here = this.running?.host.peers?.node;
    if (here && (await here.identity.workspace())?.id === src.workspace.id) return;
    if (this.o.readOnly) {
      this.o.log('your settings: only read here (pnpm dev), so not taken from your other computer: the Kuraa app takes them');
      return;
    }
    if (!(await this.lock())) {
      this.o.log('your settings: kept by another Kuraa on this computer, which takes them from your other computer when it can');
      return;
    }
    await this.shut();
    const aside = existsSync(this.o.dir) ? await this.putAside() : null;
    const { bootstrap, relays, lan, person, vouched, heldByServer, present, signing, computer, revokedFile, personFile } = this.o.peers();
    let copied;
    try {
      copied = await copyFromDevice({
        signal: this.stopping.signal, dir: this.o.dir, workspace: src.workspace, from: src.from, bootstrap, relays, lan, keep: true, log: (m) => this.o.log(`[your settings] ${m}`),
        ...(person !== undefined ? { person } : {}), ...(vouched ? { vouched } : {}), ...(heldByServer ? { heldByServer } : {}), ...(present ? { present } : {}),
        ...(signing ? { signing } : {}), ...(computer ? { computer } : {}), ...(revokedFile ? { revokedFile } : {}), ...(personFile ? { personFile } : {}),
      });
    } catch (e) {
      // Not reached: the store here as it was, to try again with your identity copied again.
      await rm(this.o.dir, { recursive: true, force: true }).catch(() => undefined);
      if (aside) await rename(aside, this.o.dir).catch(() => undefined);
      this.o.log(`your settings: could not take them from ${src.from.name}: ${(e as Error).message}`);
      // A seat founds none of its own (0384): it tries again as it is opened again, and meanwhile keeps none.
      if (!this.o.seat) await this.openNow();
      return;
    }
    await this.openNow(copied.node);
    if (aside) await this.fillFrom(aside);
  }

  /** Your identity changed (made, or replaced): the store opened, or made anew for it. */
  async personChanged(): Promise<void> {
    if (this.joining) return;
    const person = await this.person();
    const owner = this.running ? ((await this.running.host.git.setting(OWNER_KEY)) ?? '') : '';
    if (this.running && person && owner && owner !== person.id) await this.shut();
    await this.open();
  }

  /** Close the store's host, watching it no longer. */
  private async shut(): Promise<void> {
    this.unwatch?.();
    this.unwatch = null;
    await this.running?.close().catch(() => undefined);
    this.running = null;
  }

  async close(): Promise<void> {
    this.closed = true;
    clearInterval(this.retry);
    // A join still looking for your other computer would hold closing up for as long as it looks (two minutes): stopped.
    this.stopping.abort();
    await this.joining?.catch(() => undefined);
    await this.opening;
    await this.shut();
    this.stopReading();
    await this.unlock();
  }
}

/** Where a computer keeps your settings' workspace: beside your identity. */
export function youDir(personFile: string): string {
  return join(dirname(personFile), 'you');
}


/**
 * The settings a page changed through its seat signed by its present key (0673), all at once: the seat asks the page,
 * which signs where its passkey was just used, else asks the person to confirm; checked here as your computers check it.
 */
async function presentSigned(changed: Record<string, Kept>, present: PresentSigner): Promise<Record<string, Kept>> {
  const names = Object.keys(changed).sort();
  const hashes = names.map((n) => settingHash(n, changed[n]!));
  if (names.length > MOST_BATCH || hashes.some((h) => h === null)) throw new HttpError(400, 'Too many settings changed at once, or one that cannot be signed');
  const list = hashes as string[];
  let got: { key: string; signature: string };
  try {
    got = await present.sign((key) => saidMessage(key, list), 'Change your settings, for your computers too');
  } catch {
    throw new HttpError(403, NOT_CONFIRMED);
  }
  if (!present.keys.includes(got.key) || !crypto.verify(saidMessage(got.key, list), Buffer.from(got.signature, 'hex'), Buffer.from(got.key, 'hex'))) throw new HttpError(403, NOT_CONFIRMED);
  return Object.fromEntries(names.map((n) => [n, { ...changed[n]!, by: got.key, sig: got.signature, ...(list.length > 1 ? { batch: list } : {}) }]));
}
