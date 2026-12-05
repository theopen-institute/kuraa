// One hub on a device that several people use (docs/decisions/0402-signing-out-of-a-device.md): the signed-in person's,
// started with their folder (KURAA_PERSON set to their identity's file first, so that everything kept beside it is
// theirs: their keys, settings' store, credentials, pairings), and started again for another as they switch. The one
// running is closed as quitting closes it (every edit written and committed, 0131), then the other's is started, on the
// same address and access code where the app keeps them, so that its page need only load again.
import { readPerson } from './peers/person.js';
import { DevicePeople, FIRST, type PersonHere } from './devicePeople.js';
import type { CloseOptions } from './host.js';
import type { RunningHub } from './hub.js';

/** What a hub is told of the people on its device (HubOptions.people). */
export interface PeopleOnHub {
  /** Whose hub it is: their folder (`FIRST` for the first person). */
  folder: string;
  /** Everyone kept on the device. */
  list(): Promise<PersonHere[]>;
  /** Switch to someone kept here, or sign out (null): this hub is closed, and theirs started in its place. */
  switchTo(folder: string | null): Promise<void>;
}

/** Whose hub to start, for the app that starts it. */
export interface PersonStart {
  folder: string;
  /** Their own data in the app's data folder (`DevicePeople.dataOf`). */
  data: string;
  /** What their folders are called by: their name, where their folder has an identity; else its folder's name. */
  label: string;
  /** To give the hub (HubOptions.people); none where the device keeps one person alone. */
  people?: PeopleOnHub;
}

export interface DeviceHubOptions {
  /** The people kept on the device; none where its person is given (KURAA_PERSON: tests, `pnpm try`), one person alone. */
  people?: DevicePeople;
  /** The app's data folder: each person's own beneath it (`DevicePeople.dataOf`). */
  data: string;
  /** Start the hub for this person (KURAA_PERSON is already theirs). */
  start(person: PersonStart): Promise<RunningHub>;
  log(m: string): void;
}

/** A name fit for a folder's: no separators or characters a system refuses, at most 60 characters. */
export function folderLabel(name: string): string {
  const clean = name.replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  return clean.slice(0, 60).trim();
}

export class DeviceHub {
  private running: RunningHub | null = null;
  /** The hub while it starts: anything asking for it meanwhile waits for this one, never starting another. */
  private starting: Promise<RunningHub> | null = null;
  /** One switch at a time: another asked meanwhile waits for it. */
  private switching: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: DeviceHubOptions) {}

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

  /** Switch to someone kept here, or sign out (null): the hub closed, theirs started. */
  switchTo(folder: string | null): Promise<RunningHub> {
    const run = this.switching.then(async () => {
      const people = this.o.people;
      if (!people) throw new Error('This device keeps one person alone');
      if (folder !== null && !people.read().people.some((p) => p.folder === folder)) throw new Error('No one by that folder is kept on this device');
      if (folder !== null && folder === people.signedIn() && this.running) return this.running;
      await this.stop().catch((e: Error) => this.o.log(`stopping the hub to switch: ${e.message}`));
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

  private async startSignedIn(): Promise<RunningHub> {
    const people = this.o.people;
    if (!people) {
      this.running = await this.o.start({ folder: FIRST, data: this.o.data, label: '' });
      return this.running;
    }
    const folder = people.signedIn();
    const file = people.personFileOf(folder);
    process.env.KURAA_PERSON = file;
    const name = (await readPerson(file).catch(() => null))?.name;
    const control: PeopleOnHub = {
      folder,
      list: () => people.list(),
      switchTo: async (to) => void (await this.switchTo(to)),
    };
    const started = await this.o.start({ folder, data: DevicePeople.dataOf(this.o.data, folder), label: (name && folderLabel(name)) || folder, people: control });
    this.running = started;
    return started;
  }
}
