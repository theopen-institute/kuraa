// What the sync core asks of the host it syncs (0601 §5 step 6): the peer layer is given one (Peers' `host`), and takes
// nothing else of it. Kuraa's `Host` is one; a host that carries less (the notes app's, 0601) is another, giving what
// it has: no runner where it runs nothing. What the host gives of its own beside (its live editing, its devices' data)
// is given apart, each made from what the peer layer gives (Peers' `given`: PeerRooms, PeerData).
import type { DocumentType } from '@kuraa-writer/kernel';
import type { RoomMessage } from '@kuraa-writer/session/server';
import type { DeviceBudget } from '../budget.js';
import type { MergeOutcome } from '../merging.js';
import type { Repository } from '../repository.js';
import type { Runner } from '../runner.js';
import type { Spaces } from '../spaces.js';
import type { Turn } from '../base/serial.js';
import type { GateResult } from './gate.js';
import type { PastVersionsFacts, PastVersionsSetting } from './letGo.js';
import type { PersonKeys } from './person.js';
import type { MemberRecord } from './records.js';

/** What its person dismissed in a workspace's Health, kept in their settings, so on all their devices (1157). */
export interface DismissedLines {
  dismissed(workspace: string): Promise<string[]>;
  /** False where it could not be kept there. */
  dismiss(workspace: string, change: string): Promise<boolean>;
}

export interface SyncHost {
  /** The working tree's folder. */
  readonly dir: string;
  /** The workspace's repository. */
  readonly git: Repository;
  /** The signature this host's merges are made with. */
  readonly mergeSignature: string;
  /** A copy still waiting for its history (0846: host.ts), whose fetches are counted meanwhile (0927). */
  readonly awaitingHistory?: boolean;
  /** How long work left to the device that merges it waits for its merge (0866: HostTimings.mergerStallMs). */
  readonly timings?: { readonly mergerStallMs?: number };
  /** The policy moved: this device's person may be known by it only now (1125). */
  personMayBeKnown?(): Promise<void>;
  /** One change of the repository at a time: bringing work in, moving a file between spaces. */
  serial<T>(fn: (turn: Turn) => Promise<T>): Promise<T>;
  log(msg: string): void;
  /** What is typed in the documents open here written and committed (Saving.commitAll). A host with none open has no need of it. */
  commitAll?(turn: Turn): Promise<void>;
  /** Whose device this is: their keys, beside their identity's file (PersonKeys, 0719), handed to the workspace's node. */
  readonly keys: PersonKeys;
  readonly options: {
    /** Who acts for the person across their workspaces (0613 2G): what is done with a member whose keys are lost (0454), where a hub says; else the peer layer's own. */
    person?: { lostKey(r: MemberRecord): Promise<void> };
    /** Their settings, for the lines of Health they dismissed; null while not open. A host without them keeps those on this device. */
    yourDismissed?: () => DismissedLines | null;
  };

  /** The branch checked out, or null. */
  branchName(): Promise<string | null>;
  /** Told when the repository's refs change; the function stops it. */
  onRefsChanged(fn: () => void): () => void;
  /** The commit that last changed a file, as committed. */
  committedAt(path: string): Promise<string | null>;
  /** Every file's changes not kept lately (1084), whoever made them, the latest first (not-kept.ts). */
  notKeptLately(): Promise<{ path: string; commit: string; at: number; signer: string | null }[]>;

  /** Bring a device's branch into the working tree (0066: judged by `gate`). */
  bringBranch(turn: Turn, branch: string, ref: string): Promise<MergeOutcome>;
  /**
   * A copy's own history carried onto the workspace's, `theirs` (0846): the checked-out branch moved to a commit holding
   * both. A host without it (the notes app's) merges the two as any two histories are.
   */
  carryOnto?(turn: Turn, theirs: string): Promise<{ outcome: MergeOutcome; carried: string[]; beside: string[] }>;
  /** Bring a device's work in a space into this one's. */
  bringSpace(turn: Turn, id: string, branch: string, ref: string): Promise<MergeOutcome>;
  /** Let go of every space held, their files and refs (`also`: other prefixes of theirs): a carrier's (0073, step 4). */
  dropSpaces(turn: Turn, also?: readonly string[], only?: ReadonlySet<string>): Promise<number>;
  /** Let go of the workspace's branches and their files: a server of a sealed workspace's (0757). */
  dropBranches(turn: Turn): Promise<number>;
  /** Where no ref is left, every object let go of, with what the index still lists: a server of a sealed workspace's (0868). */
  dropUnreached(turn: Turn): Promise<number>;
  /** Make a merge's tree again, of two commits. */
  remakeMergeTree(a: string, b: string): Promise<string>;
  /**
   * Put back changes a merge of this branch's (a space's, where one is said) kept out by what was here then, which
   * count (1039, the gate's 2: bringing.ts, restoreCounted): a commit on the merge, signed here, with each file as the
   * plain merge has it, brought into the branch as work is. Whether it made one. A host without it puts none back.
   */
  restoreRefused?(turn: Turn, branch: string, merge: string, changes: { commit: string; path: string }[], space?: string | null): Promise<boolean>;
  /** Who may change what, where work comes in (0066): set by the peer layer while it runs. */
  gate: ((x: string | null, y: string, space?: string | null, o?: { ours?: boolean }) => Promise<GateResult>) | null;

  /** The workspace's spaces (0066): each file's, and each space's ref. */
  readonly spaces: Pick<Spaces, 'entries' | 'refOf'>;
  /** The space a file is in, or null. */
  spaceOf(path: string): string | null;
  /** Move a file into a space, or out of one (null). */
  moveToSpace(path: string, target: string | null): Promise<void>;

  /** Why a folder as it was at a commit makes no book to publish (1159), or null. A host without it publishes no folders. */
  noBookAt?(version: string, folder: string): Promise<string | null>;

  /** The type of a file, by its name. */
  typeFor(path: string): DocumentType | undefined;
  /** The document a path is kept beside (its comments, its own files), or null: not counted apart (0938). None: none is known. */
  belongsTo?(path: string): string | null;
  /** Tell the sessions with a file open. */
  broadcastPath(path: string, message: RoomMessage): void;
  /** What this device saves (0389). */
  readonly budget: Pick<DeviceBudget, 'budget' | 'onBudget'>;
  /** The device's own state (device.ts, 0831 R7): where its node notes past versions' facts for Health. None: noted nowhere. */
  readonly device?: { readonly pastVersions: PastVersionsFacts };
  /** The device's setting for past versions (0756), as its hub keeps it for its person: its node follows it. None: kept. */
  readonly pastVersions?: PastVersionsSetting;

  /** Its renderers, where it has any: whether a document published is made a page (pathRules.ts). */
  readonly runner?: Pick<Runner, 'standaloneFor'>;
}
