// The run contract's base (0326): its version and the kinds' (RUN_KINDS), ids, what a component asks the person
// for (credentials declared), the component itself (defineRunComponent) and the helpers every kind may use.
import type { Acknowledgment } from '@kuraa/kernel';
import type { Engine, Environment, Renderer, Tool } from './code.js';
import type { Device } from './devices.js';
import type { FormatService } from './formats.js';
import type { ReferenceSource } from './references.js';
import type { Sync } from './syncs.js';
import type { VoiceSource } from './voices.js';

export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa/kernel';

/** A point's version, as people and manifests write it: '1.1'. */
export type PointVersion = `${number}.${number}`;

/**
 * The points run-kit describes (0403), each at its version, `major.minor`: the one place a version of them is written.
 * RUN_KINDS is read from here; what each minor added is said where it was added (`@since run.<kind> 1.n`). The run
 * contract's own version (RUN_API_VERSION) is no point: it goes in a later step of 0403. The services' kinds (syncs,
 * references, devices, voices) keep these ids until they move to their consumers' points.
 */
export const POINTS = Object.freeze({
  'kuraa.run.code': '1.0',
  'kuraa.run.syncs': '1.0',
  'kuraa.run.references': '1.0',
  'kuraa.run.devices': '1.1',
  'kuraa.run.voices': '1.1',
  'kuraa.run.formats': '1.0',
} as const satisfies { readonly [id: string]: PointVersion });

/** A point's version as numbers: '1.1' → { major: 1, minor: 1 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}

/**
 * The run contract's major version: of its base (0326: the component's shape, ids, credentials declared,
 * acknowledgments, the helpers), bumped whenever the base changes incompatibly; a component written for another is
 * refused. Each kind of component has a version of its own besides (RUN_KINDS), so that a change to one refuses only
 * the components that bring it. 4 since 0326: the kinds' versions, the Node-only helpers in `@kuraa/run-kit/node`, the
 * Pandoc Lua filters engine-r's. 3 since 0298: what a component asks the person for is declared one way by every kind
 * (`CredentialDeclaration`). 2 since 0242: a device draws a document's comments. Members marked `@since 1.n` to `3.n`
 * were added before 4 and are all there, in the base and in every kind's 1.0.
 */
export const RUN_API_VERSION = 4;
/**
 * The base's minor version (0196; RUN_API_VERSION is its major): bumped by what is added to the base, each addition
 * marked `@since 4.n`. A component written for 4.n (`defineRunComponent` stamps the kit's) is refused by a host whose
 * minor is older.
 */
export const RUN_API_MINOR = 0;

/**
 * The kinds of run component, each with its own `major.minor` (0326): what a component brings is checked against
 * these, and only that. The major is bumped by a change that breaks components of the kind, the minor by what is added
 * (marked `@since run.<kind> 1.n`). `code`: engines, environments, tools and renderers, which meet through processes,
 * policies and packages, and runs (`RunRecord`, the `runs` service).
 */
export const RUN_KINDS = {
  code: versionParts(POINTS['kuraa.run.code']),
  syncs: versionParts(POINTS['kuraa.run.syncs']),
  references: versionParts(POINTS['kuraa.run.references']),
  devices: versionParts(POINTS['kuraa.run.devices']),
  voices: versionParts(POINTS['kuraa.run.voices']),
  formats: versionParts(POINTS['kuraa.run.formats']),
} as const;

/** A kind of run component (RUN_KINDS). */
export type RunKind = keyof typeof RUN_KINDS;

/** Which kind each of a component's lists is (RunComponent's `engines` … `voices`). */
export const RUN_KIND_OF = {
  engines: 'code',
  environments: 'code',
  tools: 'code',
  renderers: 'code',
  syncs: 'syncs',
  references: 'references',
  devices: 'devices',
  voices: 'voices',
  formats: 'formats',
} as const satisfies Record<string, RunKind>;

/**
 * The id of a tool, a sync, a renderer, a reference source, a device or a voice source: it names folders, files and
 * the API's paths.
 * One of Kuraa's own is lower-case letters, digits and dashes ('zotero'); one from elsewhere is its publisher's, a
 * dot, and its own (0196: 'acme.mendeley'), so that components nobody coordinated do not take each other's ids.
 */
export const RUN_ID = /^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/;

// ---------------------------------------------------------------------------
// Credentials (decision 0298, step 3)
//
// What a component asks the person for to reach something of theirs outside Kuraa: a reference library's key, a
// device's pairing, a voice service's key, an online copy's token for its site. Declared by the component, one way for
// every kind: the core keeps it on this computer beside the person's key, never in a workspace; shares it among their
// computers where they say so (0206), sealed; and shows one row for it in Settings, the same for every kind. The
// component checks what was entered, and is given what was kept wherever it reaches the person's things.

/** Whose account a credential reaches, as people know it; and whatever more the component keeps with it. */
export interface CredentialAccount {
  name: string;
}

/** What the host gives a component checking a credential. */
export interface CredentialContext {
  /** A folder of its own on this computer for what it keeps with the credential (made before it is given), removed with it. */
  cacheDir: string;
  log(message: string): void;
}

/** What a component asks the person for (0298). @since 3.0 */
export interface CredentialDeclaration<A extends CredentialAccount = CredentialAccount> {
  /** What is entered ('API key', 'One-time code', 'Token'), an example of one, and how to get one (with which permissions). */
  label: string;
  placeholder?: string;
  help?: string;
  /** What having it lets Kuraa do there, said before it is entered ('read and change everything in your reMarkable cloud'). */
  reach?: string;
  /** A name entered with it, where the service takes one (a git host's user name); absent: none is asked. */
  user?: { label: string; placeholder?: string };
  /**
   * Whether it may go to the person's other computers (0206), sealed in their settings' store when they say so:
   * `true`, as a key, the same anywhere, may; `'if-allowed'`, only where they allow it first (a pairing the device's
   * account may count as one device, and refuse on another). Absent: no, it stays on the computer it was given to.
   */
  travels?: boolean | 'if-allowed';
  /**
   * One for each site, not one for the component (an online copy's token, by the site its address is on): kept and
   * shown by site, entered where an address of that site is.
   */
  perSite?: boolean;
  /**
   * Check what was entered: what to keep (what was entered, or what it was exchanged for, as a one-time code is for a
   * pairing), and whose account it is. Throws, in words for people, if it is not one.
   */
  check(entered: { secret: string; user?: string; site?: string }, ctx: CredentialContext): Promise<{ credential: string; account: A }>;
}


// ---------------------------------------------------------------------------
// Components

export interface RunComponent {
  /** The major version of the contract it was written for (RUN_API_VERSION); stamped by defineRunComponent. */
  apiVersion: number;
  /** The minor version of the contract it was written for (0196); stamped by defineRunComponent. Absent, 0. */
  apiMinor?: number;
  /** The version of each kind of the contract it was written for (0326: RUN_KINDS), as `major.minor`; stamped by defineRunComponent. */
  kinds?: { [kind in RunKind]?: string };
  name: string;
  /** Languages. */
  engines?: Engine[];
  /** Places to run processes. */
  environments?: Environment[];
  /** Toolchains processes may use, downloaded on request (decision 0045). */
  tools?: Tool[];
  /** Places the workspace keeps a copy and syncs with: the online copy (decision 0059). */
  syncs?: Sync[];
  /** Renderers of documents that need no environment (decision 0107). */
  renderers?: Renderer[];
  /** Reference libraries people cite from, by their own credential (decision 0177). */
  references?: ReferenceSource[];
  /** Devices people send documents to, by their own pairing (decision 0181). */
  devices?: Device[];
  /** What the host does for shown types beyond serving their bytes (decision 0219: office documents). @since 1.2 */
  formats?: FormatService[];
  /** Voices that read aloud (decision 0254). @since 2.2 */
  voices?: VoiceSource[];
  /**
   * The open-source projects it rests on, for Settings › Acknowledgments (0267): a library it brings, or a program it
   * runs where it is installed (`group: 'programs'`). Shown while it is loaded. @since 3.0
   */
  acknowledges?: Acknowledgment[];
}

/** The kit's version of every kind, as defineRunComponent stamps them. */
const KIND_STAMPS = Object.fromEntries(Object.entries(RUN_KINDS).map(([k, v]) => [k, `${v.major}.${v.minor}`])) as { [kind in RunKind]: string };

export function defineRunComponent(component: Omit<RunComponent, 'apiVersion' | 'apiMinor' | 'kinds'>): RunComponent {
  return { apiVersion: RUN_API_VERSION, apiMinor: RUN_API_MINOR, kinds: { ...KIND_STAMPS }, ...component };
}

// ---------------------------------------------------------------------------
// Helpers for components

/** A size as policies give them ('2g', '512m', '100k', or bytes), in bytes; null if it is not one. */
export function parseSize(size: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?)b?\s*$/i.exec(size);
  if (!m) return null;
  return Math.floor(Number(m[1]) * 1024 ** ' kmgt'.indexOf((m[2] || ' ').toLowerCase()));
}
