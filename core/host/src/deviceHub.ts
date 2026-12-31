// One hub on a device that several people use (docs/decisions/0402-signing-out-of-a-device.md): the signed-in person's,
// started with their identity's file (PersonStart.file, the hub's personFile: 0479, never a value for the whole
// process, so that everything kept beside it is theirs: their keys, settings' store, credentials, pairings), and
// started again for another as they switch. The one
// running is closed as quitting closes it (every edit written and committed, 0131), then the other's is started, on the
// same address and access code where the app keeps them, so that its page need only load again.
//
// Several people signed in at once (docs/decisions/0479-several-people-signed-in-at-once.md): beside the window's
// person, others signed in each have a hub of their own, in the same process, on an address of their own kept in their
// data, syncing in the background. Signing one of them out closes theirs alone. Where memory runs short, theirs are
// closed first (every edit written and committed), they stay signed in, and theirs start again a while later or when
// asked (wake).
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename } from 'node:path';
import { DevicePeople, FIRST } from './devicePeople.js';
import { deleteKeys, onlyHereAt, personFile, readPerson, severalPeople } from './peers/index.js';
import { writeSucceeds } from './succession.js';
import { removeWithHistory } from './repositoryHome.js';
import { readIfThereSync, isThereFollowing } from './base/files.js';
import type { CloseOptions } from './host.js';
import type { DeviceMemory } from './memory.js';
import type { Device } from './device.js';
import { personTag } from './person-word.js';
import type { RunningHub } from './hub.js';
import type { Left, PeopleOnHub, SwitchOptions } from './hub-types.js';

export type { Left, PeopleOnHub, SwitchOptions };

/** Whose hub to start, for the app that starts it. */
export interface PersonStart {
  folder: string;
  /** Their identity's file (the hub's personFile): everything of theirs kept beside it. */
  file: string;
  /** Their own data in the app's data folder (`DevicePeople.dataOf`). */
  data: string;
  /** The device's first person (0705; PeopleOnHub.first): their workspaces' folder named as it always was, with no name in it. */
  first?: boolean;
  /**
   * What their folders are called by, as it is now: their name, where their folder has an identity; else its folder's
   * name (signed out, until the welcome makes them one).
   */
  label(): string;
  /** To give the hub (HubOptions.people); none where the device keeps one person alone. */
  people?: PeopleOnHub;
  /**
   * Signed in beside the window's person (0479): an address and access code of their own, kept in their data, for the
   * app to give it. Else the window's, the same for whoever is signed in there, so its page need only load again.
   */
  alongside?: boolean;
}

export interface DeviceHubOptions {
  /** The people kept on the device; none where its person is given (KURAA_PERSON: tests, `pnpm try`), one person alone. */
  people?: DevicePeople;
  /** The app's data folder: each person's own beneath it (`DevicePeople.dataOf`). */
  data: string;
  /** Whether a signed-out person's workspaces are kept out of sight (the phone's Files app): their page says so. */
  outOfSight?: boolean;
  /** Start the hub for this person, given their identity's file (HubOptions.personFile). */
  start(person: PersonStart): Promise<RunningHub>;
  /** A person's list of workspaces, in their own data (`PersonStart.data`): to remove theirs as they are forgotten. */
  registryOf?(data: string): string;
  /** What the device says of its memory (0401): short, the hubs of those beside the window's person close first (0479). */
  memory?: DeviceMemory;
  /** The device's own state (device.ts, 0831 R7), its hubs': closed once every hub has stopped (stop). */
  device?: Device;
  /** How long after memory was last short the hubs closed for it start again, in ms (tests). Default ten minutes. */
  wakeMs?: number;
  /**
   * Someone signed in beside the window's person signed out (0479), their hub closed: for the app to put what is theirs
   * out of sight (a phone's Files app). The window's person signing out is the next hub's start.
   */
  signedOut?(folder: string): void;
  /**
   * Who is signed in, or whose hub runs, changed (0479): someone signed in or out beside the window's person, their hub
   * started or closed, the window switched. For the app to give each their window (`DeviceHub.alongside`).
   */
  changed?(): void;
  /** Show the window of someone signed in (0479, step 5): a computer's app, a window for each person. */
  show?(folder: string): void;
  /** The app shows everyone's page in its one window, switching between them (0479, step 6: a phone's). */
  oneWindow?: boolean;
  log(m: string): void;
}

/** A name fit for a folder's: no separators or characters a system refuses, at most 60 characters. */
export function folderLabel(name: string): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return clean.slice(0, 60).trim();
}

/**
 * The workspaces a list keeps (a hub's registry), each where it is; none where there is no list. One that cannot be read
 * is thrown, never taken for none (0832): forgetting someone removes each workspace listed only after asking whether it
 * holds what is only here, and then their whole folder, histories and all.
 */
function listed(registry: string): { id: string; name: string; dir: string }[] {
  const text = readIfThereSync(registry);
  if (text === null) return [];
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch (e) {
    throw new Error(`The list of workspaces (${registry}) could not be read (${(e as Error).message}): nothing was changed`, { cause: e });
  }
  if (!Array.isArray(list)) throw new Error(`The list of workspaces (${registry}) is not one: nothing was changed`);
  return list.flatMap((e: { id?: unknown; name?: unknown; dir?: unknown }) => (e && typeof e.id === 'string' && typeof e.dir === 'string' ? [{ id: e.id, name: typeof e.name === 'string' ? e.name : '', dir: e.dir }] : []));
}

/** The name in an identity's file as it is now; null where there is none. */
function nameIn(file: string): string | null {
  try {
    const name = (JSON.parse(readFileSync(file, 'utf8')) as { name?: unknown }).name;
    return typeof name === 'string' && name.trim() ? name : null;
    // eslint-disable-next-line kuraa/read-not-absent -- label only
  } catch {
    return null;
  }
}

/** How long after memory was last short the hubs closed for it start again (0479). */
const WAKE_MS = 10 * 60_000;

export class DeviceHub {
  private running: RunningHub | null = null;
  /** The hub while it starts: anything asking for it meanwhile waits for this one, never starting another. */
  private starting: Promise<RunningHub> | null = null;
  /** One switch at a time: another asked meanwhile waits for it. */
  private switching: Promise<unknown> = Promise.resolve();
  /**
   * The switch letting go of the window's person and signing the next in, while it does: the window's hub asked for
   * meanwhile (ensure) waits for it, never started for the person leaving (1000 B9).
   */
  private switchingOver: Promise<unknown> | null = null;
  /** The hubs of those signed in beside the window's person (0479), by their folder. */
  private readonly others = new Map<string, RunningHub>();
  /** Theirs closed while memory was short (0479): still signed in, started again by `wake`. */
  private readonly asleep = new Set<string>();
  private wakeTimer: ReturnType<typeof setTimeout> | undefined;
  /** The person whose window is in front (`front`): theirs is not closed while memory is short. */
  private inFront: string | undefined;
  /** Theirs starting as the window's hub has (ensure): `settled` waits for it. */
  private othersStarting: Promise<void> = Promise.resolve();
  /** Stopped: nothing starts again. */
  private stopped = false;

  constructor(private readonly o: DeviceHubOptions) {
    // Several people's (0479): no default person in this process from now on, each hub given whose it is.
    if (o.people) severalPeople();
    o.memory?.onShort(() => void this.sleepOthers());
  }

  /** The window's hub, if one is running. */
  get current(): RunningHub | null {
    return this.running;
  }

  /** The hubs of those signed in beside the window's person, running now, by their folder (0479). */
  get alongside(): ReadonlyMap<string, RunningHub> {
    return this.others;
  }

  /** Every hub running: the window's first. */
  all(): RunningHub[] {
    return [...(this.running ? [this.running] : []), ...this.others.values()];
  }

  /**
   * The page of everyone signed in whose hub runs, the window's first, each with whose it is as the device's services
   * are told it (0479: `personTag`): what a page asks of the device's notifications is its person's alone.
   */
  pages(): { url: string; person: string }[] {
    const window = this.o.people?.signedIn();
    return [
      ...(this.running ? [{ url: this.running.url, person: this.tagOf(window ?? '') }] : []),
      ...[...this.others].map(([folder, h]) => ({ url: h.url, person: this.tagOf(folder) })),
    ];
  }

  /** Someone's word, the device's first person's theirs from before they had a folder of their own (0705). */
  private tagOf(folder: string): string {
    return personTag(this.o.people?.isFirst(folder) ? FIRST : folder);
  }

  /** The window's hub, started for whoever is signed in if none is running (or the one starting); then theirs beside it. */
  ensure(): Promise<RunningHub> {
    this.stopped = false;
    if (this.running) return Promise.resolve(this.running);
    if (this.switchingOver) return this.switchingOver.then(() => this.ensure(), () => this.ensure());
    this.starting ??= this.startSignedIn().finally(() => (this.starting = null));
    return this.starting;
  }

  /** Once the hubs of those signed in beside the window's person have started (or could not), as ensure began them. */
  async settled(): Promise<void> {
    await this.starting?.catch(() => undefined);
    await this.othersStarting;
  }

  /** The window's hub running, or the one starting once it has; null where none is (none is started). */
  async whenRunning(): Promise<RunningHub | null> {
    return this.running ?? (await this.starting?.catch(() => null)) ?? null;
  }

  /** Stop every hub (writing and committing what is pending): `saved` said once all have saved. */
  async stop(o: CloseOptions = {}): Promise<void> {
    this.stopped = true;
    clearTimeout(this.wakeTimer);
    const h = this.running ?? (await this.starting?.catch(() => null)) ?? null;
    await this.othersStarting;
    this.running = null;
    const others = [...this.others.values()];
    this.others.clear();
    // `saved` once every hub has saved, not once every hub has stopped: what is left after saving (sending, letting
    // devices go) may be cut short by Quit Now (0131), which the shell offers only once it is told. Held until every
    // hub had stopped (0479), Quit Now and quitting again did nothing until then, and people forced the app to quit.
    const { saved, ...rest } = o;
    const hubs = [...(h ? [h] : []), ...others];
    const saves: Promise<void>[] = [];
    const stops = hubs.map((x) => {
      let hubSaved!: () => void;
      saves.push(new Promise<void>((r) => (hubSaved = r)));
      return x
        .close({ ...rest, saved: hubSaved })
        .catch((e: Error) => this.o.log(`stopping a hub: ${e.message}`))
        .finally(hubSaved);
    });
    void Promise.all(saves).then(() => saved?.());
    await Promise.all(stops);
    await this.o.device?.close();
  }

  /**
   * Switch the window to someone kept here, or sign out (null): the person leaving let go of (Hub.leave: their devices
   * told not to wake this one, the system's notifications and search cleared; their workspaces removed, with `remove`),
   * the hub closed, theirs started. Someone signed in beside before has their hub closed first, theirs the window's now.
   */
  switchTo(folder: string | null, o: SwitchOptions = {}): Promise<RunningHub> {
    return this.inTurn(async () => {
      const people = this.o.people;
      if (!people) throw new Error('This device keeps one person alone');
      if (folder !== null && !people.read().people.some((p) => p.folder === folder)) throw new Error('No one by that folder is kept on this device');
      // A hub starting (the app's start) let go of as one running, never left to start for the person leaving.
      const leaving = this.running ?? (await this.starting?.catch(() => null)) ?? null;
      if (folder !== null && folder === people.signedIn() && leaving) return leaving;
      const from = people.signedIn();
      this.running = null;
      const over = (async () => {
        if (leaving) await this.letGo(leaving, from, o);
        if (folder !== null) await this.closeOther(folder);
        if (folder === null) {
          const to = await people.signOut();
          this.o.log(`signed out: ${to} as on a first run`);
          if (o.succeed) await this.succession(from, to);
        } else {
          await people.signIn(folder);
          this.o.log(`signed in: ${folder || 'the first person'}`);
        }
      })();
      this.switchingOver = over;
      try {
        await over;
      } finally {
        this.switchingOver = null;
      }
      const h = await this.ensure();
      this.tellChanged();
      return h;
    });
  }

  /**
   * A new identity to be made in `from`'s place (0752), in the folder `to` signed in to: told whose place it takes, by
   * their folder, ID and name, and the workspaces they had here, each where it is.
   */
  private async succession(from: string, to: string): Promise<void> {
    const people = this.o.people!;
    const was = await readPerson(people.personFileOf(from)).catch(() => null);
    if (!was) throw new Error('There is no identity here to make a new one in the place of');
    const registry = this.o.registryOf?.(DevicePeople.dataOf(this.o.data, from));
    await writeSucceeds(people.folderOf(to), { folder: from, person: was.id, name: was.name, workspaces: registry ? listed(registry) : [] });
    this.o.log(`a new identity to be made in ${to}, in the place of ${was.name} (${from || 'the first person'})`);
  }

  /**
   * Sign someone kept here in beside the others (0479): their hub started on an address of its own. Only someone whose
   * keys are here; the window's person, or someone signed in already, is refused.
   */
  signInAlso(folder: string): Promise<RunningHub> {
    return this.inTurn(async () => {
      const people = this.o.people;
      if (!people) throw new Error('This device keeps one person alone');
      await people.signInAlso(folder);
      this.o.log(`signed in beside the others: ${folder || 'the first person'}`);
      return this.startOther(folder);
    });
  }

  /**
   * Someone new signed in beside the others (0479, step 5): their hub started on a folder of their own, for its welcome.
   * Where someone new is signed in already and has not said who they are, theirs again (their hub started where it was
   * closed, their window shown), never a second.
   */
  signInNew(): Promise<{ folder: string; hub: RunningHub }> {
    return this.inTurn(async () => {
      const people = this.o.people;
      if (!people) throw new Error('This device keeps one person alone');
      const waiting = people.alsoSignedIn().find((f) => !people.isSomeone(f));
      if (waiting !== undefined) {
        this.asleep.delete(waiting);
        const hub = await this.startOther(waiting);
        this.o.log(`someone new signed in beside the others already, not yet made: ${waiting}`);
        this.o.show?.(waiting);
        return { folder: waiting, hub };
      }
      const folder = await people.signInNew();
      this.o.log(`someone new signed in beside the others: ${folder}`);
      return { folder, hub: await this.startOther(folder) };
    });
  }

  /** Sign out someone signed in beside the window's person (0479): their hub alone closed, as the window's is in a switch. */
  signOutAlso(folder: string, o: SwitchOptions = {}): Promise<void> {
    return this.inTurn(async () => {
      const people = this.o.people;
      if (!people?.alsoSignedIn().includes(folder)) throw new Error('They are not signed in beside the others');
      const h = this.others.get(folder);
      this.others.delete(folder);
      this.asleep.delete(folder);
      // Asleep (closed while memory was short): started for its leaving alone, where it has something to let go of.
      const leaving = h ?? (o.remove || o.deleteKeys ? await this.o.start(this.startOf(folder, true)).catch(() => null) : null);
      if (leaving) await this.letGo(leaving, folder, o);
      await people.signOutAlso(folder);
      this.o.log(`signed out: ${folder || 'the first person'}, beside the others`);
      this.tellChanged();
      try {
        this.o.signedOut?.(folder);
      } catch (e) {
        this.o.log(`after signing out ${folder || 'the first person'}: ${(e as Error).message}`);
      }
    });
  }

  /**
   * Someone new signed in beside the others who has not said who they are (step 5) signed out: they have nothing to keep
   * or let go of, so nothing is asked. Refused for anyone made.
   */
  async signOutNew(folder: string): Promise<void> {
    const people = this.o.people;
    if (!people?.alsoSignedIn().includes(folder) || people.isSomeone(folder)) throw new Error('Only someone new, not yet made, is signed out without being asked how');
    await this.signOutAlso(folder);
  }

  /**
   * The person whose window is in front (0479): theirs is not closed while memory is short, and is started again now
   * where it was. Their hub, where it runs; null for the window's person, whose is `current`.
   */
  async front(folder: string): Promise<RunningHub | null> {
    const was = this.inFront;
    this.inFront = folder;
    if (this.asleep.has(folder)) await this.wake(folder);
    // The number on the app's icon is theirs from now on (1114 §7).
    if (was !== folder) for (const h of this.all()) h.hub.frontChanged();
    return this.others.get(folder) ?? null;
  }

  /** Start again the hubs closed while memory was short (0479): one person's, or everyone's. */
  wake(folder?: string): Promise<void> {
    return this.inTurn(async () => {
      for (const f of [...this.asleep]) {
        if (folder !== undefined && f !== folder) continue;
        this.asleep.delete(f);
        if (!this.stopped && this.o.people?.alsoSignedIn().includes(f)) await this.startOther(f).catch((e: Error) => this.o.log(`could not start ${f || 'the first person'}’s hub again: ${e.message}`));
      }
    });
  }

  /** Forget someone whose keys were deleted (PeopleOnHub.forget), between switches. */
  forget(folder: string, o: { force?: boolean } = {}): Promise<{ onlyHere: { id: string; name: string }[] } | null> {
    return this.inTurn(async () => {
      const people = this.o.people;
      if (!people?.awayOf(folder)) throw new Error('Only someone whose keys were deleted from this device is forgotten');
      const registry = this.o.registryOf?.(DevicePeople.dataOf(this.o.data, folder));
      const entries = registry ? listed(registry) : [];
      if (!o.force) {
        const only: { id: string; name: string }[] = [];
        for (const e of entries) {
          if (!isThereFollowing(e.dir)) continue;
          const left = await onlyHereAt(e.dir).catch(() => ['?']);
          if (left.length) only.push({ id: e.id, name: e.name || basename(e.dir) });
        }
        if (only.length) return { onlyHere: only };
      }
      // Each with its history beside it (0700), never left in .kuraa's repositories for no one; nor one another
      // workspace here points to (0832).
      const others = this.workspacesListed(entries.map((e) => e.dir));
      for (const e of entries) {
        await removeWithHistory(e.dir, { others }).then(() => this.o.log(`removed ${e.dir} from this device`), (err: Error) => this.o.log(`could not remove ${e.dir}: ${err.message}`));
      }
      if (registry) await rm(registry, { force: true });
      await people.forget(folder);
      this.o.log(`forgot someone whose keys were deleted (${folder || 'the first person'})`);
      return null;
    });
  }

  /**
   * Every workspace this device's people list but `removing`, each where it is (0832: a history one of them points to
   * is kept). Null where a list could not be read: then no history is taken away.
   */
  private workspacesListed(removing: readonly string[]): string[] | null {
    const people = this.o.people;
    if (!people || !this.o.registryOf) return [];
    const out: string[] = [];
    try {
      for (const { folder } of people.read().people) {
        for (const e of listed(this.o.registryOf(DevicePeople.dataOf(this.o.data, folder)))) if (!removing.includes(e.dir)) out.push(e.dir);
      }
    } catch (e) {
      this.o.log(`the workspaces listed here could not all be read (${(e as Error).message}): histories kept`);
      return null;
    }
    return out;
  }

  /**
   * The workspaces the device's people but `folder` list (PeopleOnHub.othersWorkspaces, 0998), by id and where each is;
   * null where no one else is kept. One whose list cannot be read is left out.
   */
  private othersWorkspaces(folder: string): { id: string; dir: string }[] | null {
    const people = this.o.people;
    const others = people?.read().people.filter((p) => p.folder !== folder) ?? [];
    if (!others.length) return null;
    const registryOf = this.o.registryOf;
    if (!registryOf) return [];
    return others.flatMap((p) => {
      try {
        return listed(registryOf(DevicePeople.dataOf(this.o.data, p.folder))).map((e) => ({ id: e.id, dir: e.dir }));
      } catch {
        return [];
      }
    });
  }

  /** The app told that who is signed in, or whose hub runs, changed (DeviceHubOptions.changed). */
  private tellChanged(): void {
    try {
      this.o.changed?.();
    } catch (e) {
      this.o.log(`telling the app who is signed in: ${(e as Error).message}`);
    }
  }

  /** One switch, sign-in or sign-out at a time: another asked meanwhile waits for it. */
  private inTurn<T>(act: () => Promise<T>): Promise<T> {
    const run = this.switching.then(act);
    this.switching = run.catch(() => undefined);
    return run;
  }

  /**
   * A person leaving (Hub.leave), their hub closed, then what they took off the device deleted, and, `deleteKeys`, their
   * keys once nothing of theirs runs to use them: their name kept, for them to sign in again.
   */
  private async letGo(leaving: RunningHub, from: string, o: SwitchOptions): Promise<void> {
    const people = this.o.people!;
    const left: Left = await leaving.hub.leave(o).catch((e: Error) => (this.o.log(`letting go of the person leaving: ${e.message}`), { dirs: [] }));
    await leaving.close().catch((e: Error) => this.o.log(`stopping the hub to switch: ${e.message}`));
    // Each with its history beside it (0700), never left in .kuraa's repositories for no one; nor one another
    // workspace here points to (0832).
    const others = this.workspacesListed(left.dirs);
    for (const dir of left.dirs) {
      await removeWithHistory(dir, { others }).then(() => this.o.log(`removed ${dir} from this device`), (e: Error) => this.o.log(`could not remove ${dir}: ${e.message}`));
    }
    if (o.deleteKeys && left.away) {
      await people.keysDeleted(from, left.away);
      const gone = await deleteKeys(people.personFileOf(from));
      this.o.log(`deleted ${left.away.name}’s keys from this device (${gone.join(', ') || 'none'})`);
    }
  }

  /** What the app is given to start someone's hub: the window's, or one beside it. */
  private startOf(folder: string, alongside: boolean): PersonStart {
    const people = this.o.people!;
    const file = people.personFileOf(folder);
    const first = people.isFirst(folder);
    const control: PeopleOnHub = {
      folder,
      ...(first ? { first: true } : {}),
      list: () => people.list(),
      othersWorkspaces: () => this.othersWorkspaces(folder),
      ...(this.o.outOfSight ? { outOfSight: true } : {}),
      get away() {
        return people.awayOf(folder);
      },
      arrived: () => people.arrived(folder),
      // From a hub beside the window's: signing out is theirs alone; another chosen there is signed in beside the others.
      switchTo: alongside
        ? async (to, o) => {
            await this.signOutAlso(folder, o);
            if (to !== null && to !== folder) await this.signInAlso(to);
            // A new identity in this one's place (0752): someone new beside the others, told whose.
            else if (to === null && o?.succeed) await this.succession(folder, (await this.signInNew()).folder);
          }
        : async (to, o) => void (await this.switchTo(to, o)),
      ...(this.o.show ? { show: this.o.show } : {}),
      named: () => this.tellChanged(),
      ...(this.o.oneWindow ? { pageOf: (f?: string) => this.pageOf(f) } : {}),
      ...(alongside ? { alongside: true } : {}),
      inFront: () => (this.inFront ?? people.signedIn()) === folder,
      whose: (o) => this.whose(folder, o),
      forget: (f, o) => this.forget(f, o),
    };
    return { folder, file, data: DevicePeople.dataOf(this.o.data, folder), ...(first ? { first: true } : {}), label: () => folderLabel(nameIn(file) ?? '') || folder, people: control, ...(alongside ? { alongside: true } : {}) };
  }

  private async startSignedIn(): Promise<RunningHub> {
    const people = this.o.people;
    if (!people) {
      this.running = await this.o.start({ folder: FIRST, file: personFile(), data: this.o.data, first: true, label: () => '' });
      return this.running;
    }
    // A device's first person given a folder of their own (0705), before anything of theirs is read. Where it could not
    // be made, they are started where they are.
    const settled = await people.settle().catch((e: Error) => (this.o.log(`could not give the first person a folder of their own: ${e.message}`), null));
    if (settled) this.o.log(`the first person's files are in a folder of their own: people/${settled}`);
    // Folders no one is in, kept for the next before 0637: let go of, never given to someone else. First, before any hub
    // starts or anyone else is signed in, so that nothing else writes the list meanwhile.
    const gone = await people.tidy().catch((e: Error) => (this.o.log(`could not let go of folders no one is in: ${e.message}`), []));
    if (gone.length) this.o.log(`let go of folders no one is in: ${gone.join(', ')}`);
    const started = await this.o.start(this.startOf(people.signedIn(), false));
    this.running = started;
    // Then theirs beside it, each in turn, not keeping the window waiting.
    this.othersStarting = (async () => {
      for (const f of people.alsoSignedIn()) {
        if (this.stopped || this.others.has(f) || this.asleep.has(f)) continue;
        // Someone new who left before saying who they are (step 5): signed out, their folder let go of (0637).
        if (!people.isSomeone(f)) {
          await people.signOutAlso(f);
          continue;
        }
        await this.startOther(f).catch((e: Error) => this.o.log(`could not start ${f || 'the first person'}’s hub: ${e.message}`));
      }
      if (!this.stopped) this.tellChanged();
    })();
    return started;
  }

  /** The hub of someone signed in, the window's or beside it, started again first where it was closed for memory; null where they are not. */
  private async hubOf(folder: string): Promise<RunningHub | null> {
    const people = this.o.people!;
    if (folder === people.signedIn()) return this.whenRunning();
    if (!people.alsoSignedIn().includes(folder)) return null;
    if (this.asleep.has(folder)) await this.wake(folder);
    return this.others.get(folder) ?? null;
  }

  /**
   * The page of someone signed in (PeopleOnHub.pageOf): the window's person's (none given), or one beside them, their
   * hub started again first where it was closed while memory was short.
   */
  private async pageOf(folder?: string): Promise<{ url: string; token: string } | null> {
    const people = this.o.people!;
    const h = await this.hubOf(folder ?? people.signedIn());
    return h ? { url: h.url, token: h.token } : null;
  }

  /** Whose a link, result or notification is, asked by the hub of `asking` (PeopleOnHub.whose). */
  private async whose(asking: string, o: { workspace?: string; person?: string }): Promise<'mine' | { folder: string; name: string | null } | null> {
    const people = this.o.people!;
    const tag = (f: string) => this.tagOf(f);
    if (o.person !== undefined && o.person === tag(asking)) return 'mine';
    const window = people.signedIn();
    const others = [window, ...people.alsoSignedIn()].filter((f) => f !== asking);
    let folder: string | undefined;
    if (o.person !== undefined) folder = others.find((f) => tag(f) === o.person);
    else if (o.workspace) {
      const lower = o.workspace.toLocaleLowerCase();
      folder = others.find((f) => (f === window ? this.running : this.others.get(f))?.hub.list().some((w) => w.id === o.workspace || w.name.toLocaleLowerCase() === lower));
    }
    if (folder === undefined) return o.person === undefined ? 'mine' : null;
    return { folder, name: (await people.list()).find((p) => p.folder === folder)?.name ?? null };
  }

  /** The hub of someone signed in beside the window's person, started on its own address. */
  private async startOther(folder: string): Promise<RunningHub> {
    const had = this.others.get(folder);
    if (had) return had;
    const h = await this.o.start(this.startOf(folder, true));
    if (this.stopped) {
      await h.close().catch(() => undefined);
      throw new Error('The app is stopping');
    }
    this.others.set(folder, h);
    this.tellChanged();
    return h;
  }

  /** Someone's hub beside the window's closed, as they come to the window (switchTo): one hub of theirs at a time. */
  private async closeOther(folder: string): Promise<void> {
    this.asleep.delete(folder);
    const h = this.others.get(folder);
    if (!h) return;
    this.others.delete(folder);
    await h.close().catch((e: Error) => this.o.log(`stopping ${folder || 'the first person'}’s hub beside the others: ${e.message}`));
    this.tellChanged();
  }

  /**
   * Memory short (0401, 0479): the hubs of those beside the window's person closed (every edit written and committed),
   * still signed in, and started again once memory has not been short for a while (or by `wake`). The hub of the person
   * whose window is in front is kept: it is the one being used.
   */
  private async sleepOthers(): Promise<void> {
    clearTimeout(this.wakeTimer);
    if (this.stopped) return;
    this.wakeTimer = setTimeout(() => void this.wake(), this.o.wakeMs ?? WAKE_MS);
    this.wakeTimer.unref?.();
    await this.inTurn(async () => {
      for (const [folder, h] of [...this.others]) {
        if (folder === this.inFront) continue;
        this.others.delete(folder);
        this.asleep.add(folder);
        await h.close().catch((e: Error) => this.o.log(`closing ${folder || 'the first person'}’s hub for memory: ${e.message}`));
        this.o.log(`memory short: ${folder || 'the first person'}’s hub closed until later, still signed in`);
      }
      this.tellChanged();
    });
  }
}
