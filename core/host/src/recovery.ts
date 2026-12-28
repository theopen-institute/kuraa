// Recovering an identity with its recovery key, one way wherever it is asked for (docs/decisions/0753, step 1): Settings
// › You, the remove dialog's Block and recover, signing in again where your keys were deleted, and the command line. Each
// door once did it its own way, and two kept every key the workspaces knew, which whoever had the identity's key may
// have vouched for (0708's hole, open again there).
//
// One act: the keys to keep worked out from the log gathered first (recoveryChoice.ts), those asked for among those
// offered, else those suggested; the identity rotated to its recovery key and on to a key made here (recoverPerson);
// what was taken back forgotten as revoked; each copy started again as this device signs now; then your settings' key
// made anew sealed to none of the keys let go of, your servers told, and a server account that kept the identity, worth
// nothing now, deleted.
import { backupsOfLine, identityAct, readRecoveryLine } from './peers/person.js';
import type { BoxPair } from './peers/spaceKeys.js';
import { keysToKeep, recoveryChoice, type RecoveryChoiceFrom } from './recoveryChoice.js';
import type { KeyEvent } from './peers/kel.js';
import type { Person } from './peers/person.js';
import type { BackupKeys } from './peers/backupKey.js';

/** What a recovery reaches: the identity's keys here, and what follows a rotation where it is asked for. */
export interface Recovering {
  /** What the choice of keys reads (recoveryChoice.ts): the person's scope, their log and this device's identity. */
  from: Omit<RecoveryChoiceFrom, 'readRecoveryLine'>;
  recoverPerson(line: string, keep: string[], undo: readonly string[], heard: readonly KeyEvent[]): Promise<Person>;
  forgetRevoked(keys: string[]): Promise<unknown>;
  /** In the same act, after the rotation: each copy started again as this device signs now, and whatever follows you. */
  restart(): Promise<void>;
  /** Your settings' key made anew, sealed to none of `except` (0454). */
  settingsKeyAnew(except: string[]): Promise<void>;
  /**
   * The request for that key kept on this device as soon as the identity is recovered, before anything is started
   * again (the audit of 27 December): a recovery that stopped after is not run again (its recovery key is used), and
   * the key would never be made anew. None where nothing keeps one (a test's).
   */
  settingsKeyAsked?(except: string[]): Promise<unknown>;
  /**
   * Your backup key's halves, made again from the recovery key, held by who recovers before that request is kept (the
   * audit of 27 December): the settings key your store says now is taken with them first (SettingsKeys.recoveredWith),
   * where this device has it not (signed in again after its keys were deleted here), so what was sealed with it
   * opens; made anew before, the key of before and its copy for your backup were gone, and your settings shut for good.
   */
  backupsHeld?(backups: BackupKeys[]): void;
  /** Each server of yours told the log now, so it refuses the key replaced (0454). */
  serversTold(): Promise<void>;
  /** A server account that kept the identity (0611), worthless now, deleted. */
  accountLeft(): Promise<void>;
  /**
   * In each workspace, the key this person had (1041) opened with the identity's backup key's X-Wing half (made again
   * from the recovery key in hand), and kept as one of before: what was sealed for you opens here (0806, steps 0 and
   * 4). How many workspaces.
   */
  spacesReopened(backups: BoxPair[]): Promise<number>;
  log(m: string): void;
}

/** What is asked of a recovery. */
export interface RecoveryAsk {
  /** The recovery key's line (`kuraa-recovery:…`). */
  line: string;
  /** The keys to keep as yours, among those offered; none given, those suggested (0708). */
  keep?: readonly string[];
  /** Keys the replaced identity key revoked, taken back as yours (0454). */
  undo?: readonly string[];
  /** The identity it must be (the one kept here, or signing in again): another's key is refused, nothing changed. */
  as?: { id: string; name: string } | null;
  /** Keys let go of besides those not kept: never kept, and none of them reads your settings after (signing in again). */
  besides?: readonly string[];
}

/** What a recovery did: whose identity, the keys kept and those let go of. */
export interface Recovered {
  id: string;
  name: string;
  kept: string[];
  dropped: string[];
}

/** Recover the identity with its recovery key (0753): one act, the same at every door. */
export async function recoverIdentity(r: Recovering, ask: RecoveryAsk): Promise<Recovered> {
  const line = ask.line.trim();
  const who = readRecoveryLine(line);
  if (ask.as && who.id !== ask.as.id) throw new Error(`These are ${who.name || 'someone else'}’s keys, not ${ask.as.name}’s: recover with ${ask.as.name}’s recovery key`);
  const besides = new Set(ask.besides ?? []);
  let kept: string[] = [];
  let dropped: string[] = [];
  // The recovered key in hand for the whole act (0578): what each workspace says of it signed with it, nothing read.
  await identityAct('recover your identity', async () => {
    // The keys chosen from the log gathered first (0702, principle 4); refused where it shows the recovery key used.
    const choice = await recoveryChoice({ ...r.from, readRecoveryLine }, line);
    kept = keysToKeep(choice, ask.keep).filter((k) => !besides.has(k));
    dropped = choice.keys.filter((k) => !kept.includes(k));
    const undo = [...(ask.undo ?? [])].filter((k) => !besides.has(k));
    await r.recoverPerson(line, kept, undo, choice.heard);
    if (undo.length) await r.forgetRevoked(undo);
    // The backup key held, then the request for a new settings key kept, before anything that may stop (backupsHeld,
    // settingsKeyAsked): whatever of your settings syncs from here on finds both.
    r.backupsHeld?.(backupsOfLine(line));
    await r.settingsKeyAsked?.([...new Set([...dropped, ...besides])]);
    // This computer's signing key was made anew (0453, H1): each copy started again, saying it as it starts.
    await r.restart();
  });
  // Your settings' key made anew: a device that may be in someone else's hands had it (0454).
  await r.settingsKeyAnew([...new Set([...dropped, ...besides])]).catch((e: Error) => r.log(`your settings' key: ${e.message}`));
  void r.serversTold().catch((e: Error) => r.log(`your servers: ${e.message}`));
  await r.accountLeft().catch((e: Error) => r.log(`your account: ${e.message}`));
  // Your sealed spaces opened with your backup key: the lockboxes for devices let go of, or whose keys are gone, open
  // nothing here, and a device of yours that reads them may be none of those left (0806, step 0).
  const spaces = await r.spacesReopened(backupsOfLine(line)).catch((e: Error) => {
    r.log(`your sealed spaces: ${e.message}`);
    return 0;
  });
  if (spaces) r.log(`what is sealed for you opened again with your backup key in ${spaces} workspace${spaces === 1 ? '' : 's'}`);
  return { id: who.id, name: who.name, kept, dropped };
}
