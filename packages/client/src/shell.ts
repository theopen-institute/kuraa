// The boundary between the client and the program it runs in.
//
// The client only ever talks to a host, over HTTP and a WebSocket. A shell is
// whatever starts the page and tells it which host to use: a host serving the
// built client, the dev server, or the desktop app. Everything the app does it
// does through the host, in a browser as in the desktop app (decision 0047):
// Preferences, Open a folder…, your identity. A native shell may do a few things
// better (its own folder dialog, its menus); those are optional here, and the
// client falls back to its own where the shell has none.

import type { Spelling } from '@kuraa/editor-kit';
import type { SpokenPassage, SystemSpeech, SystemVoice } from '@kuraa/feature-kit/client';

/** A release's notes (0262): its version, its page (an https address) if it says, and the notes, Markdown. */
export interface ReleaseNotes {
  version: string;
  url: string | null;
  text: string;
}

/**
 * An update the desktop app has downloaded (0051): its version, its page (0143), its notes if it has them (0262), and
 * the notes of the releases between the version running and it, newest first (0296).
 */
export interface UpdateReady {
  version: string;
  url: string | null;
  text: string | null;
  earlier: ReleaseNotes[];
}

/** What the client needs to know about its shell. A plain web page has none of the optional parts. */
/** An update the desktop app holds, not downloaded, as it would no longer sync with these servers (0293). */
export interface HeldUpdate {
  version: string;
  /** Each server: its name, its workspace's, the release it last said it runs. */
  servers: { server: string; workspace: string; release: string | null }[];
  /** Where its release notes are (an https address), and the notes, Markdown (0143, 0262). */
  notes: string | null;
  text: string | null;
  /** The notes of the releases between the version running and it, newest first (0296). */
  earlier: ReleaseNotes[];
}

export interface Shell {
  /**
   * The shell started this host and supplies its address and token, so Settings
   * does not offer to change them.
   */
  managesHost: boolean;
  /** Leave this workspace and go back to the shell's start screen (native shells). */
  leave?(): void;
  /** On a hub, the workspace to open first (the shell opened or added it). */
  workspace?: string;
  /**
   * Connect again with the address and access code the shell has now (a shell
   * that runs the host knows them): after the host turned the access code down.
   */
  reconnect?(): void;
  /** A folder the person picks with the shell's own dialog, or null; without it, the client's FolderPicker. */
  chooseFolder?(purpose: FolderPurpose): Promise<string | null>;
  /** Be told when the shell's own menu asks for Preferences (the desktop app's ⌥⌘,). */
  onPreferences?(show: () => void): void;
  /** Be told when the shell's own menu asks to open a folder (the desktop app's ⌘O). */
  onOpenFolder?(show: () => void): void;
  /** Be told when the shell's own menu asks for the Markdown and shortcuts sheet (the desktop app's Help menu). */
  onHelp?(show: () => void): void;
  /** Be told when the shell's own menu asks for a new document (the desktop app's File › New Document, ⌘N: 0156). */
  onNewDocument?(make: () => void): void;
  /** Be told when the shell (the desktop app) has downloaded an update (decision 0051), again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
  /** Be told when the shell (the desktop app) holds an update, not downloaded, as it would leave servers behind (0293). */
  onUpdateHeld?(show: (held: HeldUpdate) => void): void;
  /** Update Anyway (0293): the update held, downloaded now. */
  updateAnyway?(): void;
  /** The shell's spell checker, for the editor's own menus (a table's): the desktop app's. */
  spelling?: Spelling;
  /** The system's voices, for reading aloud (0254): the desktop app's, on a Mac. */
  speech?: SystemSpeech;
  /**
   * Be told how many edits to the open document are not yet sent to the host, as that changes: the
   * page in a browser asks before its tab is closed with any (0136). The desktop apps take none
   * of this: nothing keeps their window from closing.
   */
  unsent?(count: number): void;
  /**
   * Signed in to a server from a browser (0170): this page is the person's seat
   * there, the server keeping its access code. Who, which server, and how to see
   * their sign-in (passkeys, other browsers) or sign out.
   */
  /** Signed in to a server from this browser (0170); `shared`: as a shared or public computer, nothing kept here (0173). */
  signedIn?: {
    name: string;
    server: string;
    shared?: boolean;
    account(): void;
    signOut(): void;
    /**
     * Sign with this browser's present key (0174), opened by the person's passkey here: what the seat asked each of
     * their keys to sign (hex, by key); which key, and its signature (hex). Absent where they have none at all.
     */
    signPresent?(messages: Record<string, string>): Promise<{ key: string; signature: string }>;
  };
}

/** What a folder is being chosen for: to open as a workspace, for new workspaces, or for packages and tools. */
export type FolderPurpose = 'open' | 'workspaces' | 'data' | 'component';

/** You on this computer (the host's peers/person.ts, 0035). */
export interface PersonInfo {
  /** This computer's signing key for you: it signs the commits made here. */
  signing: string;
  /** Your identity, if it is on this computer: it vouches for your signing keys. Its ID never changes; its key may (0066). */
  identity: {
    name: string;
    id: string;
    key: string;
    /** Whether its recovery key is still on this computer, to copy somewhere safe ('here'), or not ('saved'). */
    recovery: 'here' | 'saved';
  } | null;
  /** Your signing keys the workspace knows of (this computer's among them): a lost computer's to revoke. */
  keys: { key: string; thisComputer: boolean }[];
}

/** You on this computer: kept by the host, where it listens only on this computer (hostPerson.ts). */
export interface PersonShell {
  /** What happens once your identity is made or imported. */
  afterChange: string;
  get(): Promise<PersonInfo>;
  /** Make your identity; an error message, or null. */
  create(name: string): Promise<string | null>;
  /** Keep your identity, copied from another computer (its line, or a pairing code's words); an error message, or null. */
  import(line: string): Promise<string | null>;
  /** Put your identity on the clipboard, as one line to import on another computer. */
  copy(): Promise<boolean>;
  /** Your identity shown as a pairing code (0171), for another computer to type instead of pasting it. */
  pairing: import('./api.js').PairingSource;
  /** Revoke one of your signing keys (a lost computer's); an error message, or null. */
  revoke(key: string): Promise<string | null>;
  /** Put your recovery key on the clipboard, to keep somewhere safe. */
  copyRecovery(): Promise<boolean>;
  /** You kept the recovery key elsewhere: remove it from this computer; an error message, or null. */
  recoverySaved(): Promise<string | null>;
  /** Whose a recovery key is, and the signing keys workspaces know to be theirs; or an error message. */
  previewRecovery(line: string): Promise<{ id: string; name: string; keys: string[] } | string>;
  /** Recover your identity with its recovery key, all its known keys staying yours but `drop`; an error message, or null. */
  recover(line: string, drop: string[]): Promise<string | null>;
  /** A code a browser on a server shows (0170): which server, and the key to vouch for; or an error message. */
  askServer(address: string, code: string): Promise<import('./api.js').ServerAsk | string>;
  /** Approve it, vouching for that key; an error message, or null. */
  approveServer(address: string, code: string, key: string): Promise<string | null>;
}

export const webShell: Shell = { managesHost: false };

/** The connection a shell hands the client. */
export interface ShellConfig {
  hostUrl: string;
  token: string;
  /** Suggested display name and email (the desktop app reads them from git). */
  name: string;
  email: string;
  managesHost: boolean;
  /** On a hub, the workspace to open first. */
  workspace?: string;
}

/**
 * What a native shell exposes to the page as `window.kuraa`. The desktop app's
 * preload script implements it.
 */
export interface ShellBridge {
  /** The current connection, read when the page starts, so a reload keeps it. Null on the start screen. */
  config(): ShellConfig | null;
  /** Open a folder from the start screen (the launcher), with the app's own workspaces. */
  openFolder(): Promise<void>;
  /** Resolves to an error message, or null once the client is loading. */
  join(url: string, token: string): Promise<string | null>;
  leave(): Promise<void>;
  /** Back to this app's own workspaces (from the launcher); also how the client reconnects. */
  home(): Promise<void>;
  /** A folder picked with the app's own dialog, or null. */
  chooseFolder?(purpose: FolderPurpose): Promise<string | null>;
  /** Called when the app's menu asks for Preferences. */
  onPreferences?(show: () => void): void;
  /** Called when the app's menu asks to open a folder. */
  onOpenFolder?(show: () => void): void;
  /** Called when the app's Help menu asks for the Markdown and shortcuts sheet. */
  onHelp?(show: () => void): void;
  /** Called when the app's File menu asks for a new document (⌘N). */
  onNewDocument?(make: () => void): void;
  /** Called when the desktop app has downloaded an update (decision 0051), and again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
  /** Called when the desktop app holds an update, as it would leave servers behind (0293). */
  onUpdateHeld?(show: (held: HeldUpdate) => void): void;
  /** Update Anyway (0293). */
  updateAnyway?(): void;
  /** A misspelled word's suggestions (perhaps none), or null if it is spelled right: of the app's spell checker, at once (Electron's) or once it answers (the system's, in the Tauri app). */
  spellingSuggestions?(word: string): string[] | null | Promise<string[] | null>;
  /** Add a word to the spell checker's dictionary. */
  addToDictionary?(word: string): void;
  /** The system's voices (0254): each by its id, name, language (BCP 47) and quality. */
  systemVoices?(): Promise<SystemVoice[]>;
  /** A passage said by a system voice (0254), rendered: its audio (16-bit PCM, mono, base64) and its marks, as ranges of the passage in UTF-16 units, at seconds from the start. */
  systemSpeak?(voice: string, text: string): Promise<SpokenPassage>;
}
