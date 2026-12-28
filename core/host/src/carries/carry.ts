// What a carry is (docs/decisions/0754-transitions-marked-to-go.md): code that moves a device's state forward to how a
// newer version has it (files, keys, records, statements, a workspace's base), kept apart from the rest, one file each in
// this folder, listed in one place (index.ts) and run where it applies by the runners (run.ts).
//
// Each says which record made the change and the version it came in; where it applies (its scope); whether it is needed,
// from the state itself, never from "the version just changed", so a device updated late, a workspace moved or copied to
// it later, or a backup restored, is carried as the first was; and what it does, which may run again at any time and
// changes nothing where nothing is to change (no record written twice: 0745). A carry stays until it is dropped by hand:
// where it has an `until`, its file's first line is marked TRANSITION with its record and that version too, which
// `node dev/scripts/transitions.mjs` lists and `--check` holds to the carry's own.
import type { HostPorts } from '../host-ports.js';
import type { Person } from '../peers/index.js';
import type { Repository } from '../repository.js';
import type { Kept } from '../you.js';

/**
 * Where a carry applies:
 * - `device`: on the device as it starts, for each person whose Kuraa starts there (their hub), before their
 *   workspaces open;
 * - `workspace`: in each workspace where its peer layer starts (1000 R8: what these carry is what that layer reads),
 *   whichever host starts it (Kuraa's, a server's, the notes app's), and as often as it starts;
 * - `settings`: in your settings' store, where its peer layer starts, and again as it changes (another computer of
 *   yours may have written it as an older version does);
 * - `holder`: in the next act on the device holding your identity, while its key is held for the act (identityKey), so
 *   what only your identity signs is signed without asking you anything more. What it signs must be what any act's
 *   words permit (signerActs.ts), as this device's own vouch is. It signs while the act waits, and says what it signed
 *   in the workspaces after, not waited for: the act may hold a workspace's turn (its serial), which saying a record
 *   waits for (as hub-person.ts's nameXwings does, 0755). No carry has this scope now (1000 R8): it is kept, run in
 *   each act and finding nothing, for the next change to the device's state that only your identity can sign.
 * - `folder`: in a workspace's git folder, as it is opened, before anything reads what Kuraa keeps there, and waited for
 *   (stateDir.ts runs it itself, not run.ts: what fails is why the workspace does not open).
 * - `server`: in a server's own folder (its data), as it starts, before its own components' parts are made (1001), and
 *   as its command line reads that folder (`kuraa server reports`): what a server's own process keeps, no person's.
 */
export type Scope = 'device' | 'folder' | 'workspace' | 'settings' | 'holder' | 'server';

interface Place {
  /** A line in the log, of this place (the runner says what it carried; a carry says more where it must). */
  log: (m: string) => void;
  /** On a server's hub (0099): a carry for people's computers alone passes it over by saying it is not needed. */
  server: boolean;
}

/** A person's Kuraa starting on the device: their folder (~/.kuraa, or theirs within it) and where their workspaces are listed. */
export interface DeviceContext extends Place {
  /** Their folder: identity, keys, settings' store, credentials. */
  person: string;
  /** Where their hub keeps its list of workspaces, and makes new ones. */
  root: string;
  /** Their identity's file, where not `person.json` in their folder (a hub given its own). */
  personFile?: string;
  /** The hub's own settings' file (settings.ts: `pnpm host`'s settings.json, the desktop's preferences.json), where it keeps one. */
  settings?: string;
  /**
   * The device's one key (1040), where their hub keeps one: its file; the workspaces (by id) it was removed from, each
   * under a key of its own since; and the folders that hold a workspace of theirs here, their settings' store among them.
   */
  oneKey?: { file: string; out: readonly string[]; folders: readonly string[] };
}

/** A workspace's git folder, about to be opened. */
export interface FolderContext {
  git: Pick<Repository, 'gitDir' | 'ownSettings' | 'setSetting' | 'unsetSetting'>;
  log: (m: string) => void;
}

/** A workspace open, its host started. */
export interface WorkspaceContext extends Place {
  /** As the hub lists it. */
  id: string;
  dir: string;
  host: Pick<HostPorts, 'git' | 'peers'>;
}

/** Your settings themselves, for a carry that moves one of them (1000 B10, M5): their keeper's (youStore.ts). */
export interface SettingsStore {
  /** Their file as it is, whoever wrote it: to tell at once that there is nothing to carry. */
  file(): Promise<string>;
  /** Their file as this computer takes it, only what a key of yours said (0673): what is carried is read here, never from `file`. */
  taken(): Promise<string>;
  /** The keys what is sealed opens with, the one sealed with now first; null where this device has not that one (a server device; one waiting for it). */
  keys(): Promise<Buffer[] | null>;
  /** Settings said, each dated as given, where there is none as late; signed by this device, committed at once. */
  set(settings: Record<string, Pick<Kept, 'value' | 'at'>>, message: string): Promise<void>;
}

/** Your settings' store, open where this process keeps it. */
export interface SettingsContext extends Place {
  dir: string;
  host: Pick<HostPorts, 'git' | 'peers'>;
  /** None as its peer layer starts (carryWhereSyncing): their keeper runs the carries again with it, and as they change. */
  store?: SettingsStore;
}

/** An act on the device holding your identity, the identity's key held for it: `identityKey(person)` gives it, asking nothing more. */
export interface HolderContext extends Place {
  person: Person;
}

/** A server's own folder (its data, 0099): as it starts, or as its command line reads it. */
export interface ServerDataContext extends Place {
  data: string;
}

export interface Contexts {
  server: ServerDataContext;
  device: DeviceContext;
  folder: FolderContext;
  workspace: WorkspaceContext;
  settings: SettingsContext;
  holder: HolderContext;
}

export interface Carry<S extends Scope = Scope> {
  /** Its file's name, without `.ts`: how the log and Health name it. */
  id: string;
  /** The decision record that made the change, by its number ("0750"). */
  record: string;
  /** The version the change came in ("0.29.3"). */
  version: string;
  /** The version from which it may go (major.minor), where one is said; its file is marked TRANSITION with it. */
  until?: string;
  scope: S;
  /**
   * The carries of its scope, earlier in the list, it builds on (1000 R8): where one of them was needed here and could
   * not carry, this one is not run on what that one failed to make, and is said so; it runs the next time, after it.
   */
  after?: readonly string[];
  /** What it does, in a few plain words for the person reading Health ("your settings started in place, as they waited"). */
  what: string;
  /** Whether it is needed here, from the state alone. Read again after `carry`: still needed, it could not carry. */
  needed(ctx: Contexts[S]): Promise<boolean>;
  /** Carries: may run again at any time, changing nothing where nothing is to change. */
  carry(ctx: Contexts[S]): Promise<void>;
}

/** A carry, of any scope, as the list holds it. */
export type AnyCarry = { [S in Scope]: Carry<S> }[Scope];

/** A carry declared, its scope's context typed. */
export const carry = <S extends Scope>(c: Carry<S>): Carry<S> => c;
