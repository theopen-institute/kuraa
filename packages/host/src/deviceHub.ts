// One hub on a device that several people use (docs/decisions/0402-signing-out-of-a-device.md): the signed-in person's,
// started with their identity's file (PersonStart.file, the hub's personFile: 0479, never a value for the whole
// process, so that everything kept beside it is theirs: their keys, settings' store, credentials, pairings), and
// started again for another as they switch. The one
// running is closed as quitting closes it (every edit written and committed, 0131), then the other's is started, on the
// same address and access code where the app keeps them, so that its page need only load again.
import { existsSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { basename } from 'node:path';
import { DevicePeople, FIRST, type Away, type PersonHere } from './devicePeople.js';
import { deleteKeys, personFile, severalPeople } from './peers/person.js';
import { onlyHereAt } from './peers/onlyHere.js';
import type { CloseOptions } from './host.js';
import type { RunningHub } from './hub.js';

/** What a hub is told of the people on its device (HubOptions.people). */
export interface PeopleOnHub {
  /** Whose hub it is: their folder (`FIRST` for the first person). */
  folder: string;
  /** Everyone kept on the device. */
  list(): Promise<PersonHere[]>;
  /** Whether a signed-out person's workspaces are kept out of sight (a phone's, out of the Files app's); else anyone using the device may open them. */
  outOfSight?: boolean;
  /** Someone whose keys were deleted, where this hub is theirs: only their identity signs in here (step 3). */
  away?: Away | null;
  /** Their identity is here again: what they left is said, and they are no longer away (DevicePeople.arrived). */
  arrived?(): Promise<boolean>;
  /**
   * Switch to someone kept here, or sign out (null): this hub is closed, and theirs started in its place. `remove`: the
   * person leaving takes their workspaces off the device as they go (their folders deleted once the hub has closed).
   * `deleteKeys`: their keys too (Hub.leave), their name kept for them to sign in again.
   */
  switchTo(folder: string | null, o?: SwitchOptions): Promise<void>;
  /**
   * Forget someone whose keys were deleted, with the workspaces kept for them: refused, naming them, where one has work
   * no other device is known to hold, unless `force`.
   */
  forget(folder: string, o?: { force?: boolean }): Promise<{ onlyHere: { id: string; name: string }[] } | null>;
}

/** How someone leaves: their workspaces removed, their keys deleted. */
export interface SwitchOptions {
  remove?: boolean;
  deleteKeys?: boolean;
}

/** What the person leaving left (Hub.leave): folders to delete once the hub has closed, and, keys deleted, who they were. */
export interface Left {
  dirs: string[];
  away?: Away;
}

/** Whose hub to start, for the app that starts it. */
export interface PersonStart {
  folder: string;
  /** Their identity's file (the hub's personFile): everything of theirs kept beside it. */
  file: string;
  /** Their own data in the app's data folder (`DevicePeople.dataOf`). */
  data: string;
  /**
   * What their folders are called by, as it is now: their name, where their folder has an identity; else its folder's
   * name (signed out, until the welcome makes them one).
   */
  label(): string;
  /** To give the hub (HubOptions.people); none where the device keeps one person alone. */
  people?: PeopleOnHub;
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
  log(m: string): void;
}

/** A name fit for a folder's: no separators or characters a system refuses, at most 60 characters. */
export function folderLabel(name: string): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return clean.slice(0, 60).trim();
}

/** The workspaces a list keeps (a hub's registry), each where it is; none where it cannot be read. */
function listed(registry: string): { id: string; name: string; dir: string }[] {
  try {
    const list = JSON.parse(readFileSync(registry, 'utf8')) as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((e: { id?: unknown; name?: unknown; dir?: unknown }) => (e && typeof e.id === 'string' && typeof e.dir === 'string' ? [{ id: e.id, name: typeof e.name === 'string' ? e.name : '', dir: e.dir }] : []));
  } catch {
    return [];
  }
}

/** The name in an identity's file as it is now; null where there is none. */
function nameIn(file: string): string | null {
  try {
    const name = (JSON.parse(readFileSync(file, 'utf8')) as { name?: unknown }).name;
    return typeof name === 'string' && name.trim() ? name : null;
  } catch {
    return null;
  }
}

export class DeviceHub {
  private running: RunningHub | null = null;
  /** The hub while it starts: anything asking for it meanwhile waits for this one, never starting another. */
  private starting: Promise<RunningHub> | null = null;
  /** One switch at a time: another asked meanwhile waits for it. */
  private switching: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: DeviceHubOptions) {
    // Several people's (0479): no default person in this process from now on, each hub given whose it is.
    if (o.people) severalPeople();
  }

  /** The hub running, if one is. */
  get current(): RunningHub | null {
    return this.running;
  }

  /** The hub, started for whoever is signed in if none is running (or the one starting). */
  ensure(): Promise<RunningHub> {
    if (this.running) return Promise.resolve(this.running);
    this.starting ??= this.startSignedIn().finally(() => (this.starting = null));
    return this.starting;
  }

  /** The hub running, or the one starting once it has; null where none is (none is started). */
  async whenRunning(): Promise<RunningHub | null> {
    return this.running ?? (await this.starting?.catch(() => null)) ?? null;
  }

  /** Stop the hub (writing and committing what is pending). */
  async stop(o: CloseOptions = {}): Promise<void> {
    const h = this.running ?? (await this.starting?.catch(() => null)) ?? null;
    this.running = null;
    if (h) await h.close(o);
    else o.saved?.();
  }

  /**
   * Switch to someone kept here, or sign out (null): the person leaving let go of (Hub.leave: their devices told not to
   * wake this one, the system's notifications and search cleared; their workspaces removed, with `remove`), the hub
   * closed, theirs started.
   */
  switchTo(folder: string | null, o: SwitchOptions = {}): Promise<RunningHub> {
    const run = this.switching.then(async () => {
      const people = this.o.people;
      if (!people) throw new Error('This device keeps one person alone');
      if (folder !== null && !people.read().people.some((p) => p.folder === folder)) throw new Error('No one by that folder is kept on this device');
      if (folder !== null && folder === people.signedIn() && this.running) return this.running;
      const leaving = this.running;
      const from = people.signedIn();
      const left: Left = leaving ? await leaving.hub.leave(o).catch((e: Error) => (this.o.log(`letting go of the person leaving: ${e.message}`), { dirs: [] })) : { dirs: [] };
      await this.stop().catch((e: Error) => this.o.log(`stopping the hub to switch: ${e.message}`));
      for (const dir of left.dirs) {
        await rm(dir, { recursive: true, force: true, maxRetries: 3 }).then(() => this.o.log(`removed ${dir} from this device`), (e: Error) => this.o.log(`could not remove ${dir}: ${e.message}`));
      }
      // Their keys, once nothing of theirs runs to use them: their name kept, for them to sign in again.
      if (o.deleteKeys && left.away) {
        await people.keysDeleted(from, left.away);
        const gone = await deleteKeys(people.personFileOf(from));
        this.o.log(`deleted ${left.away.name}’s keys from this device (${gone.join(', ') || 'none'})`);
      }
      if (folder === null) this.o.log(`signed out: ${await people.signOut()} as on a first run`);
      else {
        await people.signIn(folder);
        this.o.log(`signed in: ${folder || 'the first person'}`);
      }
      return this.ensure();
    });
    this.switching = run.catch(() => undefined);
    return run;
  }

  /** Forget someone whose keys were deleted (PeopleOnHub.forget), between switches. */
  forget(folder: string, o: { force?: boolean } = {}): Promise<{ onlyHere: { id: string; name: string }[] } | null> {
    const run = this.switching.then(async () => {
      const people = this.o.people;
      if (!people?.awayOf(folder)) throw new Error('Only someone whose keys were deleted from this device is forgotten');
      const registry = this.o.registryOf?.(DevicePeople.dataOf(this.o.data, folder));
      const entries = registry ? listed(registry) : [];
      if (!o.force) {
        const only: { id: string; name: string }[] = [];
        for (const e of entries) {
          if (!existsSync(e.dir)) continue;
          const left = await onlyHereAt(e.dir).catch(() => ['?']);
          if (left.length) only.push({ id: e.id, name: e.name || basename(e.dir) });
        }
        if (only.length) return { onlyHere: only };
      }
      for (const e of entries) {
        await rm(e.dir, { recursive: true, force: true, maxRetries: 3 }).then(() => this.o.log(`removed ${e.dir} from this device`), (err: Error) => this.o.log(`could not remove ${e.dir}: ${err.message}`));
      }
      if (registry) await rm(registry, { force: true });
      await people.forget(folder);
      this.o.log(`forgot someone whose keys were deleted (${folder || 'the first person'})`);
      return null;
    });
    this.switching = run.catch(() => undefined);
    return run;
  }

  private async startSignedIn(): Promise<RunningHub> {
    const people = this.o.people;
    if (!people) {
      this.running = await this.o.start({ folder: FIRST, file: personFile(), data: this.o.data, label: () => '' });
      return this.running;
    }
    const folder = people.signedIn();
    const file = people.personFileOf(folder);
    const control: PeopleOnHub = {
      folder,
      list: () => people.list(),
      ...(this.o.outOfSight ? { outOfSight: true } : {}),
      get away() {
        return people.awayOf(folder);
      },
      arrived: () => people.arrived(folder),
      switchTo: async (to, o) => void (await this.switchTo(to, o)),
      forget: (f, o) => this.forget(f, o),
    };
    const started = await this.o.start({ folder, file, data: DevicePeople.dataOf(this.o.data, folder), label: () => folderLabel(nameIn(file) ?? '') || folder, people: control });
    this.running = started;
    return started;
  }
}
