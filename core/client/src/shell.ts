// The boundary between the client and the program it runs in.
//
// The client only ever talks to a host, over HTTP and a WebSocket. A shell is
// whatever starts the page and tells it which host to use: a host serving the
// built client, the dev server, or the desktop app. Everything the app does it
// does through the host, in a browser as in the desktop app (decision 0047):
// Preferences, Open a folder…, your identity. A native shell may do a few things
// better (its own folder dialog, its menus); those are optional here, and the
// client falls back to its own where the shell has none.

import type { FirstWords } from './firstWords.js';
import type { Json } from '@kuraa-writer/feature-kit';
import type { Platform, PlatformCall, PlatformListen, PlatformReport } from '@kuraa-writer/platform-kit';
import type { AccountAskFor, AccountGrant, AccountPasskeys, AccountServer, DeviceAsking, LostCredential, PersonInfo, ServerAccountInfo } from '@kuraa-writer/core-routes';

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

/** What a window of its own is for (1016): the workspace, and what to show in it, as the window that opened it said (a tab's target). */
export interface WindowOpens {
  /** This window's own, which what it keeps for itself is kept by. */
  id: string;
  workspace?: string;
  shows: Json;
}

/** An update the desktop app holds, not downloaded, as it would no longer sync with these servers (0293). */
export interface HeldUpdate {
  version: string;
  /** Each server: its name, its workspace's, the release it last said it runs; its own key (0953), where known. */
  servers: { server: string; workspace: string; key?: string; release: string | null }[];
  /** Where its release notes are (an https address), and the notes, Markdown (0143, 0262). */
  notes: string | null;
  text: string | null;
  /** The notes of the releases between the version running and it, newest first (0296). */
  earlier: ReleaseNotes[];
}

/** What the client needs to know about its shell. A plain web page has none of the optional parts. */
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
  /** Be told when the shell's own menus ask for Settings (the desktop app's menu bar icon's Settings…, 0244). */
  onPreferences?(show: () => void): void;
  /** Be told when the shell (the desktop app) has downloaded an update (decision 0051), again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
  /** Save everything, quit and start again (the desktop app): a component removed is in use until then (0900). */
  restartApp?(): void;
  /**
   * The host alone started again, the window kept (0944 §5): every workspace saved, the components waiting put in place
   * as it starts. Resolves once its hub has started again; the page then loads itself again for their page halves.
   */
  restartHost?(): Promise<void>;
  /** Be told when the shell (the desktop app) holds an update, not downloaded, as it would leave servers behind (0293). */
  onUpdateHeld?(show: (held: HeldUpdate) => void): void;
  /** Update Anyway (0293): the update held, downloaded now. */
  updateAnyway?(): void;
  /**
   * Be told when the shell's own menus sign this window's person out (the desktop app's Accounts menu, 0554): true as
   * it begins (saving and syncing every workspace first, a while), false where it failed. Done, the page is loaded
   * again for whoever is next, or its window closes.
   */
  onSigningOut?(show: (on: boolean) => void): void;
  /**
   * The window's frame (0514): 'overlay', its title bar drawn over the page's top, the window's buttons at the upper
   * left (a Mac's): the page's row is drawn there, clear of them, and the window dragged by it. Absent: the window's own
   * title bar is above the page, or there is none (a browser's tab).
   */
  frame?: 'overlay';
  /**
   * Opened for one thing (1016: *Open in a new window*): shown at first with it alone, its panes and navigation this
   * window's own, the main window's left as they were.
   */
  opens?: WindowOpens;
  /** Another window opened for something (1016): whether it could be. Absent: this shell has one window. */
  openWindow?(o: WindowOpens): boolean;
  /** The windows of its own this window's person had as the app last quit (1137), given once; none while it is out of sight. */
  windowsBefore?(): Promise<WindowOpens[]>;
  /** What this window, one of its own, shows now (1137): what it is opened with again. */
  windowShows?(o: WindowOpens): void;
  /** The words of the app's own first and closing pages in the language chosen (1155), for the next time they show; null, their own English. */
  keepWords?(words: FirstWords | null): void;
  /**
   * What this device offers (0369): the app's services as it reports them (the system's spell checker and voices, the
   * desktop app's on a Mac), and the browser's own. None: it offers nothing.
   */
  platform?: Platform;
  /**
   * Be told how many edits to the open document are not yet sent to the host, as that changes: the
   * page in a browser asks before its tab is closed with any (0136). The desktop apps take none
   * of this: nothing keeps their window from closing.
   */
  unsent?(count: number): void;
  /**
   * Be told how many workspaces are still opening, or being copied here, as that changes: the page in a browser
   * asks before its tab is closed while any are (0531). Like `unsent`, the desktop apps take none of this.
   */
  opening?(count: number): void;
  /**
   * Signed in to a server from a browser (0170): this page is the person's server device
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
  };
}

/** What a folder is being chosen for: to open as a workspace, for new workspaces, or for packages and tools (the platform's `pick.folder`, 0369). */
export type { FolderPurpose } from '@kuraa-writer/platform-kit';

/** You on this computer, a credential kept here, a device asking to be yours (0035, 0454), and your account on a server (0611, 0643): their routes' definitions' (0831 R10e). */
export type { AccountAskFor, AccountGrant, AccountPasskeys, AccountServer, DeviceAsking, LostCredential, PersonInfo, ServerAccountInfo };

/**
 * Your identity in a server's control (0611, 0643): an account there, made on the server's own page with a passkey, and
 * each device signed in by that passkey used on the page (an ask, approved there, its code given back here); and Move…
 * both ways, from this device to the server, and back. Each act answers an error message where it failed.
 */
export interface AccountShell {
  /** The server keeping your identity, where one does; else null. */
  get(): Promise<ServerAccountInfo | null>;
  /** What a server says of its accounts, by its address as typed; an error message where it keeps none. */
  server(address: string): Promise<AccountServer | string>;
  /**
   * An ask, for the server's page to approve by your passkey: at `server` (signing in, moving in), else at the one
   * keeping your identity. The page's address to open, and the ask's id; `hash`, that of the secret kept here.
   */
  ask(o: { server?: string; for: AccountAskFor; hash: string }): Promise<{ id: string; url: string; server: string } | string>;
  /** A passcode mailed to a new address for your account. */
  passcode(email: string): Promise<{ id: string } | string>;
  /** The passcode typed: a proof the address is yours. */
  confirm(id: string, code: string): Promise<{ proof: string } | string>;
  /** `again`: signing in again on this device (0433), as the identity kept here only. */
  signIn(o: { server: string; grant: AccountGrant; again?: boolean }): Promise<string | null>;
  /** Your identity moved from this device, which keeps it, to an account on the server. */
  moveIn(o: { server: string; grant: AccountGrant }): Promise<string | null>;
  /** The account's address changed, the new one proved (`proof`). */
  changeEmail(o: { proof: string; grant: AccountGrant }): Promise<string | null>;
  /** Your identity taken back from the server to this device; whether a new recovery key was made, and whether the server kept the account all the same. */
  moveOut(grant: AccountGrant): Promise<{ recoveryMade: boolean; leftOnServer?: string } | string>;
  /** Your account's passkeys (0702), and whether a passcode mailed to you adds one; an error message where not. */
  passkeys(): Promise<AccountPasskeys | string>;
  /** A link to add a passkey with, for your browser to open. */
  passkeyLink(): Promise<{ url: string } | string>;
  /** A passkey removed, approved on the server's page: the passkeys after. */
  removePasskey(id: string, label: string): Promise<AccountPasskeys | string>;
  /** Whether a passcode mailed to you adds a passkey, approved on the server's page: the passkeys after. */
}

/** You on this computer: kept by the host, where it listens only on this computer (hostPerson.ts). */
export interface PersonShell {
  /** What happens once your identity is made or imported. */
  afterChange: string;
  get(): Promise<PersonInfo>;
  /** Make your identity; an error message, or null. */
  create(name: string): Promise<string | null>;
  /** Your identity in a server's control (0611), where this host can keep one. */
  account?: AccountShell;
  /**
   * This device asking the one holding your identity to vouch for it (0454): four words shown here, typed there. Once
   * paired, your identity's public half is here, and this device's key vouched for.
   */
  pairing: import('./apiTypes.js').PairingSource;
  /**
   * The device showing these words, typed on the device holding your identity (0454), asking to be yours: what it is
   * called and its key, for you to answer by `answer` (0473 W4: nothing is signed for it before), or an error message.
   */
  addDevice(words: string): Promise<DeviceAsking | string>;
  /**
   * A device's request answered (0473 W4): yes, what it is called and its signing key once it is yours (or keeps your
   * identity); no, null; or an error message.
   */
  answer(asking: string, yes: boolean): Promise<{ key: string; name: string } | null | string>;
  /**
   * This device asking to keep your identity (0454: Move…): four words shown here, typed on the device keeping it now,
   * which moves it to a key made here. Once paired, it is kept here.
   */
  moving: import('./apiTypes.js').PairingSource;
  /** The device showing these words, asking to keep your identity (0454): what it is called, for you to answer by `answer` (0473 W4), or an error message. */
  move(words: string): Promise<DeviceAsking | string>;
  /**
   * Remove one of your devices by revoking its signing key (0433); `elsewhere`: it may be in someone else's hands, so
   * the links it holds are closed (no workspace's secret, 1056, and no key of yours, 1058, is made anew). An error message, or null.
   */
  revoke(key: string, elsewhere?: boolean): Promise<string | null>;
  /** Put your recovery key on the clipboard, to keep somewhere safe: null once there, else why not. */
  copyRecovery(): Promise<string | null>;
  /** Your recovery key, where it is still on this device, to recover with at once (0435); else null. */
  recoveryLine(): Promise<string | null>;
  /** You kept the recovery key elsewhere: remove it from this computer; an error message, or null. */
  recoverySaved(): Promise<string | null>;
  /** Your backup key's X-Wing half named once (0806), with the recovery key pasted, or the one on this device; an error message, or null. */
  nameBackupXwing(line?: string): Promise<string | null>;
  /** Whose a recovery key is, and the signing keys workspaces know to be theirs; or an error message. */
  /**
   * Whose a recovery key is, and the keys to keep (0702, H3): every key vouched for along the identity's log, `suggested`
   * those ticked at first, `vouched` when each was vouched for; an error message where the key was used before.
   */
  previewRecovery(line: string): Promise<{ id: string; name: string; keys: string[]; suggested?: string[]; vouched?: { key: string; by: string; at: number }[]; revoked?: { key: string; names: string[] }[] } | string>;
  /**
   * Recover your identity with its recovery key, keeping `keep` as yours (among those previewRecovery offers; none given,
   * those it suggests: 0708); an error message, or null.
   */
  recover(line: string, keep: string[], undo?: string[]): Promise<string | null>;
  /** The credentials kept here, which travel to your devices (0454: a recovery's list to end with). */
  credentials(): Promise<LostCredential[]>;
  /** A server made one of your devices by its address (0702): its name and a one-time link for a passkey there; or an error message. */
  makeServerDevice(address: string): Promise<{ link: string; name: string } | string>;
  /**
   * Say, by your identity here, what one of your keys is among your devices (0550: a browser approved before that was
   * signed), and the server device it signs in through; in how many workspaces it was said, or an error message.
   */
  nameKey(key: string, name: string, server: string | null): Promise<number | string>;
  /** Your new name said by your identity in your workspaces (0578: `nameToSay`), asking that it is you; an error message, or null. */
  sayName(): Promise<string | null>;
  /** Your own key named by your identity (1041: `keyToConfirm`), asking that it is you; an error message, or null. */
  confirmKey(): Promise<string | null>;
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
  /** The window was opened for one thing (1016): `Shell.opens`. */
  opens?: WindowOpens;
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
  leave(): Promise<void>;
  /** Back to this app's own workspaces (from the launcher); also how the client reconnects. */
  home(): Promise<void>;
  /** Called when the app's own menus ask for Settings (its menu bar icon's). */
  onPreferences?(show: () => void): void;
  /** Called when the desktop app has downloaded an update (decision 0051), and again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
  /** Save everything, quit and start again (0900). */
  restartApp?(): void;
  /** The host alone started again, the window kept (0944 §5). */
  restartHost?(): Promise<void>;
  /** Called when the desktop app holds an update, as it would leave servers behind (0293). */
  onUpdateHeld?(show: (held: HeldUpdate) => void): void;
  /** Update Anyway (0293). */
  updateAnyway?(): void;
  /** Called as the app's Accounts menu signs this window's person out (true), and where that failed (false). */
  onSigningOut?(show: (on: boolean) => void): void;
  /** The window's frame (0514): 'overlay', its title bar over the page's top (a Mac's). */
  frame?: 'overlay';
  /** A window of its own for something (1016): the app's own pages alone. */
  openWindow?(o: WindowOpens): boolean;
  /** Those there were as the app last quit, and what this one shows now (1137). */
  windowsBefore?(): Promise<WindowOpens[]>;
  windowShows?(o: WindowOpens): void;
  /** The words of its own first and closing pages, kept (1155). */
  keepWords?(words: FirstWords | null): void;
}

/**
 * What an app offers of the platform's services (0369), as `window.kuraaPlatform`, put in its page before the page's
 * own scripts: the device's, apart from how the page reaches its host (the ShellBridge, a desktop app's alone), so the
 * iOS app gives it as the desktop app does. Each service it gives, by name, at the version its side speaks
 * (`{ spelling: "1.0", speech: "1.0" }`, each `major.minor`, 0403); and one call to any of them (a service, a method, its arguments). The page makes the
 * catalog features are given from these (feature-kit's `makePlatform`); a browser has none.
 */
export interface PlatformBridge {
  report: PlatformReport;
  call: PlatformCall;
  /** The app telling the page of a service's events (0369, step 4: a menu bar item chosen); absent where it tells none. */
  on?: PlatformListen;
}
