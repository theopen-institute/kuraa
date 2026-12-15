// The host's HTTP API's answers and requests, as the client reads and sends them (api.ts's).
import type { MadeFrom } from '@kuraa-writer/run-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { Theme } from '@kuraa-writer/theme-kit';

/** Your settings as the hub keeps them (0205): each absent where never set. */
export interface YouSettings {
  name?: string;
  email?: string;
  color?: string;
  /** Formats whose formatting as you type you turned off, by id. */
  editorsOff?: string[];
  /** Exceptions to that (0662): by workspace, each format's formatting as you type on or off there. */
  editingIn?: Record<string, Record<string, boolean>>;
  /** Features you hid, by id. */
  /** The features for you (0417 §10: a person's) switched on or off, by id; one not named as its manifest's `onByDefault` says. */
  personFeatures?: Record<string, boolean>;
  /** Exceptions to that (0657): by workspace (its id where it syncs, else its id on the hub's list), each feature on or off there. */
  personFeaturesIn?: Record<string, Record<string, boolean>>;
  /** The formatting bar over the text, on a computer (0396): shown (absent: shown). */
  formatBar?: boolean;
  /**
   * Your shortcuts (0526): by slot (`core:settings`, `<feature>:<command>`, `editor:<its key>`), the keys you gave it, as
   * key bindings write them ('Mod-Shift-b'), or '' for none. Absent, or empty: every key as at first.
   */
  shortcuts?: Record<string, string>;
  /** Your name given as the author of the files you export, where a document names none (0458): yes (absent: yes). */
  nameInFiles?: boolean;
  /** Each feature's settings for you (0205, part 4), by its id; null in a change: taken away. */
  features?: Record<string, Record<string, Json> | null>;
  /**
   * Those set otherwise for a workspace (0669): by workspace (as `personFeaturesIn` names them), then by feature, what
   * differs from your default there (null: taken away there); a feature's null in a change: none set otherwise there.
   */
  featuresIn?: Record<string, Record<string, Record<string, Json | null> | null>>;
  /** Names for keys of yours no device names (0454: a browser's present key), by key; shown among your devices. */
  keyNames?: Record<string, string>;
  /** Which server each browser signs in through (0533): a browser's present key, by key, and its server device's key there. */
  browserServers?: Record<string, string>;
  /** The device keeping your identity (0454), by its signing key: a word your devices say to each other, not a proof. */
  identityHolder?: string;
  /** The workspaces as you arranged them (0463), the first first, the first nine ⌘1 to ⌘9 (0532): each a workspace's ref (workspaceKeys.ts). */
  workspaceOrder?: string[];
  /** The theme you chose (0471, step 5): a host's, one of yours or one that comes with the app (0558), with the theme then; or the app's own. */
  theme?: { from: 'host' | 'own' | 'kuraa'; id: string; theme: Theme } | { from: 'app' };
}
/** A tool (TeX, say): downloaded on request, kept once per computer (the host's tools.ts). */
export interface ToolInfo {
  id: string;
  label: string;
  description: string;
  version: string;
  downloadBytes: number;
  state: 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';
  progress: string | null;
  error: string | null;
  size: number | null;
  installedAt: string | null;
  /** Why it cannot be downloaded here (no build for this kind of computer). */
  unavailable: string | null;
  note: string | null;
  parts: { label: string; added: number } | null;
  /** Fetched by the host itself (pandoc, Typst: 0135): downloadable whether or not code runs there. */
  always?: boolean;
  /** The feature it comes with, or the format (0427 §6): Settings lists it in that one's row. */
  component?: string | null;
}
export interface ToolsInfo {
  /** People here may download tools and remove them. */
  allowInstalls: boolean;
  arch: string | null;
  tools: ToolInfo[];
}
/** How a document imported from another workspace stands against it (0415, step 2), as the hub says. */
export interface ImportStanding {
  /** The workspace it is from, by the hub's id, and where the document is in it now. */
  workspace: { id: string; name: string };
  path: string;
  commit: string;
  /** When the document last changed there. */
  changedAt: string | null;
  /** Whether it has changed there since it was imported (or last updated). */
  newer: boolean;
  /** Whether this person may change the import, to update it. */
  mayUpdate: boolean;
}


/**
 * What this device signed (0743, step 5: GET /api/person/signed): its signer's log since it started, of this device's
 * key and your identity's: counted by role, kind and key, and the last few hundred asks.
 */
export interface SignedLogInfo {
  since: number;
  counts: { role: 'identity' | 'device'; kind: string; key: string; signed: number; refused: number }[];
  recent: { at: number; role: 'identity' | 'device'; kind: string; key: string; refused?: string }[];
}







/**
 * The lost identity this one took the place of on this device (0752): what was carried over from it, and its workspaces
 * here, each with its place there (owner: to found again; in: to be invited back; yours: done; out, or null: nothing).
 */
export interface SucceedsInfo {
  name: string;
  carried: { at: number; settings: number; themes: number; credentials: number } | null;
  /** `admins`, where it was in one otherwise (0753): whom to ask to invite you back in your place. */
  workspaces: { id: string; name: string; dir: string; place: 'owner' | 'in' | 'out' | 'yours' | null; admins?: string[] }[];
}


/** A document linked to something outside the workspace (0191), and how it stands: as the host's outside-links.ts. */
export interface OutsideLinkView {
  path: string;
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /** What it is linked to, in its feature's words (0329): the banner's few, and in full on hovering. */
  label: string;
  about: string;
  /** Its name, shown beside the banner's words where it has no page of its feature's: a notebook's, where known. */
  name: string | null;
  /** Kept in step both ways; else from there only, and read only here. */
  both: boolean;
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
  /** An import (pinned, 0415 step 2): how it stands against its source, where this device holds that; the page's own, asked of the hub. */
  standing?: ImportStanding | null;
  why?: string[];
  at?: string;
  /** Where it is, as a page of the feature that keeps it (the Library's item a note is on): the banner's link to it. */
  shownAt?: { feature: string; page: string; arg: Json; label: string };
}
/** How a credential stands for being on all your computers (0206). */
export interface CredentialSharing {
  travels: boolean | 'if-allowed';
  /** Whether it goes to all your computers: as you said, or its component's word (0440: on for one that travels, off for one that asks first). */
  allowed: boolean;
  /** Whether it is sealed in your settings now. */
  shared: boolean;
  why: string | null;
}

/**
 * A credential a component asks for (0298), as Settings shows it: what it is for, what is entered, whose account it
 * reaches (never the credential), and how it stands for sharing (0206).
 */
export interface CredentialView {
  /** What it is kept and named by: `features.device-remarkable/pairing`, `features.references-zotero/key`, `online/github.com`. */
  name: string;
  kind: 'backups' | 'features';
  /** Its component's id and name, and what it is called here (for one by site, with the site). */
  component: string;
  componentLabel: string;
  label: string;
  description: string;
  /** For one by site (an online copy's token): the site, as people read it. */
  site?: string;
  credential: { label: string; placeholder: string | null; help: string | null; reach: string | null; user: { label: string; placeholder?: string } | null };
  account: { name: string; limits?: string } | null;
  sharing: CredentialSharing | null;
  /**
   * In a browser signed in to a server (0539): whether it is kept here (the server's, for you), and whether your
   * computers share one, sealed for them alone; absent anywhere else.
   */
  serverDevice?: { here: boolean; onComputers: boolean };
}

export interface CredentialsInfo {
  /** Credentials are added here: the host manages its person (0047), or is a server device that keeps some (0382, 0385). */
  canConnect: boolean;
  /** A server device (0382, 0385): what is added is kept there, where the server can read it. */
  onServer?: boolean;
  credentials: CredentialView[];
  /** Asked with an address: the names kept for that address's site (one for each component that keeps one by site). */
  forUrl?: string[];
}

/** How a personal backup of this workspace stands (0422; an online copy's git server before it, 0059): what the warning reads. */
export interface SyncTargetInfo {
  name: string;
  /** Where, with any password left out. */
  url: string;
  lastSync: string | null;
  error: string | null;
  /** What kind of error that is (0325), where the page has words for it. */
  errorKind?: string;
  /** Failing: since when (ms since 1970), and how many syncs in a row (0782). */
  failingSince?: number;
  failures?: number;
  busy: boolean;
  /** Saves here it does not have yet (as far as this device knows); null if unknown. */
  pending?: number | null;
}


/** A format by its id: Kuraa's own, or one a renderer on the host describes (0196, step 9). */
export type RenderFormat = string;
/** A document's latest render in one format (the host's renders.ts). */
export interface RenderState {
  path: string;
  format: RenderFormat;
  state: 'rendering' | 'done' | 'failed';
  message: string;
  progress: string | null;
  log: string;
  by: string | null;
  startedAt: string;
  finishedAt: string | null;
  /** The latest output, and what it was made from (0081; absent on renders from before). */
  output: { at: string; size: number; madeFrom?: MadeFrom } | null;
  /** A tool the document needs that this computer lacks, and people may download. */
  needs?: { tool: string; label: string; downloadBytes: number } | null;
}
export interface RenderInfo {
  /** Formats the document can be rendered to here; none if it cannot be. */
  formats: RenderFormat[];
  /** Each of them as people see it and as its output is named (0196, step 9); absent from a host of an earlier release. */
  described?: { id: RenderFormat; label: string; extension: string; mediaType: string }[];
  /** Why it cannot be rendered now, if it cannot. */
  unavailable: string | null;
  renders: RenderState[];
}




/** A pairing code shown (0171): waiting for the other computer, or how it ended. */
export type PairingState = 'waiting' | 'paired' | 'expired' | 'refused' | 'cancelled';
export interface PairingOffer { id: string; code: string; expires: number }
/** Where a pairing code comes from and is watched: for an invite link, or your identity. */
export interface PairingSource {
  start(): Promise<PairingOffer>;
  state(id: string): Promise<PairingState>;
  cancel(id: string): Promise<void>;
}

/** A block's drawing the page sends the host to keep (blockDrawings.ts). */
export interface KeptDrawing {
  language: string;
  text: string;
  renderer: string;
  version: string;
  svg: string;
}
