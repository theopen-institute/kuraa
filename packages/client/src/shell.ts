// The boundary between the client and the program it runs in.
//
// The client only ever talks to a host, over HTTP and a WebSocket. A shell is
// whatever starts the page and tells it which host to use: a host serving the
// built client, the dev server, or the desktop app. Everything the app does it
// does through the host, in a browser as in the desktop app (decision 0047):
// Preferences, Open a folder…, your identity. A native shell may do a few things
// better (its own folder dialog, its menus); those are optional here, and the
// client falls back to its own where the shell has none.

import type { Platform, PlatformCall, PlatformListen, PlatformReport } from '@kuraa-writer/platform-kit';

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
  /** Be told when the shell's own menus ask for Settings (the desktop app's menu bar icon's Settings…, 0244). */
  onPreferences?(show: () => void): void;
  /** Be told when the shell (the desktop app) has downloaded an update (decision 0051), again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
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
    /** As `signPresent` where no passkey is needed for it (opened lately, or kept for the tab); null where it is. */
    signPresentQuietly?(messages: Record<string, string>): Promise<{ key: string; signature: string } | null>;
    /**
     * This browser's box key (0583), for your settings to say, so your computers seal your settings key to it: its
     * present key, the box key and the present key's signature over it (hex). Opened by the passkey, as `signPresent`.
     */
    presentBox?(quiet?: boolean): Promise<{ key: string; box: string; proof: string } | null>;
    /**
     * Your settings key, as your computers sealed it to this browser's box (0583): what is sealed to each of your keys
     * (by key); the key (hex), or null where none sealed opens here. Opened by the passkey, as `signPresent`; `quiet`,
     * only where no passkey is needed for it (null where it is).
     */
    openSettingsKey?(sealedFor: Record<string, string>, quiet?: boolean): Promise<string | null>;
  };
}

/** What a folder is being chosen for: to open as a workspace, for new workspaces, or for packages and tools (the platform's `pick.folder`, 0369). */
export type { FolderPurpose } from '@kuraa-writer/platform-kit';

/** You on this computer (the host's peers/person.ts, 0035). */
export interface PersonInfo {
  /** This computer's signing key for you: it signs the commits made here. */
  signing: string;
  /** Your identity, if it is on this computer: it vouches for your signing keys. Its ID never changes; its key may (0066). */
  identity: {
    name: string;
    id: string;
    key: string;
    /**
     * Whether its recovery key is still on this computer, to copy somewhere safe ('here'), saved elsewhere as the person
     * said ('saved'), or neither (0453, M4: 'missing').
     */
    recovery: 'here' | 'saved' | 'missing';
    /**
     * Where this device keeps the identity's key (0454): the system's key store, its file (development), memory until
     * Kuraa closes (no key store: copy the line now), or null: nowhere here (asked for when needed). Absent: an older host.
     */
    keyHere?: 'store' | 'file' | 'memory' | null;
    /**
     * Kept here and nowhere else (0454): made, moved or recovered here, or kept only here when asked. False where it was
     * copied to several devices before: asked to be kept only here. Absent: an older host.
     */
    only?: boolean;
    /**
     * Renamed while its key is in the system's key store (0578): the new name is not yet said by it in your workspaces,
     * until you confirm it is you (`sayName`), or do anything else with your identity here.
     */
    nameToSay?: boolean;
    /**
     * When a move of your identity from this device's key, which this device never made, was seen (0702, M6): its key
     * is kept here and the move not followed, until you stop it (`stopMove`) or recover your identity.
     */
    movedWithout?: number;
  } | null;
  /**
   * Your signing keys the workspaces know of (this computer's among them), each a device of yours (0433): the names
   * your workspaces give the devices signing with it, whether it is a server seat's (held, 0174), and when one was last
   * seen (ms since 1970). A browser's, which no device signs with, named as your identity said, and `within`: the
   * seat it signs in through (its key), where said (0550).
   */
  keys: { key: string; thisComputer: boolean; names?: string[]; held?: boolean; seen?: number | null; within?: string | null }[];
  /** This device's key was revoked by your identity, from another device of yours (0433): it signs in again to come back. */
  removed?: boolean;
}

/**
 * A credential kept here, as a recovery's list says it (0454): its name as kept (`features.references-zotero/key`,
 * `online/github.com`), whose account it reaches, the component that keeps it by its name for people, the site for one
 * kept by site, and what that component says to do where it was made (0474).
 */
export interface LostCredential {
  name: string;
  account: string | null;
  label?: string;
  site?: string;
  revoke?: string;
}

/** A device asking, by the words it shows, to be yours or to keep your identity (0473 W4), until you answer it. */
export interface DeviceAsking {
  /** Names the request, for the answer. */
  asking: string;
  /** What the device is called, as its person named it. */
  name: string;
  /** Its signing key. */
  key: string;
}

/** A server keeping your identity (0611): where, and the address your account there is by. */
export interface ServerAccountInfo {
  server: string;
  email: string;
}

/** What a server says of its accounts (0611): its origin and name, the domains it keeps them for (null: any). */
export interface AccountServer {
  server: string;
  name: string;
  accounts: { domains: string[] | null; byInvitation?: boolean };
}

/** What the app asks a server's page to approve with your passkey (0643). */
export type AccountAskFor = 'sign-in' | 'act' | 'move-in' | 'move-out' | 'email';

/** Your passkey's approval on a server's page, as the app gives it (0643): the ask, the code the page showed, and the app's own secret. */
export interface AccountGrant {
  ask: string;
  code: string;
  secret: string;
}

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
  signIn(o: { server: string; grant: AccountGrant }): Promise<string | null>;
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
  emailPasskeys(on: boolean): Promise<AccountPasskeys | string>;
}

/** Your account's passkeys, as the server keeping your identity lists them (0702). */
export interface AccountPasskeys {
  passkeys: { id: string; label: string; created: number; lastUsed: number | null; byEmail: boolean }[];
  /** Whether a passcode mailed to your address adds a passkey: by your choice, or the server's admins' for everyone. */
  emailPasskeys: { mine: boolean; server: boolean };
}

/** You on this computer: kept by the host, where it listens only on this computer (hostPerson.ts). */
export interface PersonShell {
  /** What happens once your identity is made or imported. */
  afterChange: string;
  get(): Promise<PersonInfo>;
  /** Make your identity; an error message, or null. */
  create(name: string): Promise<string | null>;
  /** Keep your identity here, its line pasted (held on this device from then on); an error message, or null. */
  import(line: string): Promise<string | null>;
  /** Put your identity on the clipboard, as one line: to keep in a password manager, pasted when asked for. */
  copy(): Promise<boolean>;
  /** Your identity in a server's control (0611), where this host can keep one. */
  account?: AccountShell;
  /**
   * This device asking the one holding your identity to vouch for it (0454): three words shown here, typed there. Once
   * paired, your identity's public half is here, and this device's key vouched for.
   */
  pairing: import('./api.js').PairingSource;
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
   * This device asking to keep your identity (0454: Move…): three words shown here, typed on the device keeping it now,
   * which moves it to a key made here. Once paired, it is kept here.
   */
  moving: import('./api.js').PairingSource;
  /** The device showing these words, asking to keep your identity (0454): what it is called, for you to answer by `answer` (0473 W4), or an error message. */
  move(words: string): Promise<DeviceAsking | string>;
  /** Keep your identity on this device alone (0454: copied to several before), moved to a key made here. An error message, or null. */
  keepHere(): Promise<string | null>;
  /**
   * Stop a move of your identity this device never made (0702, M6): a move of its own at the same place, so neither
   * counts until you recover your identity with your recovery key. An error message, or null.
   */
  stopMove(): Promise<string | null>;
  /**
   * Remove one of your devices by revoking its signing key (0433); `elsewhere`: it may be in someone else's hands, so
   * each workspace it is in gets a new secret. An error message, or null.
   */
  revoke(key: string, elsewhere?: boolean): Promise<string | null>;
  /** Sign in again on this device, removed from another (0433): the words, your identity's line or your recovery key. An error message, or null. */
  again(line: string): Promise<string | null>;
  /** Put your recovery key on the clipboard, to keep somewhere safe. */
  copyRecovery(): Promise<boolean>;
  /** Your recovery key, where it is still on this device, to recover with at once (0435); else null. */
  recoveryLine(): Promise<string | null>;
  /** You kept the recovery key elsewhere: remove it from this computer; an error message, or null. */
  recoverySaved(): Promise<string | null>;
  /** Whose a recovery key is, and the signing keys workspaces know to be theirs; or an error message. */
  /**
   * Whose a recovery key is, and the keys to keep (0702, H3): every key vouched for along the identity's log, `suggested`
   * those ticked at first, `vouched` when each was vouched for; an error message where the key was used before.
   */
  previewRecovery(line: string): Promise<{ id: string; name: string; keys: string[]; suggested?: string[]; vouched?: { key: string; by: string; at: number }[]; revoked?: { key: string; names: string[] }[] } | string>;
  /** Recover your identity with its recovery key, all its known keys staying yours but `drop`; an error message, or null. */
  recover(line: string, drop: string[], undo?: string[]): Promise<string | null>;
  /** The credentials kept here, which travel to your devices (0454: a recovery's list to end with). */
  credentials(): Promise<LostCredential[]>;
  /** A code a browser on a server shows (0170): which server, and the key to vouch for; or an error message. */
  askServer(address: string, code: string): Promise<import('./api.js').ServerAsk | string>;
  /** Approve it, vouching for that key, and for the browser's as `name` (0550); an error message, or null. */
  approveServer(address: string, code: string, key: string, name?: string): Promise<string | null>;
  /**
   * Say, by your identity here, what one of your keys is among your devices (0550: a browser approved before that was
   * signed), and the seat it signs in through; in how many workspaces it was said, or an error message.
   */
  nameKey(key: string, name: string, seat: string | null): Promise<number | string>;
  /** Your new name said by your identity in your workspaces (0578: `nameToSay`), asking that it is you; an error message, or null. */
  sayName(): Promise<string | null>;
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
  leave(): Promise<void>;
  /** Back to this app's own workspaces (from the launcher); also how the client reconnects. */
  home(): Promise<void>;
  /** Called when the app's own menus ask for Settings (its menu bar icon's). */
  onPreferences?(show: () => void): void;
  /** Called when the desktop app has downloaded an update (decision 0051), and again for a newer one downloaded since (0296). */
  onUpdateReady?(show: (update: UpdateReady) => void): void;
  /** Save everything, quit, put the update in place and start again. */
  restartToUpdate?(): void;
  /** Called when the desktop app holds an update, as it would leave servers behind (0293). */
  onUpdateHeld?(show: (held: HeldUpdate) => void): void;
  /** Update Anyway (0293). */
  updateAnyway?(): void;
  /** Called as the app's Accounts menu signs this window's person out (true), and where that failed (false). */
  onSigningOut?(show: (on: boolean) => void): void;
  /** The window's frame (0514): 'overlay', its title bar over the page's top (a Mac's). */
  frame?: 'overlay';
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
