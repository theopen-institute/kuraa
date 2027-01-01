// Your settings' workspace (decision 0205): a workspace of your own, one member, you, beside your identity
// (~/.kuraa/you/), opened by the hub of the computer you run Kuraa on and shown on no list. It is a workspace like
// any other to the peer layer: founded with you as its owner, so your other computers are let in by your vouch, and
// kept in step among them as any workspace is. Its one file is you.ts's.
//
// One process on a computer holds it (a lock beside it): the desktop app and `pnpm host` both keep it, so whichever
// starts first does, and the other reads it as that one keeps it (0582), until it can take it. `pnpm dev` only ever
// reads it (`readOnly`): its branch's code changes nothing your other computers take.
import { HeldWrites, WriteCounter } from './selfWrites.js';
import { bringThemes, readThemeFont, readThemes, removeTheme, saveTheme, type YourTheme } from './your-themes.js';
import { unwatchFile, watchFile } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { randomBytes } from './base/crypto.js';
import { createTextType } from '@kuraa-writer/text-type';
import type { DocumentType, FormatType } from '@kuraa-writer/kernel';
import { HttpError } from './base/errors.js';
import { lockForProcess } from './processLock.js';
import { readIfThere, writeAtomic, isThereFollowing } from './base/files.js';
import { writePrivate } from './base/keys.js';
import { repositoryAt } from './repositoryAt.js';
import type { CloseOptions } from './host.js';
import type { HostTimings } from './host-ports.js';
import type { Device } from './device.js';
import { copyFromDevice, deviceFor, isHexKey, portableFrom, type PastVersionsSetting, type PeerOptions, type Peers, type PersonKeys, personOf, type YouSource } from './peers/index.js';
import { startHost, type KeptHost } from './host-start.js';
import type { Turn } from './base/serial.js';
import { keyId, readSealKey, sealKeys } from './sealing.js';
import type { YouStep } from '@kuraa-writer/core-routes';
import { sealedEntryOf, settingKind, type Kept, changeBackups, changeKeys, changeSealed, changeServers, changeSettingsAllSigned, changeSettingsSigned, changeWorkspaces, changeYou, dismissChange, withLater, entriesText, fillYou, mergeYouFile, readBackups, readDismissed, readEntries, readKeys, readSealed, readServerEntries, readServers, readSettingsAllSigned, readWorkspaces, readYou, stepYou, YOU_FILE, youReadable, type BackupChange, type KeysChange, type SealedEntry, type ServerWrite, type SignEntry, type StoredBackup, type StoredKeys, type YouSettings } from './you.js';
import type { KeyPair } from './base/keys.js';
import { keepSignedSince, readSignedSince, signedSinceMessage, signer, sinceOf, storeSince, type Said } from './settingsSigned.js';
import { allSignedMessage, allSinceOf, changedFile, keepTaken, readTaken, signKept, storeAllSince, take, takenFile, takenText, type Judge } from './settingsTaken.js';
import { signHex, type SigningKey } from './signer.js';
import { clearReadStates, readStatesSaid, saveReadState, type ReadKeys } from './readCarried.js';
import type { ReadEntries } from './notificationList.js';
import { carrySettings } from './carries/index.js';
import type { SettingsStore } from './carries/carry.js';

/**
 * A setting signed again by this computer (0673, 0830): a sealed one unopened, its sealed text signed with its name and
 * date as 0661 signs it; any other as signKept signs it.
 */
function signedHere(name: string, k: Kept, s: { sign: SignEntry; signing: SigningKey }): Kept {
  if (settingKind(name) !== 'sealed') return signKept(name, k, s.signing);
  const e = sealedEntryOf(name, k);
  return e ? { value: { sealed: e.sealed, ...s.sign(name, e.sealed, k.at) }, at: k.at } : k;
}

/** The store's one file, as a type of its own, known only to the store's host: merged by setting (you.ts). */
export const youType: DocumentType = {
  ...createTextType({ id: 'kuraa-you', label: 'Your settings', files: [{ names: [YOU_FILE] }], priority: 100, version: 1 }),
  match: (path) => path === YOU_FILE,
  merge: (base, a, b) => mergeYouFile(base, a, b),
};

export { forServerDevice } from './you-source.js';
export type { YouSource } from './peers/index.js';

/** Said where your settings are not kept by this host: the page keeps them, as before 0205. */
const NOT_KEPT = 'Your settings are not kept by this host';
/** Kept here, and not to be read now (1090): never said as none, which a page would take for no settings of yours. */
const NOT_OPEN = 'Your settings are not open yet';
/** How long one who asks for your settings waits for them to open (whenOpened). */
const OPENING_MOST_MS = 20_000;
/** Why a change is refused where your settings are only read (0582). */
const READ_ONLY = 'Another Kuraa on this computer has your settings. Change them there.';
const DEV_READ_ONLY = 'pnpm dev only reads your settings: change them in the Kuraa app';
/** How often a file read here, as another process keeps it, is looked at for a change. */
const READ_POLL_MS = 2_000;
/** The git config naming whose store this is: an identity replaced by another's leaves it for the new one's. */
const OWNER_KEY = 'kuraa.youperson';
/** The longest pause between two tries at taking your store from another device of yours (1018). */
const TAKE_AGAIN_MOST_MS = 15 * 60_000;
/** How many other devices of yours, of those the store's records were passed on by, are asked for it beside the one that vouched. */
const ALSO_MOST = 8;

export interface YouKeeperOptions {
  /** The store's folder (~/.kuraa/you). */
  dir: string;
  /** Whose settings these are: their keys (PersonKeys, 0719), the hub's. */
  keys: PersonKeys;
  /** The peer options of the hub, as for any of its workspaces (its person, signing key, network). */
  peers: () => PeerOptions;
  /** The formats the hub's workspaces have: the store's host has them too, and youType. */
  types: FormatType[];
  /** The device's own state (device.ts, 0831 R7): the hub's, given its host. Default: the process's. */
  device?: Device;
  /** The device's setting for past versions (0756): the hub's, given its host and a copy taken. Default: kept. */
  pastVersions?: PastVersionsSetting;
  timings?: Partial<HostTimings>;
  log: (m: string) => void;
  /** How often to try again for the lock another process holds, and for a store still to be taken (1018). Default a minute. */
  retryMs?: number;
  /** How long one try at taking the store from another device of yours looks for it. Default copyFromDevice's (two minutes). */
  copyMs?: number;
  /** Your settings changed: here, or merged from another computer of yours (the hub tells its pages). */
  changed?: () => void;
  /**
   * The store moved: a change here, or a merge of another computer's, whatever it changed (your settings, or a file
   * beside them: what you made of your notifications, 1113 §3).
   */
  moved?: () => void;
  /**
   * Kept by a server device (0384): never founded there. Joined from a computer of its person's, where their approval
   * brought the store (`source`). Never handed on (no source for another), and never with the key what is shared among
   * your computers is sealed with (0206). A change from a page here is signed by the server device's own
   * signing key (`signing`), as a device of yours (0702), so your computers take it.
   */
  serverDevice?: { source: () => Promise<YouSource | null>; signing?: () => Promise<KeyPair> };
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
    signing: () => Promise<SigningKey>;
    mine: () => Promise<Set<string> | null>;
    person: string;
    /** Every setting taken only where a key of yours signed it (0673): the keys known here surely not yours now (held by a server, cut, revoked). */
    cut?: () => Promise<Set<string>>;
    /** The keys a recovery on this computer let go of, a while after it (0830: settingsTaken.ts, Judge.leftBehind). */
    leftBehind?: () => Promise<Set<string>>;
    /** Syncing being started again on this device (signed in again), while whose keys are yours is not known here (1110). */
    startingAgain?: () => Promise<void> | null;
  };
}

/**
 * A store being taken from another device of yours (1018), kept beside it (`you.taking.json`) from before the copy
 * begins until it is in and filled: whose it is, where it comes from (as a server device keeps its own, you-source.ts:
 * never the key what you share is sealed with, nor an address on the other device's loopback), the store that was here,
 * put aside (null: none), and whether the copy is whole. While it is there nothing founds a store here.
 */
interface Taking {
  person: string;
  source: YouSource;
  aside: string | null;
  copied?: boolean;
}

/** Where what a device is handed with its vouch is kept, beside its settings' folder `dir` (1040: YouKeeper.handed). */
const handedFileOf = (dir: string): string => `${dir}.handed.json`;

/**
 * Where your settings are, as this device is handed it with `person`'s vouch, kept beside their folder before the
 * device answers (1040), by a hub whose keeper is not open yet too (an answer left from before it stopped).
 */
export async function keepHandedYou(dir: string, src: YouSource, person: string): Promise<void> {
  await writePrivate(handedFileOf(dir), JSON.stringify({ person, source: { workspace: src.workspace, from: { key: src.from.key, name: src.from.name } } }));
}

/** That note taken back (keepHandedYou): the answer it came with was not kept. */
export async function dropHandedYou(dir: string): Promise<void> {
  await rm(handedFileOf(dir), { force: true });
}

export class YouKeeper {
  private running: KeptHost | null = null;
  /** A store is still to be taken from another device of yours (Taking), as far as this process has seen. */
  private awaited = false;
  /** Filling in what was put aside (fillIn), one run at a time; and those whose failure was said in the log. */
  private filling: Promise<void> | null = null;
  private readonly unfilled = new Set<string>();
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
  /** How many tries at taking the store have failed in a row, and when the next may begin (takeAgain). */
  private failed = 0;
  private notBefore = 0;
  /**
   * What your settings commit by themselves (0745): which workspaces your computers hold (a thousand commits a minute
   * once, 0737's day), what your computers write signed, a new key asked for; held back past the most in an hour.
   */
  readonly held = new HeldWrites((m) => this.o.log(`[${this.logAs}] ${m}`));
  /**
   * Whose settings a line of the log is about (0747): with several people on one computer, each person's lines said
   * apart, by their folder (~/.kuraa/people/<folder>/you), as "your settings" alone could be anyone's.
   */
  private get logAs(): string {
    return settingsLogTag(this.o.dir);
  }
  private readonly byItself = new WriteCounter(this.held, 'your settings');
  /** The file as last read, to tell a change; and what stops watching the store's refs. */
  private lastText = '';
  private unwatch: (() => void) | null = null;
  /** The last opening failed (1090): your settings are kept here, and cannot be read now. */
  private notOpened = false;
  /** Read here, as another process keeps it (0582): what stops watching its file. */
  private reading: (() => void) | null = null;

  constructor(private readonly o: YouKeeperOptions) {}

  /**
   * The store's text, to change and write whole: none where there is no file; a file that cannot be read now, or read
   * as your settings, refuses the change (0809), never taken for none and written over.
   */
  private async textToChange(file: string): Promise<string> {
    const text = await readIfThere(file);
    if (text === null) return '';
    if (!youReadable(text)) throw new Error(`Your settings file (${YOU_FILE}) can’t be read, so it was not changed.`);
    return text;
  }

  /**
   * The store's file written and committed. Not written where nothing may be committed (git in the middle of an
   * operation, or a copy still waiting for its history, 0846): written and not committed, it would stand in the way of
   * that history as it comes, its checkout refused for good.
   */
  private async commitFile(r: KeptHost, turn: Turn, text: string, message: string): Promise<void> {
    await r.host.requireWritable();
    await writeAtomic(join(this.o.dir, YOU_FILE), text);
    await r.host.commitPaths(turn, [YOU_FILE], message);
  }

  private fileText(): Promise<string> {
    return readIfThere(join(this.o.dir, YOU_FILE)).then((t) => t ?? '');
  }

  /** After the store's refs moved (a change here, or a merge of another computer's): said, if the file changed. */
  private async refsMoved(): Promise<void> {
    // What was put aside and could not be filled in yet: a copy's history may be here now.
    void this.fillIn();
    this.o.moved?.();
    const text = await this.fileText();
    if (text === this.lastText) return;
    this.lastText = text;
    this.o.changed?.();
    this.carry();
  }

  /**
   * Your settings' carries (0754), as they open here, as they change, and as your settings key reaches this computer (the
   * hub's, SettingsKeys `changed`: a carry that reads what is sealed waits for it): each asks its own whether it is needed.
   */
  carry(): void {
    const r = this.running;
    if (!r || this.closed) return;
    void carrySettings({ dir: this.o.dir, host: r.host, log: (m) => this.o.log(`[${this.logAs}] ${m}`), server: false, store: this.toCarry(r) });
  }

  /** Your settings as a carry reads and changes them (SettingsStore). */
  private toCarry(r: KeptHost): SettingsStore {
    return {
      file: () => this.fileText(),
      taken: async () => (await this.judged()).text,
      keys: async () => {
        if (this.o.serverDevice) return null;
        const now = await readSealKey(this.o.keys.file);
        if (!now || readKeys(await this.fileText()).current?.id !== keyId(now)) return null;
        return [now, ...(await sealKeys(this.o.keys.file)).filter((k) => !k.equals(now))];
      },
      set: async (settings, message) => {
        await this.write(r, (before) => withLater(before, settings), message, { overFile: true });
      },
    };
  }

  private get lockFile(): string {
    return `${this.o.dir}.lock`;
  }

  private get takingFile(): string {
    return `${this.o.dir}.taking.json`;
  }

  /**
   * What this device was handed as it was vouched for (1040): where your settings are, kept on the disk before it
   * answers (`you.handed.json`), so that a device stopped between the answer and the taking takes them at its next
   * start, and founds none of its own meanwhile. Gone once the taking has its own note (Taking), or needs none.
   */
  private get handedFile(): string {
    return handedFileOf(this.o.dir);
  }

  /** Keep what this device is handed (handedFile) for `person`, the identity that vouched for it. */
  async handed(src: YouSource, person: string): Promise<void> {
    if (!this.o.readOnly) await keepHandedYou(this.o.dir, src, person);
  }

  /** That note taken back: the answer it came with was not kept. */
  async unhanded(): Promise<void> {
    if (!this.o.readOnly) await dropHandedYou(this.o.dir);
  }

  /**
   * What was handed and not yet taken (handedFile), taken now: into the store here where there is one (opened first,
   * joinNow), else awaited with none founded. Whether a store is awaited. One for another identity is dropped.
   */
  private async takeHanded(): Promise<boolean> {
    const text = await readIfThere(this.handedFile);
    if (text === null || this.o.serverDevice || this.o.readOnly || this.closed) return false;
    let h: { person?: unknown; source?: YouSource } | null = null;
    try {
      h = JSON.parse(text) as { person?: unknown; source?: YouSource } | null;
    } catch {
      // Not read: as none.
    }
    const person = await this.person();
    if (!person) return false;
    const src = h?.source;
    if (!h || !src || h.person !== person.id || typeof src.workspace?.id !== 'string' || typeof src.from?.key !== 'string') {
      await rm(this.handedFile, { force: true });
      return false;
    }
    const awaited = !this.made;
    if (awaited) this.awaited = true;
    this.o.log('your settings: handed to this device before it last stopped, taken now');
    void this.joinNext(src).catch((e: Error) => this.o.log(`your settings: ${e.message}`));
    return awaited;
  }

  /** The store still to be taken here (Taking), or null: none, or a file that says none. */
  private async taking(): Promise<Taking | null> {
    const text = await readIfThere(this.takingFile);
    if (text === null) return null;
    try {
      const v = JSON.parse(text) as Partial<Taking> | null;
      if (v && typeof v.person === 'string' && typeof v.source?.workspace?.id === 'string' && typeof v.source.from?.key === 'string') {
        return { person: v.person, source: v.source, aside: typeof v.aside === 'string' ? v.aside : null, ...(v.copied === true ? { copied: true } : {}) };
      }
    } catch {
      // Not read: as none.
    }
    return null;
  }

  /**
   * A store still to be taken from another device of yours (1018: the first try did not reach it, or the app stopped
   * meanwhile) taken again, in the background, and none founded here meanwhile: whether there is one. One meant for an
   * identity this device no longer has is given up, what was put aside for it put back.
   */
  private async takeAgain(): Promise<boolean> {
    if (this.o.serverDevice || this.o.readOnly || this.closed || this.running) return false;
    if (this.joining) return true;
    const t = await this.taking();
    this.awaited = !!t;
    if (!t) return this.takeHanded();
    const person = await this.person();
    if (!person) return false;
    // Kept by another process here: it takes it.
    if (!(await this.lock())) return true;
    if (person.id !== t.person) {
      await this.putBack(t);
      await rm(this.takingFile, { force: true });
      this.awaited = false;
      return false;
    }
    // Not yet, after tries that failed (joinNow): still awaited, and none founded.
    if (Date.now() < this.notBefore) return true;
    void this.joinNext(t.source).catch((e: Error) => this.o.log(`your settings: ${e.message}`));
    return true;
  }

  /** The store's host, while it is open here. */
  get host(): KeptHost | null {
    return this.running;
  }

  /** Whether your settings can be read here: kept here, or read as another process here keeps them (0582). */
  get readable(): boolean {
    return !!this.running || !!this.reading;
  }

  /**
   * Waits for your settings where they are being opened now, as Kuraa starts (1090): whether they can be read here, are
   * awaited from another device of yours (1018), or are not kept here. Kept here and still not to be read (longer than `ms`, or their opening failed): refused, to be asked again, never said as
   * kept nowhere.
   */
  async whenOpened(ms = OPENING_MOST_MS): Promise<'open' | 'awaited' | 'none'> {
    if (this.readable) return 'open';
    if (this.arriving) return 'awaited';
    let timer: NodeJS.Timeout | undefined;
    const late = await Promise.race([this.opening.then(() => false), new Promise<boolean>((r) => (timer = setTimeout(() => r(true), ms)))]);
    clearTimeout(timer);
    if (this.readable) return 'open';
    if (this.arriving) return 'awaited';
    if (late || this.notOpened) throw new HttpError(503, NOT_OPEN);
    return 'none';
  }

  /**
   * Whether whose keys are yours is known here (1110). It is read of the workspaces' syncing, your settings' store's
   * first: while that starts again, only this computer's own is, and your settings would be read, and changed, without
   * what your other devices set in them.
   */
  private get keysHere(): boolean {
    return !this.o.said || (!this.o.said.startingAgain?.() && (!this.running || !!this.running.host.peers));
  }

  /** Waits until they are (keysHere), outside the store's turn, which syncing may need as it starts; refused as not open yet where it takes long. */
  private async keysKnown(ms = OPENING_MOST_MS): Promise<void> {
    const again = this.o.said?.startingAgain?.();
    if (again) {
      let timer: NodeJS.Timeout | undefined;
      await Promise.race([again.catch(() => undefined), new Promise((r) => (timer = setTimeout(r, ms)))]);
      clearTimeout(timer);
    }
    if (!this.keysHere) throw new HttpError(503, NOT_OPEN);
  }

  /** Read here, not kept (0582): every change refused, the keeper's to make. */
  get readOnly(): boolean {
    return !this.running && !!this.reading;
  }

  /** Why they are not read, or a change is refused, here: kept here and shut just now is not kept nowhere (1093). */
  notKept(): HttpError {
    if (this.readOnly) return new HttpError(409, this.o.readOnly ? DEV_READ_ONLY : READ_ONLY);
    return this.made ? new HttpError(503, NOT_OPEN) : new HttpError(404, NOT_KEPT);
  }

  /** Open it, if there is a person to keep it for and no other process here keeps it; again now and then until then. */
  start(): Promise<void> {
    this.retry ??= setInterval(() => {
      if (this.running) void this.fillIn();
      else if (!this.joining) void this.open().catch((e: Error) => this.o.log(`your settings: ${e.message}`));
    }, this.o.retryMs ?? 60_000);
    this.retry.unref?.();
    return this.open();
  }

  /**
   * Open the store (founding it the first time), unless open, or another process here keeps it. On a server device (0384): open
   * only one made; one not made yet taken from a computer of its person's where their approval brought it.
   */
  open(): Promise<void> {
    if (this.o.serverDevice && !this.made) {
      const next = this.o.serverDevice.source().then((src) => {
        if (src && !this.joining && !this.running) void this.join(src).catch((e: Error) => this.o.log(`your settings: ${e.message}`));
      });
      // Asked meanwhile whether they are here (whenOpened): told once it is known where they are to come from.
      this.opening = next.then(() => void (this.notOpened = false), () => void (this.notOpened = true));
      return next;
    }
    // A store still to be taken from another device of yours is taken, and none founded meanwhile (1018).
    const next = this.opening.then(async () => {
      if (!(await this.takeAgain())) await this.openNow();
    });
    this.opening = next.then(() => void (this.notOpened = false), () => void (this.notOpened = true));
    return next;
  }

  private async person(): Promise<{ id: string } | null> {
    const peers = this.o.peers();
    // A server device approved from its person's computer, or their browser (0170, 0174): theirs, by their identity's word.
    if (peers.vouched) return { id: peers.vouched.id };
    return personOf(peers, this.o.keys);
  }

  /** Whether the store is here (made, or taken from another computer of yours). */
  private get made(): boolean {
    return isThereFollowing(join(this.o.dir, '.git'));
  }

  private async openNow(joined?: Awaited<ReturnType<typeof copyFromDevice>>['node']): Promise<void> {
    if (this.closed || this.running) return;
    // A server device founds none, and opens one taken from its person's computer.
    if (this.o.serverDevice && !joined && !this.made) return;
    const person = await this.person();
    if (!person) return;
    // Kept by another process here, or never by this one (pnpm dev): read as that one keeps it (0582).
    if (this.o.readOnly || !(await this.lock())) return this.readNow(person);
    this.stopReading();
    // A store of another identity (this computer's was replaced): put aside, what it had filled into the new one.
    if (isThereFollowing(join(this.o.dir, '.git'))) {
      const owner = (await repositoryAt(this.o.dir).setting(OWNER_KEY)) ?? '';
      if (owner && owner !== person.id) {
        const aside = this.asideNow();
        await this.toFill(aside);
        await rename(this.o.dir, aside);
      }
    }
    const peers = this.o.peers();
    await mkdir(this.o.dir, { recursive: true });
    this.running = await startHost({
      dir: this.o.dir, init: true, label: 'Your settings', types: [...this.o.types, youType], keys: this.o.keys,
      // Nothing reaches it but this process: no access code given anyone, and no port (0497).
      token: randomBytes(24).toString('hex'), listens: false,
      // Founded sealed, as every workspace is (0830): your servers carry it so, and read none of it.
      peers: joined ? { ...peers, node: joined } : peers,
      ...(this.o.timings ? { timings: this.o.timings } : {}),
      ...(this.o.device ? { device: this.o.device } : {}),
      ...(this.o.pastVersions ? { pastVersions: this.o.pastVersions } : {}),
      log: (m) => this.o.log(`[${this.logAs}] ${m}`),
      // What carries your settings to how this version has it (0754: their store waiting since the 0.29 releases among
      // them), run where their peer layer starts (1000 R8), and again as they change (refsMoved).
      carries: 'settings',
    });
    await this.running.host.git.setSetting(OWNER_KEY, person.id).catch(() => undefined);
    this.lastText = await this.fileText();
    this.unwatch = this.running.host.onRefsChanged(() => void this.refsMoved().catch(() => undefined));
    // Opened (again): pages told that they were not open yet (whenOpened), or had none here, ask again.
    this.o.changed?.();
    await this.fillIn();
    this.carry();
  }

  /**
   * Read the store as another process here keeps it (0582): its file watched, your pages told as it changes. Not where
   * none is made yet, nor another identity's (this computer's was replaced: the keeper makes the new one's), nor on a server device.
   */
  private async readNow(person: { id: string }): Promise<void> {
    const owner = this.made && !this.o.serverDevice ? ((await repositoryAt(this.o.dir).setting(OWNER_KEY).catch(() => null)) ?? '') : null;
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

  /** Where the store goes, put aside now. */
  private asideNow(): string {
    return `${this.o.dir}.replaced-${Date.now()}`;
  }

  /** Move the store aside (`you.replaced-<time>`), for what it had to fill the next one; where it went. */
  private async putAside(): Promise<string> {
    const aside = this.asideNow();
    await rename(this.o.dir, aside);
    return aside;
  }

  /**
   * The stores put aside whose settings, themes and backups are still to be filled into the one here, by their folders
   * (`you.filling.json`, 1110): kept until each is, as a copy still waiting for its history takes nothing (0846), and
   * Kuraa may stop first.
   */
  private get fillingFile(): string {
    return `${this.o.dir}.filling.json`;
  }

  private async stillToFill(): Promise<string[]> {
    const text = await readIfThere(this.fillingFile);
    try {
      const v = text === null ? [] : (JSON.parse(text) as unknown);
      return Array.isArray(v) ? v.filter((d): d is string => typeof d === 'string') : [];
    } catch {
      return [];
    }
  }

  private async toFill(aside: string): Promise<void> {
    await writePrivate(this.fillingFile, JSON.stringify([...new Set([...(await this.stillToFill()), aside])]));
  }

  /**
   * What was put aside filled into the store open here (fillingFile), as it opens, as it changes and now and then, until
   * it is. The folders themselves stay.
   */
  private fillIn(): Promise<void> {
    return (this.filling ??= (async () => {
      for (const aside of await this.stillToFill()) {
        const r = this.running;
        if (!r || this.closed) return;
        try {
          if (isThereFollowing(aside)) {
            await r.host.requireWritable();
            await this.fillFrom(aside, { backups: true });
            await bringThemes(r.host, aside, 'the settings put aside here', (m) => this.o.log(m));
          }
        } catch (e) {
          if (!this.unfilled.has(aside)) this.o.log(`your settings: what was here is not filled in yet: ${(e as Error).message}`);
          this.unfilled.add(aside);
          continue;
        }
        const left = (await this.stillToFill()).filter((d) => d !== aside);
        if (left.length) await writePrivate(this.fillingFile, JSON.stringify(left));
        else await rm(this.fillingFile, { force: true });
        this.o.changed?.();
      }
    })().catch((e: Error) => this.o.log(`your settings: ${e.message}`)).finally(() => (this.filling = null)));
  }

  /**
   * The store's place cleared, once one was awaited in it, the one way (1089); where the store that was here before is,
   * null where there was none. One named to be put aside and not yet moved is moved now. A store opened here since (one a
   * version of before made) is put aside too, never removed (the review of 1018, 24 December), and so is one whose settings
   * cannot be read. Only a copy cut short, never opened, is removed: the device it came from has it.
   */
  private async clearPlace(t: Taking): Promise<string | null> {
    if (t.aside && !t.copied && !isThereFollowing(t.aside) && isThereFollowing(this.o.dir)) await rename(this.o.dir, t.aside);
    const opened = this.made && (await repositoryAt(this.o.dir).setting(OWNER_KEY).catch(() => 'not read'));
    const kept = opened ? await this.putAside() : null;
    if (!opened) await rm(this.o.dir, { recursive: true, force: true });
    const was = t.aside && isThereFollowing(t.aside) ? t.aside : kept;
    if (kept && kept !== was) await this.toFill(kept);
    return was;
  }

  /** The store that was here before one was awaited, in its place again. */
  private async putBack(t: Taking): Promise<void> {
    const back = await this.clearPlace(t);
    if (back) await rename(back, this.o.dir);
  }

  /**
   * What another store had (one put aside, or a lost identity's, 0752), filled into this one where it has nothing yet
   * (fillYou); as set when the last of it was, so that what was changed since, and comes later, is the later word (1093).
   * How many settings it had to give. Refused where the store takes nothing now: to be asked again. `backups`: your
   * backups there too.
   */
  async fillFrom(aside: string, o: { backups?: boolean } = {}): Promise<number> {
    const r = this.running;
    if (!r) throw this.notKept();
    const had = (await readIfThere(join(aside, YOU_FILE))) ?? '';
    await this.write(r, (file) => fillYou(file, had, o), 'Fill in your settings', { fill: true });
    return Object.keys(readYou(had)).length;
  }

  /** Your settings, or null where this host does not keep them. */
  async read(): Promise<YouSettings | null> {
    if (!this.readable) return null;
    return readYou((await this.judged()).text);
  }

  /**
   * Change some of your settings (with `fill`, only those not set yet), committed at once; what they are now. Given as
   * its steps, made over what is kept here (1093); `at`: made then, not now.
   */
  async change(change: Partial<Record<keyof YouSettings, unknown>> | YouStep[], o: { fill?: boolean; at?: number } = {}): Promise<YouSettings> {
    const r = this.running;
    if (!r) throw this.notKept();
    const at = Math.min(o.at ?? Infinity, Date.now());
    const changed = (before: string) => (Array.isArray(change) ? stepYou(before, change, at, o.at !== undefined) : changeYou(before, change, at, { fill: o.fill === true }));
    await this.write(r, changed, 'Change your settings', { fill: o.fill === true });
    return readYou((await this.judged()).text);
  }

  /**
   * A change written into your store and committed at once, where it changes anything: worked out in the store's turn, so
   * that two at once both stand, over what this device takes of the store and so shows (1110), and each setting it
   * changes signed by this computer (0673); on a server device, those a page of its person's may ask for by its own key,
   * a device of yours too (0702). `overFile`: over all the file has, taken here or not, for what is only added where the
   * file has none as late (what was put aside filled in, a carry). Whether it changed anything.
   */
  private async write(r: KeptHost, fn: (before: string) => string, message: string, o: { byItself?: string; overFile?: boolean; fill?: boolean } = {}): Promise<boolean> {
    await this.keysKnown();
    return r.host.serial(async (turn) => {
      const before = await this.textToChange(join(this.o.dir, YOU_FILE));
      const signed = !!this.o.serverDevice && !!readSettingsAllSigned(before);
      // Nothing filled in on a server device where your computers sign every setting: theirs are the ones.
      if (o.fill && signed) return false;
      const s = this.o.serverDevice ? null : await this.saying();
      const over = s && !o.overFile && !o.fill ? takenText(before, await this.tookHere(), s.judge) : before;
      const change = fn(over);
      const own = this.o.serverDevice && change !== over ? await this.o.serverDevice.signing?.() : null;
      if (signed && !own && change !== over) this.o.log('your settings: changed here unsigned, as this server device has no key to sign with: your computers will not take it');
      const after = changedFile(before, over, change, (name, k) => (s ? signedHere(name, k, s) : own && settingKind(name) === 'said' ? signKept(name, k, own) : k));
      if (after === before) return false;
      if (o.byItself) this.byItself.count(o.byItself);
      await this.commitFile(r, turn, after, message);
      return true;
    });
  }

  /** What this computer kept of the store as it took it (settings-taken.json); none without your identity here. */
  private async tookHere(): Promise<Record<string, Kept>> {
    const owner = this.o.said ? (await this.person())?.id : undefined;
    return owner ? readTaken(owner, this.o.said!.person) : {};
  }

  /** Who signs here and whose keys are yours (0661, 0673), and how this computer signs; null where nothing is said here. */
  private async saying(): Promise<{ said: Said; judge: Judge; sign: SignEntry; signing: SigningKey } | null> {
    const o = this.o.said;
    if (!o) return null;
    const signing = await o.signing();
    const said = { me: signing.publicKey.toString('hex'), mine: await o.mine() };
    const judge = { ...said, gone: (await o.cut?.()) ?? null, leftBehind: (await o.leftBehind?.()) ?? null };
    // Started again while they were read: what was read may be this computer's key alone.
    if (!this.keysHere) throw new HttpError(503, NOT_OPEN);
    return { said, judge, sign: signer(signing), signing };
  }

  /**
   * Your store as this computer takes it (0673): only what a key of yours said, the later of it and what this computer
   * kept of it (`text`). Where nothing is said here (a server device), the store as it is.
   */
  private async judged(): Promise<{ text: string }> {
    const kept = await readIfThere(join(this.o.dir, YOU_FILE)).then((t) => t ?? '');
    await this.keysKnown();
    const s = await this.saying();
    return { text: s ? entriesText(take(kept, await this.tookHere(), s.judge).entries) : kept };
  }

  /**
   * The credentials sealed in your store, and those you allow to travel (0206); null where this host does not keep it.
   * Only those a computer of yours said (0661): one not, neither there nor taken out.
   */
  async sealed(): Promise<ReturnType<typeof readSealed> | null> {
    // A server device opens nothing sealed (0384, 0206): none is given it, and the key here would be the server's.
    if (!this.running || this.o.serverDevice) return null;
    return readSealed((await this.judged()).text);
  }

  /** Credentials sealed into your store or taken out of it, and travel allowed (0206), committed at once; signed (0661). */
  async changeSealed(change: Parameters<typeof changeSealed>[1]): Promise<void> {
    const r = this.running;
    if (!r || this.o.serverDevice) throw this.notKept();
    await this.write(r, (before) => changeSealed(before, change, Date.now()), 'Change which credentials your computers share');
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
    // On a server device, what it says of the workspaces it holds (0583), as it is: taken by your computers as a server device's word (0673).
    await this.write(r, (before) => changeWorkspaces(before, change, Date.now()), 'Change which workspaces your computers know of', { byItself: 'workspaces' });
  }

  /**
   * The servers paired with you (0442) and their fields (1000 R5), sealed, by name, null where taken away; null where this
   * host does not keep your settings. Only those a computer of yours said (0661).
   */
  async servers(): Promise<Record<string, SealedEntry> | null> {
    if (!this.running || this.o.serverDevice) return null;
    return readServerEntries((await this.judged()).text);
  }

  /**
   * What this computer writes in your store said by your computers (0661, 0673), as your settings are read: the times
   * your computers sign from kept here (the earliest seen) and said in the store where it says none as early (a server
   * device fills in nothing where they sign every setting); and what this computer takes of the store kept here, put back
   * where the store lacks it or has an older one, and signed again where a key of yours since removed signed it
   * (settingsTaken.ts).
   */
  async signAgain(): Promise<void> {
    const r = this.running;
    if (!r || this.o.serverDevice || !this.o.said) return;
    const s = await this.saying();
    if (!s) return;
    const person = this.o.said.person;
    const owner = (await this.person())?.id;
    if (!owner) return;
    await r.host.serial(async (turn) => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await this.textToChange(file);
      const now = Date.now();
      const sign = (m: Buffer) => signHex('device', s.signing, m);
      const [keptSince, keptAll] = [await readSignedSince(person), await readSignedSince(person, 'all')];
      const [there, thereAll] = [storeSince(before, s.said), storeAllSince(before, s.said)];
      const since = await keepSignedSince(sinceOf(before, s.said, keptSince) ?? now, person);
      const all = await keepSignedSince(allSinceOf(before, s.said, keptAll) ?? now, person, 'all');
      let after = before;
      if (there === null || there > since) after = changeSettingsSigned(after, { since, by: s.said.me, sig: sign(signedSinceMessage(s.said.me, since)) }, now);
      if (thereAll === null || thereAll > all) after = changeSettingsAllSigned(after, { since: all, by: s.said.me, sig: sign(allSignedMessage(s.said.me, all)) }, now);
      // What this computer takes, kept here; what it kept put back.
      const t = take(after, await readTaken(owner, person), s.judge);
      if (Object.keys(t.back).length) {
        const e = readEntries(after);
        for (const [name, k] of Object.entries(t.back)) {
          const v = t.signs.has(name) ? signedHere(name, k, s) : k;
          e[name] = v;
          t.kept[name] = v;
        }
        after = entriesText(e);
      }
      await keepTaken(t.kept, owner, person);
      if (after === before) return;
      this.byItself.count('signing');
      await this.commitFile(r, turn, after, 'Sign what your computers write in your settings');
    });
  }

  /**
   * What a server device may know of what is sealed in your store (0539): which credentials your computers share, by name, and
   * which servers you are paired with, by key; never what any holds. Its server can read as much in the store itself.
   */
  async seen(): Promise<{ credentials: string[]; servers: string[] } | null> {
    if (!this.running) return null;
    const text = await readIfThere(join(this.o.dir, YOU_FILE)).then((t) => t ?? '');
    return { credentials: Object.keys(readSealed(text).sealed), servers: readServers(text) };
  }

  /** The settings key's entries (0454): which is sealed with now, each computer's box key, the key sealed to each. */
  async keys(): Promise<StoredKeys | null> {
    if (!this.running || this.o.serverDevice) return null;
    return readKeys(await readIfThere(join(this.o.dir, YOU_FILE)).then((t) => t ?? ''));
  }

  /** The settings key's entries changed (0454), committed at once. */
  async changeKeys(change: KeysChange): Promise<void> {
    const r = this.running;
    if (!r || this.o.serverDevice) throw this.notKept();
    await r.host.serial(async (turn) => {
      const file = join(this.o.dir, YOU_FILE);
      const before = await this.textToChange(file);
      const after = changeKeys(before, change, Date.now());
      if (after === before) return;
      await this.commitFile(r, turn, after, 'Change the key your computers seal your settings with');
    });
  }

  /** Servers sealed (added, or changed) or removed (null) in your store (0442), committed at once. */
  async changeServers(change: Record<string, ServerWrite>): Promise<void> {
    await this.changeServersBy(() => change);
  }

  /**
   * Your servers changed as `fn` says of them as they are now (1000 R5), read and written in one turn of the store's, so
   * that what is written follows from what is there (which pairing a field is of, whether it says so already). `fn` is
   * given them as `servers` gives them (only what a computer of yours said), and gives what to seal or take away.
   */
  async changeServersBy(fn: (servers: Record<string, SealedEntry>) => Record<string, ServerWrite>): Promise<void> {
    const r = this.running;
    if (!r || this.o.serverDevice) throw this.notKept();
    await this.write(r, (before) => changeServers(before, fn(readServerEntries(before)), Date.now()), 'Change which servers your computers know of');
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

  /**
   * What your devices say you made of your notifications (1113 §3), each as a key of yours signed it, opened with
   * your settings keys (`keys`); null where your settings cannot be read here now, or nothing is signed here (a
   * server device's: its person's computers say, and it has no settings key).
   */
  async readStates(keys: readonly Buffer[]): Promise<ReadEntries[] | null> {
    if (!this.readable || this.o.serverDevice) return null;
    const s = await this.saying().catch(() => null);
    return s ? readStatesSaid(this.o.dir, s.judge, keys) : null;
  }

  /**
   * What you made of your notifications on this device (1113 §3) written into your store, sealed with your settings
   * key and signed by this device: false where it cannot be now.
   */
  async saveReadState(read: ReadEntries, keys: ReadKeys): Promise<boolean> {
    const r = this.running;
    if (!r || this.o.serverDevice || this.o.readOnly) return false;
    const s = await this.saying().catch(() => null);
    if (!s) return false;
    await saveReadState(r.host, read, s.signing, Date.now(), keys);
    await clearReadStates(r.host, s.judge, Date.now());
    return true;
  }

  async backups(): Promise<StoredBackup[] | null> {
    if (!this.readable) return null;
    return readBackups((await this.judged()).text);
  }

  /** Personal backups added, changed or removed (0422), committed at once; your other computers told as they take it. */
  async changeBackups(change: readonly BackupChange[], message = 'Change your backups'): Promise<void> {
    const r = this.running;
    if (!r) throw this.notKept();
    if (await this.write(r, (before) => changeBackups(before, change, Date.now()), message)) this.o.changed?.();
  }

  /** The changes whose lines in a workspace's Health you dismissed, on any device of yours (1157). */
  async dismissed(workspace: string): Promise<string[]> {
    return this.readable ? readDismissed((await this.judged()).text, workspace) : [];
  }

  /** One dismissed, committed at once; false where your settings are not open to be written here. */
  async dismiss(workspace: string, change: string): Promise<boolean> {
    const r = this.running;
    if (!r || this.o.readOnly) return false;
    if (await this.write(r, (before) => dismissChange(before, workspace, change, Date.now()), 'Dismiss a line of a workspace’s Health')) this.o.changed?.();
    return true;
  }

  /** The store, for another computer of yours to copy; null where it is not open here, or not yet shared. */
  async source(): Promise<YouSource | null> {
    // A server device hands it on to no one (0384): your computers have it, and a server device never has what is sealed.
    if (this.o.serverDevice) return null;
    const h = this.running?.host;
    const node = h?.peers?.node;
    const workspace = h && node ? await portableFrom(node.identity, (await h.branchName()) ?? 'HEAD') : null;
    if (!node || !workspace) return null;
    const seal = await readSealKey(this.o.keys.file);
    return {
      workspace,
      from: { key: node.myKey, name: node.name, ...(node.tcpPort ? { tcp: `127.0.0.1:${node.tcpPort}` } : {}) },
      ...(seal ? { seal: seal.toString('hex') } : {}),
    };
  }

  /**
   * Take your store from another computer of yours (its source came with the holder's vouch for this one, 0454):
   * the one here, if any, put aside, and what it had filled in where yours has nothing yet. Started at once; done
   * in the background, as the other computer is reached. Where it is not reached, or the app stops meanwhile, the
   * source is kept beside the store (Taking) and tried again, as the store is next opened and now and then (start),
   * and no store is founded here meanwhile (1018): a second one would never meet yours.
   */
  join(src: YouSource): Promise<void> {
    // Asked for anew (a vouch, a sign-in): tried at once, whatever failed before.
    this.failed = 0;
    this.notBefore = 0;
    return this.joinNext(src);
  }

  private joinNext(src: YouSource): Promise<void> {
    const next = (this.joining ?? Promise.resolve()).then(() => this.joinNow(src)).finally(() => {
      if (this.joining === next) this.joining = null;
    });
    this.joining = next;
    return next;
  }

  /** Being taken from another computer of yours now (join): what it holds is not here yet. */
  get arriving(): boolean {
    return !!this.joining || this.awaited;
  }

  /** Awaited still after a try that did not reach any device holding it: the page offers to go on without it (startHere). */
  get stalled(): boolean {
    return this.awaited && this.failed > 0;
  }

  /**
   * Go on without the store awaited from another device of yours, as you ask (the review of 24 December: where the
   * device it was to come from was gone for good, this one kept no settings and refused every change, however long
   * it waited, after a recovery too): the note of it dropped, the store that was here put back, or one founded.
   * Yours is taken again where a device that holds it vouches for this one anew (join).
   */
  async startHere(): Promise<void> {
    await this.joining?.catch(() => undefined);
    const t = await this.taking();
    if (!t || this.running || this.closed || this.o.readOnly) return;
    if (!(await this.lock())) throw new HttpError(409, READ_ONLY);
    await this.putBack(t);
    await rm(this.takingFile, { force: true });
    await rm(this.handedFile, { force: true });
    this.awaited = false;
    this.failed = 0;
    this.notBefore = 0;
    this.o.log('your settings: no longer awaited from another device of yours, as you asked: this device goes on with its own');
    await this.open();
  }

  /** Its syncing with your other devices, while it is open: renamed with the device (0332). */
  peers(): Peers | null {
    return this.running?.host.peers ?? null;
  }

  private async joinNow(src: YouSource): Promise<void> {
    await this.opening;
    if (this.closed) return;
    // Already this store: nothing taken from what was handed (1040, 3d). Its records and a secret made anew come as
    // any device's do, over the one connection the two devices keep (1040) and sealed to your own key (1041).
    const here = this.running?.host.peers?.node;
    if (here && (await here.identity.workspace())?.id === src.workspace.id) return rm(this.handedFile, { force: true });
    if (this.o.readOnly) {
      this.o.log('your settings: only read here (pnpm dev), so not taken from your other computer: the Kuraa app takes them');
      return;
    }
    if (!(await this.lock())) {
      this.o.log('your settings: kept by another Kuraa on this computer, which takes them from your other computer when it can');
      return;
    }
    await this.shut();
    const person = await this.person();
    if (!person) return;
    // Kept on the disk before anything moves (1018): where it comes from, and where what is here goes.
    const had = await this.taking();
    if (had?.copied && had.person === person.id && had.source.workspace.id === src.workspace.id && this.made) {
      await rm(this.handedFile, { force: true });
      return this.taken(had.aside);
    }
    // Tried before: its place cleared of what that left. Else what is here is put aside, once that is noted.
    const aside = had ? await this.clearPlace(had) : isThereFollowing(this.o.dir) ? `${this.o.dir}.replaced-${Date.now()}` : null;
    const taking: Taking = { person: person.id, source: { workspace: src.workspace, from: { key: src.from.key, name: src.from.name } }, aside };
    await writePrivate(this.takingFile, JSON.stringify(taking));
    await rm(this.handedFile, { force: true });
    this.awaited = true;
    if (!had && aside) await rename(this.o.dir, aside);
    const given = this.o.peers();
    const { bootstrap, relays, lan } = given;
    // Any device that holds the store gives it, not the one that vouched alone (the review of 24 December: with that
    // one gone, your others, holding the same store, were never asked): those its records were passed on by.
    const others = [...new Set((src.workspace.records as { by?: unknown }[]).map((r) => r?.by).filter((k): k is string => typeof k === 'string' && isHexKey(k) && k !== src.from.key))];
    const also = others.slice(-ALSO_MOST).map((key) => ({ key, name: 'another device of yours' }));
    let copied;
    try {
      copied = await copyFromDevice({
        signal: this.stopping.signal, dir: this.o.dir, workspace: src.workspace, from: src.from, also, bootstrap, relays, lan, keep: true, log: (m) => this.o.log(`[${this.logAs}] ${m}`),
        // Under the device's one key (1040), as every workspace copied here is: with a key of its own it had a second
        // swarm, and the carry of before 1040 moved it at each new sign-in.
        ...deviceFor(given, this.o.keys), ...(given.deviceKeyFrom ? { deviceKeyFrom: given.deviceKeyFrom } : {}), ...(this.o.pastVersions ? { pastVersions: this.o.pastVersions } : {}),
        ...(this.o.copyMs ? { timeoutMs: this.o.copyMs } : {}),
      });
    } catch (e) {
      // Not reached (or this app closing): nothing of the copy left, what was here left aside, and no store founded,
      // on a server device (0384) or any other (1018). Tried again as it is opened again.
      await rm(this.o.dir, { recursive: true, force: true }).catch(() => undefined);
      // Tried again after a pause that doubles with each try that failed, a quarter of an hour at most: one that
      // refuses, or is gone for good, was asked every minute for ever, each try two minutes of looking.
      this.failed++;
      this.notBefore = Date.now() + Math.min((this.o.retryMs ?? 60_000) * 2 ** this.failed, TAKE_AGAIN_MOST_MS);
      this.o.log(`your settings: could not take them from ${src.from.name}, to be tried again: ${(e as Error).message}`);
      return;
    }
    await writePrivate(this.takingFile, JSON.stringify({ ...taking, copied: true }));
    await this.taken(aside, copied.node);
  }

  /** The store copied whole from another device of yours: opened, what was put aside filled in, and no longer awaited. */
  private async taken(aside: string | null, node?: Awaited<ReturnType<typeof copyFromDevice>>['node']): Promise<void> {
    // What this computer kept of the store before (settings-taken.json, by identity, not by store) is not laid over
    // this one: signed by a key no other device counts, it stayed for good, and the devices read different settings
    // (the audit of 24 December). What the store put aside had is filled in below.
    if (this.o.said) await rm(takenFile(this.o.said.person), { force: true });
    if (aside) await this.toFill(aside);
    await this.openNow(node);
    if (!this.running) return;
    await this.fillIn();
    await rm(this.takingFile, { force: true });
    this.awaited = false;
    this.failed = 0;
  }

  /** Your identity changed (made, or replaced): the store opened, or made anew for it. */
  async personChanged(): Promise<void> {
    if (this.joining) return;
    this.failed = 0;
    this.notBefore = 0;
    const person = await this.person();
    const owner = this.running ? ((await this.running.host.git.setting(OWNER_KEY)) ?? '') : '';
    if (this.running && person && owner && owner !== person.id) await this.shut();
    await this.open();
  }

  /** Close the store's host, watching it no longer (`o`: how, as the app quits). */
  private async shut(o?: CloseOptions): Promise<void> {
    this.unwatch?.();
    this.unwatch = null;
    await this.filling;
    await this.running?.close(o).catch(() => undefined);
    this.running = null;
  }

  async close(o?: CloseOptions): Promise<void> {
    this.closed = true;
    clearInterval(this.retry);
    // A join still looking for your other computer would hold closing up for as long as it looks (two minutes): stopped.
    this.stopping.abort();
    await this.joining?.catch(() => undefined);
    await this.opening;
    await this.shut(o);
    this.stopReading();
    await this.unlock();
  }
}

/**
 * How the log names a person's settings (0747), by their settings' folder (~/.kuraa/people/<folder>/you): `your
 * settings, <the folder's first 8>`, or `your settings` alone where the folder is not a person's (one person alone).
 */
export function settingsLogTag(dir: string): string {
  const folder = basename(dirname(dir));
  return /^[0-9a-f]{8,}$/.test(folder) ? `your settings, ${folder.slice(0, 8)}` : 'your settings';
}

/** Where a computer keeps your settings' workspace: beside your identity. */
export function youDir(personFile: string): string {
  return join(dirname(personFile), 'you');
}


