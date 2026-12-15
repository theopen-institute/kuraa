// The platform contract (0369): what the device a page runs on offers (the system's spell checker, its voices; later
// sharing, saving, menus, haptics…), through one interface, whichever app or browser that is. Features ask what is
// there, never which device they are on.
//
// Each app implements what it can, in its own native code (on iOS it may not be downloaded), and reports it: each
// service it gives, at the version it offers (`major.minor`, each service a point of its own, 0403: `platform.notify`).
// The page makes the catalog from that report and one way of calling the app, and gives a feature each service its
// manifest names (`platform.<name>`) by `ctx.platform(name)`, where the app's offer serves the version named (the same
// major, a minor no older), or null. A feature whose manifest requires one is not started where it is not offered so
// (0369, *Decided* 2): a device never pretends to have what it has not.
//
// Nothing here names the page (no DOM type): the same catalog is to be given to the device's own host later (the
// desktop app's hub, the phone's host, never a server's), over the app's own channel to it (0369, *Decided* 1).
import type { Json } from '@kuraa-writer/feature-kit';
import { serves, versionParts, type PointVersion } from '@kuraa-writer/feature-kit';
import { POINTS } from './points.js';
/** The points this kit describes, each at its version (0403, 0434): `platform.*`. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

// No version of the platform as a whole (0403): each service is a point with its own (POINTS' `platform.…`), a member
// added to one marked `@since platform.<name> 1.n`. popupMenus 1.1: an item's `keys` (0394), 1.2: its `muted` (0496), 1.3: its `edit` (0790); notify 1.1: `clear`
// (0402), 1.3: `withdraw` (0651); menuBar 1.1: an item's `disabled` (0488); keyStore 1.1: `unlock` (0578), 1.2: `hold`, `make`, `unlockHold` (0743), 1.3: X-Wing keys
// held and made (0755); speech 1.1:
// `player` (0695).

/** The system's spell checker (the desktop app's on a Mac: NSSpellChecker), for menus the page draws itself. */
export interface SpellingService {
  /** A misspelled word's suggestions (perhaps none); null if it is spelled right, or the spell checker did not answer. */
  suggest(word: string): Promise<string[] | null>;
  /** Take a word as spelled right from now on, in the system's own dictionary. */
  learn(word: string): void;
}

/** One of the system's voices (0254). */
export interface SystemVoice {
  id: string;
  name: string;
  /** BCP 47: `en-US`. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
}

/**
 * A passage said by a voice (0254), rendered: its audio, and its marks as ranges of the passage it was given
 * (UTF-16 units, as a string is indexed here), each at seconds from the audio's start.
 */
export interface SpokenPassage {
  sampleRate: number;
  /** 16-bit PCM, little-endian, one channel, as base64. */
  audio: string;
  marks: { from: number; to: number; at: number; kind: 'word' | 'sentence' }[];
}

/** The system's voices (0254: the desktop app's, on a Mac from macOS 14; the iPhone app's, from iOS 17). */
export interface SpeechService {
  voices(): Promise<SystemVoice[]>;
  speak(voice: string, text: string): Promise<SpokenPassage>;
  /**
   * The app's own player (0695), which goes on reading where the page cannot (in the background on a phone, in a
   * hidden window) and answers the lock screen and the media keys: absent where the app has none.
   * @since platform.speech 1.1
   */
  player?: SpeechPlayer;
}

/**
 * A reading handed to the app's player (0695): every passage's text at once, so that it can go on with none of the
 * page's help. @since platform.speech 1.1
 */
export interface SpeechReading {
  /** The page's id for it: each event names it, and each call. */
  id: string;
  /** The system's voice that says it, which the app renders itself; absent, the page gives each passage as it is wanted. */
  voice?: string;
  /** Each passage's text, in order. */
  passages: string[];
  /** Where it starts: a passage, and a place in its text (UTF-16 units). */
  passage: number;
  at: number;
  /** Its speed: 1 the voice's own. */
  rate: number;
  /** What the lock screen and Control Center call it: the document's title. */
  title: string;
}

/**
 * What the player tells of a reading (0695): a passage begun, a word said (a range of the passage's text), a passage
 * it wants given (a voice the app does not render), paused or playing again by the person elsewhere (the lock screen,
 * a call, headphones taken out), its end, or why it stopped. @since platform.speech 1.1
 */
export type SpeechReadingEvent =
  | { reading: string; kind: 'passage'; passage: number }
  | { reading: string; kind: 'word'; passage: number; from: number; to: number }
  | { reading: string; kind: 'want'; passage: number }
  | { reading: string; kind: 'state'; state: 'playing' | 'paused' }
  | { reading: string; kind: 'end' }
  | { reading: string; kind: 'error'; message: string };

/** The app's own player (0695). One reading at a time: a reading started stops the one before. @since platform.speech 1.1 */
export interface SpeechPlayer {
  read(reading: SpeechReading): Promise<void>;
  /** A passage it wanted, rendered by the page (a voice of the host's), or why it could not be. */
  give(reading: string, passage: number, said: SpokenPassage | { failed: string }): void;
  pause(reading: string): void;
  resume(reading: string): void;
  stop(reading: string): void;
  setRate(reading: string, rate: number): void;
  /** Read from a place: a passage, and a place in its text. */
  seek(reading: string, passage: number, at: number): void;
  /** While the page is not seen: no word told (it goes on telling the passages). */
  quiet(reading: string, quiet: boolean): void;
  /** Told what it does, of every reading. Returns how to stop. */
  onReading(fn: (event: SpeechReadingEvent) => void): () => void;
}

/** Bytes, as a page or a host has them: a `Blob` is one (anything with `arrayBuffer()`), so is a `Uint8Array`. */
export interface FileBytes {
  readonly size: number;
  readonly type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** A file handed to the device: its name (never a path), its media type if known, its bytes. */
export interface PlatformFile {
  name: string;
  type?: string;
  data: Uint8Array | FileBytes;
}

/**
 * A file saved where the person says (0369, step 3): the desktop app's save dialog, an iPhone's share sheet (Save to
 * Files, AirDrop…), a browser's downloads. Every device has it.
 */
export interface SaveService {
  /** Handed over to be saved; resolves once it is (where to, and whether, is the person's to say: not told). */
  save(file: PlatformFile): Promise<void>;
}

/** What is shared: a title, words, an address, files; any of them. */
export interface Shared {
  title?: string;
  text?: string;
  url?: string;
  files?: PlatformFile[];
}

/**
 * The system's sharing (0369, step 3): an iPhone's share sheet, a browser's (`navigator.share`) where it has one. Where
 * there is none, a feature does what it would without (copies the link), in its own words: never a share that says it
 * shared.
 */
export interface ShareService {
  /** Whether it can share this (some share an address and words, not files). */
  can(what: Shared): boolean;
  /** Shared: true; the person cancelled: false. Rejects where it could not be. */
  share(what: Shared): Promise<boolean>;
}

/** Opening elsewhere (0369, step 3): an address in its own app (the browser, mail), a file in another app. */
export interface OpenService {
  /** An address opened in its own app (the system's browser for the web, its mail app for `mailto:`), never in the page. */
  link(url: string): void;
  /**
   * A file offered to the device's other apps to open (an iPhone's Open In…), resolving once one has it or the person
   * closed the choice; rejects where no app opens it. Absent where the device cannot (a browser: saved instead).
   */
  file?(file: PlatformFile): Promise<void>;
}

/** An item of Kuraa's in the app's menu bar: what is said when it is chosen, its words, its keys. */
export interface MenuBarItem {
  id: string;
  label: string;
  /** As key bindings write them ('Mod-Shift-z'); the app binds them where it can, else shows the item without. */
  keys?: string;
  /**
   * Shown greyed, not to be chosen now, so that a menu keeps its place in the menu bar with nothing in it to do (0488).
   * @since platform.menuBar 1.1
   */
  disabled?: boolean;
}

/**
 * One of the app's menus with Kuraa's items in it (0369, step 4): `app`, `file`, `edit`, `view`, `go`, `window` or
 * `help` are the app's own, where it has one (`app` is a Mac's application menu; elsewhere what it has there goes in
 * File), Kuraa's items set beside its own; any other id is a menu of Kuraa's, under its label, before Window. `null`
 * is a line between items.
 */
export interface MenuBarMenu {
  id: string;
  label: string;
  items: (MenuBarItem | null)[];
}

/**
 * The app's menu bar (0369, step 4): a computer's (the desktop app's), later an iPad's. Kuraa's items are put in it,
 * all at once, beside the app's own (About, Quit, Edit's, Window's, which stay the app's); the app says which is
 * chosen. A device with no menu bar (a phone, a browser) has none of this.
 */
export interface MenuBarService {
  /** Kuraa's items, in place of those set before; none (`[]`) takes them all away. */
  set(menus: MenuBarMenu[]): Promise<void>;
  /** Be told the id of an item chosen. Returns how to stop. */
  onChoose(fn: (id: string) => void): () => void;
}

/** A file the person chose: its name, its type, its bytes; where a folder's files were chosen, its path in it. */
export interface PickedFile {
  name: string;
  type: string;
  data: FileBytes;
  /** Its path within the folder chosen ('Project/Draft/1.rtf'), for a folder's files. */
  path?: string;
}

/** What a folder of this device's is chosen for, which the dialog says: a workspace, new workspaces, data, a component. */
export type FolderPurpose = 'open' | 'workspaces' | 'data' | 'component';

/**
 * Choosing (0369, step 4): files with the system's picker (a computer's dialog, an iPhone's Files), on every device;
 * a folder's files where the device can; a folder of this device's, by its path, where the app has a dialog for the
 * host on the device (the desktop app).
 */
export interface PickService {
  /**
   * Files the person chose, none (`[]`) where they chose none. `accept`: media types or name endings
   * ('application/json', '.json'); `multiple`: more than one.
   */
  files(o?: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]>;
  /** A folder's files, each with its path in it; none where the person chose none. Absent where the device cannot. */
  folderFiles?(): Promise<PickedFile[]>;
  /**
   * A folder of this device's, by its path, for the host on it (to open, to keep workspaces or data in, to add a
   * component from), with the system's dialog; null where none was chosen. Absent where the device has no such dialog
   * for this page (a browser; a joined host's page), where Kuraa's own folder picker (the host's folders) does.
   */
  folder?(purpose: FolderPurpose): Promise<string | null>;
}

/** An item of a menu the system draws: what is said when it is chosen, its words, whether it can be now, a tick. */
export interface PopupMenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  checked?: boolean;
  /**
   * The keys that do the same, shown at its right, as the app spells keys ('Mod-1': ⌘1, Ctrl+1); for the system to
   * show, not to take. @since platform.popupMenus 1.1
   */
  keys?: string;
  /**
   * Its words in grey italics, standing apart from the others (0496: a workspace of yours not on this device), where
   * the system's menus can show them so; plain elsewhere. @since platform.popupMenus 1.2
   */
  muted?: boolean;
  /**
   * One of the system's own edits (0790: a text's right-click menu), done by the system on what has the focus, as its
   * Edit menu's Cut, Copy and Paste are: drawn as the system draws that item, its words and keys its own, and when it
   * is chosen, the menu answers none (the system has done it). A system without them shows the item as any other.
   * @since platform.popupMenus 1.3
   */
  edit?: 'cut' | 'copy' | 'paste';
}

/** A menu of the page's, at a point of the page (its CSS pixels from the top left), `null` a line between items. */
export interface PopupMenu {
  at: { x: number; y: number };
  items: (PopupMenuItem | null)[];
}

/**
 * The system's own menus, for the page's (0369, step 4): a right-click's, a file's, drawn by the system as its other
 * apps' are. Where the device has none (a browser, a phone for now), the page draws its own.
 */
export interface PopupMenuService {
  /** Shown at its point; the id of the item chosen, null where it was closed with none. */
  show(menu: PopupMenu): Promise<string | null>;
}

/** How heavy a tap is felt. */
export type HapticWeight = 'light' | 'medium' | 'heavy';
/** What a notice's feel says: done, careful, or failed. */
export type HapticNotice = 'success' | 'warning' | 'error';

/**
 * The device's touch feedback (0369, step 4): a tap felt, as its other apps give one. A phone's feedback generators,
 * a Mac's trackpad (felt only under a finger on it), a vibration where the browser has one on a touch screen; none on
 * most computers. Said and forgotten: nothing comes back.
 */
export interface HapticsService {
  /** Something met or set down (a drop, a menu opening). */
  impact(weight: HapticWeight): void;
  /** A choice moved to the next (a picker's value, a tab). */
  selection(): void;
  /** Something finished: done, a warning, failed. */
  notice(kind: HapticNotice): void;
}

/**
 * Files dragged out of the page into other apps (0469): the Finder, the desktop, a mail being written. A drag the page
 * began says, as it starts, the files of this computer it is of; let go of in another app, they are copied there, as
 * the system copies files dragged out of an app (never moved: they stay where they are). Within the page the drag is
 * the page's own, as before. Said and forgotten: nothing comes back.
 */
export interface DragOutService {
  /** The drag under way is of these files (or folders) of this computer, each by its full path. */
  carry(paths: string[]): void;
  /** The drag is over: it is of none. */
  end(): void;
}

/**
 * What the device says of its power and its network (0389), each fact only where it tells it (a browser tells little),
 * never guessed.
 */
export interface DeviceFacts {
  /** The system asked every app to save battery: Low Power Mode, battery saver, a power-saver profile. */
  lowPower?: boolean;
  /** Running on its battery. Said, never counted: a laptop on battery is how a laptop is used (0389, *Decided* 2). */
  onBattery?: boolean;
  /** The network costs: cellular, a phone's hotspot, a metered connection. */
  expensive?: boolean;
  /** The person asked every app to save data: Low Data Mode, Data Saver. */
  constrained?: boolean;
  /** A network at all. */
  online?: boolean;
}

/**
 * The device's power and network as its system says them (0389): the facts the core makes its budget from (save
 * battery, save data). What is paced reads the budget, not these; a component that shows them may read them.
 */
export interface DeviceService {
  /** The facts as last told: none yet where the device has not said (just started). */
  facts(): DeviceFacts;
  /** Told each time they change. Returns how to stop. */
  onChange(fn: (facts: DeviceFacts) => void): () => void;
}

/**
 * A notification (0391): what the system shows the person while Kuraa is not in front, in its own place for them
 * (Notification Centre, the lock screen).
 */
export interface SystemNotification {
  /** Its first line: what happened. */
  title: string;
  /** A line or two more. */
  body?: string;
  /** One of a kind at a time: showing another with the same tag takes the last one's place (sync trouble, say). */
  tag?: string;
  /**
   * What clicking it opens: a document of a workspace, by the workspace's id and the document's path; else the app. On
   * a device of several people (0479), whose workspace it is (`person`, as `SystemNotification.person`).
   */
  open?: { workspace: string; path?: string; person?: string };
  /**
   * Whose it is, on a device several people are signed in on at once (0479): a word of letters and digits naming them
   * on this device. Their own taken away as they sign out (`clear(person)`), and a tag is theirs alone.
   * @since platform.notify 1.2
   */
  person?: string;
}

/**
 * The system's notifications (0391), shown only while Kuraa is not in front (the system's own rule in an app; a
 * browser's page while it is not focused). Asked of the person the first time one would be shown. A click opens what it
 * is about: the page is told (`onOpen`) where it is open, the app opened first where it is not.
 */
export interface NotifyService {
  /** Show it: whether it was (false: the person has not allowed them, or Kuraa is in front). */
  show(notification: SystemNotification): Promise<boolean>;
  /**
   * Ask the person now whether Kuraa may show them, while Kuraa is in front (a phone asks only then, and `show` is for
   * while it is not; a browser asks only from a click): whether they allow them. Asked once; after, what they said.
   */
  allow(): Promise<boolean>;
  /** Told when one is clicked, with what it opens. Returns how to stop. Absent on the host's side: the app opens it. */
  onOpen?(fn: (open: { workspace: string; path?: string; person?: string }) => void): () => void;
  /**
   * Every one of Kuraa's taken away, those shown and those waiting (0402: someone signing out of the device, whose
   * they were); `person`, only theirs (0479: `SystemNotification.person`, since platform.notify 1.2). An app from
   * before does nothing. @since platform.notify 1.1
   */
  clear?(person?: string): Promise<void>;
  /**
   * The one shown with this tag taken away, if it is still there (0651: sync trouble that has ended); `person`, theirs
   * (0479), as it was shown. An app from before does nothing. @since platform.notify 1.3
   */
  withdraw?(tag: string, person?: string): Promise<void>;
}

/**
 * Links to Kuraa that other apps open (0391, step 2): `kuraa://open?workspace=…&path=…`, and `new`, `add`, `command`,
 * from Shortcuts, a launcher, a script, a web page. The app registers the scheme with the system and tells its own
 * page of each, whole, as it came; the page does what it says.
 */
export interface LinksService {
  /**
   * Told of each link as it comes, and of those that came before anything listened (one that started the app): each
   * once. Returns how to stop.
   */
  onLink(fn: (url: string) => void): () => void;
}

/** A document as the system's search is given it (0391, step 3). */
export interface SearchItem {
  /** The workspace it is in, by its id on the device's list: what a click opens it in. */
  workspace: string;
  /** Its path in the workspace: with the workspace, what it is known by. */
  path: string;
  /** What the search shows it as. */
  title: string;
  /** A line shown under its title. */
  description?: string;
  /** Its words, which it is found by and are not shown. */
  text?: string;
  /**
   * Whose it is, on a device several people are signed in on at once (0479): a word of letters and digits naming them
   * on this device. Kept with their own (its domain `<person>.<workspace>`), its link saying it (`&person=`).
   * @since platform.searchIndex 1.1
   */
  person?: string;
}

/**
 * The system's search (0391, step 3: Spotlight, through CoreSpotlight on a Mac and an iPhone): the device's
 * documents given to its own index, each found there by its title and words, a click opening it in Kuraa (the app
 * opens `kuraa://open?workspace=…&path=…`, as a link from another app). The host's side only: the host keeps it in
 * step with the workspaces.
 */
export interface SearchIndexService {
  /** Each given, in place of what the index had of the same document. */
  put(items: SearchItem[]): Promise<void>;
  /** These of a workspace's documents, by path, taken out: `person`'s, where they were given as theirs. */
  remove(workspace: string, paths: string[], person?: string): Promise<void>;
  /** All of a workspace's taken out: `person`'s, where they were given as theirs. */
  forget(workspace: string, person?: string): Promise<void>;
  /** All of Kuraa's taken out; `person`, all of theirs alone (0479, since platform.searchIndex 1.1). */
  clear(person?: string): Promise<void>;
}

/**
 * The system's store of secrets (0391, step 4: the Keychain on a Mac and an iPhone, Credential Manager on Windows, the
 * Secret Service on Linux), the app's own: each secret by a name. The host keeps the person's credentials in it rather
 * than in files where the app offers it. The host's side only.
 */
export interface KeyStoreService {
  /** The secret kept by this name; null where none is. */
  get(name: string): Promise<string | null>;
  /** Kept by this name, in place of any kept by it before. */
  set(name: string, secret: string): Promise<void>;
  /** Taken out; nothing where none was. */
  remove(name: string): Promise<void>;
  /**
   * The secret kept by this name once the person has said it is them (0578: Touch ID or the Mac's password, Face ID,
   * Touch ID or the passcode on an iPhone, Windows Hello), the system's dialog saying `reason`, which finishes the
   * sentence "Kuraa is trying to …" ("add Ada's iPhone to your devices"); null where none is kept. Refused with
   * `PresenceDeclined` where they do not; given without asking where the device has no way to ask (no password set, a
   * Linux desktop). The identity's key is given only this way: `get` refuses it.
   * @since platform.keyStore 1.1
   */
  unlock?(name: string, reason: string): Promise<string | null>;
  /**
   * The key kept by this name read into the app's signer (0743, step 2), never given to the host: a signing key (an
   * Ed25519 secret key, its 64 bytes as hex) or a box key (an X25519 secret key, its 32 bytes as hex), whose public half
   * is `publicKey` (hex). True where it is held now; false where the key kept is not that public half's; null where none
   * is kept. The identity's key is not held this way (`unlockHold`). An X-Wing key (`xwing`, its seed of 32 bytes as hex,
   * 0755) from 1.3.
   * @since platform.keyStore 1.2
   */
  hold?(name: string, kind: 'sign' | 'box' | 'xwing', publicKey: string): Promise<boolean | null>;
  /**
   * A new key made by the app's signer (0743, step 2), held there and kept as `prefix` then its public half (hex): its
   * public half. An X-Wing key (`xwing`, 0755) from 1.3, kept as `prefix` then its public half's first 64 hex digits
   * (the whole would be longer than some stores take a name).
   * @since platform.keyStore 1.2
   */
  make?(prefix: string, kind: 'sign' | 'box' | 'xwing'): Promise<string>;
  /**
   * The identity's signing key kept by this name read into the app's signer once the person says it is them, as
   * `unlock` asks (0578), never given to the host: true where it is held now; false where the key kept is not
   * `publicKey`'s; null where none is kept; refused with `PresenceDeclined` where they do not say it is them. `act`: the
   * act it is read for, declared (JSON, the host's signerActs.ts): the app words its dialog from it, not from `reason`,
   * and its signer signs with the key, for that act, only what the act signs (0743, step 5).
   * @since platform.keyStore 1.2
   */
  unlockHold?(name: string, reason: string, publicKey: string, act?: string): Promise<boolean | null>;
}

/** The person did not say it was them when the system asked (0578: KeyStoreService.unlock): nothing is given. */
export class PresenceDeclined extends Error {
  readonly presenceDeclined = true;
  constructor(message = 'You did not confirm it was you') {
    super(message);
    this.name = 'PresenceDeclined';
  }
}

/**
 * A key store's answer: a secret, or none where it said none (null); anything else thrown (0748), never read as none,
 * since the host forgets a secret its store has none of (0702, M7).
 */
function secretOrNone(v: unknown): string | null {
  if (typeof v === 'string' || v === null) return v;
  throw new Error('The system’s key store gave an answer that is neither a secret nor none');
}

/** A key store's answer to `hold` (0743): held or not (a boolean), or none where it said none (null); anything else thrown, as secretOrNone. */
function heldOrNone(v: unknown): boolean | null {
  if (typeof v === 'boolean' || v === null) return v;
  throw new Error('The system’s key store gave an answer that is neither held nor none');
}

/**
 * The system's Trash (0541: the Trash on a Mac, the Recycle Bin on Windows, the freedesktop trash on Linux), the app's
 * own: a file or folder moved there, for the person to take back from it as they take back anything else. The host's
 * side only: where a device offers none, the host keeps what it puts away itself.
 */
export interface TrashService {
  /** The file or folder at this absolute path moved to the Trash; thrown where it could not be. */
  put(path: string): Promise<void>;
}

/** Where a bookmark's folder is now (BookmarksService.resolve), and whether its bookmark is to be made again. */
export interface BookmarkFound {
  path: string;
  stale: boolean;
}

/**
 * Bookmarks of folders (0700 step 3: on a Mac, the system's bookmark data): a workspace's folder found again after the
 * person moved or renamed it on its disk, as the Finder finds an alias's original. The host's side only; where a device
 * offers none, the host asks the person where the folder went.
 */
export interface BookmarksService {
  /** A bookmark of the file or folder at this absolute path, as text to keep; thrown where none could be made. */
  make(path: string): Promise<string>;
  /** Where a bookmark's file or folder is now; null where it is gone (deleted, or on a disk not here). Never asks the person, nor mounts a disk. */
  resolve(bookmark: string): Promise<BookmarkFound | null>;
}

/** This device's registration for waking by push (0400): the app's wake relay, its push token, its environment. */
export interface WakeRegistration {
  /** The wake relay the app was built for (https): a server holding the app's push key. */
  relay: string;
  /** The push token the system gave the app (hex). */
  device: string;
  /** Whether the app was built for the push service's sandbox (from Xcode), not its production. */
  sandbox: boolean;
}

/**
 * Waking this device by push (0400): where the system puts it to sleep (a phone), the app registers for background
 * pushes, and the host tells the devices it syncs with how to wake it, through the app's wake relay. The host's side
 * only.
 */
export interface WakeService {
  /** Its registration, once the system has given the app a push token; null where it has none (no relay, refused). */
  registration(): Promise<WakeRegistration | null>;
}

/** Every service of the contract, by name. A device offers some of them, or none. */
export interface PlatformServices {
  spelling: SpellingService;
  speech: SpeechService;
  save: SaveService;
  share: ShareService;
  open: OpenService;
  menuBar: MenuBarService;
  pick: PickService;
  popupMenus: PopupMenuService;
  haptics: HapticsService;
  device: DeviceService;
  notify: NotifyService;
  links: LinksService;
  searchIndex: SearchIndexService;
  keyStore: KeyStoreService;
  wake: WakeService;
  dragOut: DragOutService;
  trash: TrashService;
  bookmarks: BookmarksService;
}

/** A service by its name: 'spelling'. */
export type PlatformServiceName = keyof PlatformServices;

/** A service as a feature's `uses` and `needs` name it: 'platform.spelling'. `platform` is a first-party id no feature takes. */
export type PlatformServiceRef = `platform.${PlatformServiceName}`;

/** Where a service may be given: in the page, or (later) to the device's own host. */
export type PlatformSide = 'page' | 'host';

/** What the contract says of each service. */
export interface PlatformServiceInfo {
  /** Where it may be given. */
  readonly sides: readonly PlatformSide[];
  /** Whether a page that is not the app's own (a joined host's, 0127) may ask it; else only the app's own hub's pages. */
  readonly anyPage: boolean;
  /** What it is, for people: "Needs the system's voices, which this app does not offer." */
  readonly label: string;
}

export const PLATFORM_SERVICES: { readonly [K in PlatformServiceName]: PlatformServiceInfo } = Object.freeze({
  spelling: { sides: ['page'], anyPage: true, label: "the system's spell checker" },
  speech: { sides: ['page'], anyPage: true, label: "the system's voices" },
  save: { sides: ['page'], anyPage: true, label: 'saving files' },
  share: { sides: ['page'], anyPage: true, label: "the system's sharing" },
  open: { sides: ['page'], anyPage: true, label: 'opening in other apps' },
  menuBar: { sides: ['page'], anyPage: true, label: "the app's menu bar" },
  pick: { sides: ['page'], anyPage: true, label: 'choosing files' },
  popupMenus: { sides: ['page'], anyPage: true, label: "the system's menus" },
  haptics: { sides: ['page'], anyPage: true, label: 'touch feedback' },
  device: { sides: ['page', 'host'], anyPage: true, label: "the device's power and network" },
  notify: { sides: ['page', 'host'], anyPage: false, label: "the system's notifications" },
  links: { sides: ['page'], anyPage: false, label: 'links from other apps' },
  searchIndex: { sides: ['host'], anyPage: false, label: "the system's search" },
  keyStore: { sides: ['host'], anyPage: false, label: "the system's key store" },
  wake: { sides: ['host'], anyPage: false, label: 'waking by push' },
  // Files of the computer the app is on: for the pages of its own host alone, whose workspaces are there.
  dragOut: { sides: ['page'], anyPage: false, label: 'dragging files to other apps' },
  trash: { sides: ['host'], anyPage: false, label: "the system's Trash" },
  bookmarks: { sides: ['host'], anyPage: false, label: "the system's bookmarks of folders" },
});

/** The version this catalog speaks of a service (POINTS' `platform.<name>`): '1.1'. */
export const platformVersion = (name: PlatformServiceName): PointVersion => POINTS[`platform.${name}`];

/**
 * A version an app reports as the catalog reads it: `major.minor`; a whole number (an app from before 0403) its `.0`;
 * anything else none.
 */
export function reportedVersion(said: unknown): PointVersion | null {
  if (typeof said === 'number' && Number.isInteger(said) && said >= 0) return `${said}.0`;
  return typeof said === 'string' && /^\d+\.\d+$/.test(said) ? (said as PointVersion) : null;
}

/** Of an app's report, the services one side may be given (`PLATFORM_SERVICES`' `sides`): the page's, or the host's; each version as the catalog reads it. */
export function reportFor(side: PlatformSide, report: PlatformReport | undefined): PlatformReport {
  const out: { [service: string]: PointVersion } = {};
  for (const [name, said] of Object.entries(report ?? {})) {
    const version = reportedVersion(said);
    if (version && isPlatformService(name) && PLATFORM_SERVICES[name].sides.includes(side)) out[name] = version;
  }
  return out;
}

/** Whether a name is one of the contract's services. */
export const isPlatformService = (name: string): name is PlatformServiceName => Object.hasOwn(PLATFORM_SERVICES, name);

/** The service a `uses` or `needs` entry names ('platform.speech' → 'speech'), or null where it names none of the platform's. */
export function platformServiceOf(ref: string): PlatformServiceName | null {
  if (!ref.startsWith('platform.')) return null;
  const name = ref.slice('platform.'.length);
  return isPlatformService(name) ? name : null;
}

/**
 * What an app reports it gives: each service by name, at the version it offers (`"1.1"`; an app from before 0403 a
 * whole number, its major). A name it does not know, ignored.
 */
export type PlatformReport = { readonly [service: string]: string | number };

/** One call to the app: a service, one of its methods, the arguments; its answer, or a rejection saying why. */
export type PlatformCall = (service: string, method: string, args: Json[]) => Promise<unknown>;

/**
 * The app telling the page: `fn` given each value it says of a service's event (`menuBar`'s `choose`).
 * Returns how to stop.
 */
export type PlatformListen = (service: string, event: string, fn: (value: unknown) => void) => () => void;

/** What this device offers, as the page (or later the host) has it. */
export interface Platform {
  /** A service, or null where this device has none. */
  get<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
  /** Whether this device offers it. */
  has(name: PlatformServiceName): boolean;
  /**
   * The version it offers it at (0403): the app's, where the app gives it; this catalog's, where the page's own does.
   * Null where it has none.
   */
  version(name: PlatformServiceName): PointVersion | null;
  /** Whether it offers it at a version serving the one asked (`'1.1'`: the same major, a minor no older). */
  serves(name: PlatformServiceName, asked: string): boolean;
  /** The services it offers, in the contract's order. */
  offered(): PlatformServiceName[];
}

/** Bytes as base64, for a call to the app: what its channel carries (JSON). With no dependency on the page or the host. */
export function base64(bytes: Uint8Array): string {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: string[] = [];
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out.push(A[n >> 18]! + A[(n >> 12) & 63]! + A[(n >> 6) & 63]! + A[n & 63]!);
  }
  if (i < bytes.length) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8);
    out.push(A[n >> 18]! + A[(n >> 12) & 63]! + (i + 1 < bytes.length ? A[(n >> 6) & 63]! : '=') + '=');
  }
  return out.join('');
}

/** A file's bytes, whichever it was given as. */
export const bytesOf = async (data: PlatformFile['data']): Promise<Uint8Array> => (data instanceof Uint8Array ? data : new Uint8Array(await data.arrayBuffer()));

/** A file as a call to the app carries it: `{ name, type, base64 }`. */
const fileForCall = async (f: PlatformFile): Promise<Json> => ({ name: String(f.name), type: f.type ?? (f.data instanceof Uint8Array ? '' : f.data.type), base64: base64(await bytesOf(f.data)) });

const words = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : null);

/** Each service made from calls to the app: its methods, said once here for every app. */
/**
 * The app's player (0695, speech 1.1) from calls to it (`read`, `give`, `control`) and its `reading` event. What it
 * is told is not waited on: a failure comes back as the reading's `error`.
 */
function speechPlayer(call: (method: string, ...args: Json[]) => Promise<unknown>, listen: (event: string, fn: (value: unknown) => void) => () => void): SpeechPlayer {
  const control = (reading: string, what: string, value: Json = null) => void call('control', String(reading), what, value).catch(() => undefined);
  return {
    read: async (r) => {
      await call('read', {
        id: String(r.id),
        ...(r.voice ? { voice: String(r.voice) } : {}),
        passages: r.passages.map(String),
        passage: Number(r.passage) || 0,
        at: Number(r.at) || 0,
        rate: Number(r.rate) || 1,
        title: String(r.title ?? ''),
      });
    },
    give: (reading, passage, said) =>
      void call('give', String(reading), Number(passage), 'failed' in said ? null : { sampleRate: said.sampleRate, audio: said.audio, marks: said.marks }, 'failed' in said ? String(said.failed) : null).catch(
        () => undefined,
      ),
    pause: (reading) => control(reading, 'pause'),
    resume: (reading) => control(reading, 'resume'),
    stop: (reading) => control(reading, 'stop'),
    setRate: (reading, rate) => control(reading, 'rate', Number(rate) || 1),
    seek: (reading, passage, at) => control(reading, 'seek', { passage: Number(passage) || 0, at: Number(at) || 0 }),
    quiet: (reading, quiet) => control(reading, 'quiet', quiet === true),
    onReading: (fn) =>
      listen('reading', (v) => {
        const e = v as SpeechReadingEvent | null;
        if (e && typeof e === 'object' && typeof e.reading === 'string' && typeof e.kind === 'string') fn(e);
      }),
  };
}

/**
 * Each service as the app gives it, from calls to it and, for one the app tells of, its events: null where it cannot
 * be (a menu bar whose choices the page is never told of is none). `version`: the one the app offers, for members it
 * may lack (an older app's).
 */
const FROM_CALLS: {
  [K in PlatformServiceName]: (
    call: (method: string, ...args: Json[]) => Promise<unknown>,
    listen: ((event: string, fn: (value: unknown) => void) => () => void) | null,
    version: PointVersion | null,
  ) => Partial<PlatformServices[K]> | null;
} = {
  spelling: (call) => ({
    suggest: (word) => call('suggest', String(word)).then(words, () => null),
    learn: (word) => void call('learn', String(word)).catch(() => undefined),
  }),
  speech: (call, listen, version) => ({
    voices: () => call('voices').then((v) => (Array.isArray(v) ? (v as SystemVoice[]) : [])),
    speak: (voice, text) => call('speak', String(voice), String(text)) as Promise<SpokenPassage>,
    // The app's player, where it offers 1.1 and can tell the page what it does.
    ...(listen && version && serves(version, '1.1') ? { player: speechPlayer(call, listen) } : {}),
  }),
  save: (call) => ({
    save: async (file) => void (await call('save', await fileForCall(file))),
  }),
  // An app that shares shares all of it: words, an address and files.
  share: (call) => ({
    can: () => true,
    share: async (what) => {
      const files = await Promise.all((what.files ?? []).map(fileForCall));
      const said: { [k: string]: Json } = { files };
      for (const k of ['title', 'text', 'url'] as const) if (typeof what[k] === 'string') said[k] = what[k];
      return (await call('share', said)) === true;
    },
  }),
  open: (call) => ({
    link: (url) => void call('link', String(url)).catch(() => undefined),
    file: async (file) => void (await call('file', await fileForCall(file))),
  }),
  // A folder by the app's dialog; files by the page's own picker, which every app's webview shows as its system's.
  pick: (call) => ({
    folder: (purpose) => call('folder', String(purpose)).then((p) => (typeof p === 'string' && p ? p : null)),
  }),
  popupMenus: (call) => ({
    show: async (menu) => {
      const items = menu.items.map((i) => (i ? { id: String(i.id), label: String(i.label), ...(i.disabled ? { disabled: true } : {}), ...(i.checked !== undefined ? { checked: !!i.checked } : {}), ...(typeof i.keys === 'string' && i.keys ? { keys: i.keys } : {}), ...(i.edit === 'cut' || i.edit === 'copy' || i.edit === 'paste' ? { edit: i.edit } : {}) } : null));
      const chosen = await call('show', { at: { x: Number(menu.at.x), y: Number(menu.at.y) }, items });
      return typeof chosen === 'string' ? chosen : null;
    },
  }),
  // Said and forgotten: a tap the app could not give is none.
  haptics: (call) => {
    const say = (method: string, ...args: Json[]) => void call(method, ...args).catch(() => undefined);
    return {
      impact: (weight) => say('impact', String(weight)),
      selection: () => say('selection'),
      notice: (kind) => say('notice', String(kind)),
    };
  },
  menuBar: (call, listen) =>
    listen && {
      set: async (menus) => void (await call('set', menuBarJson(menus))),
      onChoose: (fn) => listen('choose', (id) => typeof id === 'string' && fn(id)),
    },
  // The app keeps each link until the page takes it (`take`), and says when there are some (`waiting`): none lost while
  // the page loads, none told twice. None where the app could not tell the page.
  links: (call, listen) => {
    if (!listen) return null;
    return {
      onLink: (fn: (url: string) => void) => {
        let stopped = false;
        const take = () =>
          void call('take').then(
            (urls) => {
              if (!stopped && Array.isArray(urls)) for (const u of urls) if (typeof u === 'string') fn(u);
            },
            () => undefined,
          );
        const stop = listen('waiting', take);
        take();
        return () => {
          stopped = true;
          stop();
        };
      },
    };
  },
  // A click is told to the page where the app can tell it (`open`); on the host's side, the app opens it itself.
  notify: (call, listen) => ({
    show: (n) => call('show', notificationJson(n)).then((v) => v === true, () => false),
    allow: () => call('allow').then((v) => v === true, () => false),
    clear: (person) => call('clear', ...(typeof person === 'string' ? [person] : [])).then(() => undefined, () => undefined),
    withdraw: (tag, person) => call('withdraw', tag, ...(typeof person === 'string' ? [person] : [])).then(() => undefined, () => undefined),
    ...(listen
      ? {
          onOpen: (fn: (open: { workspace: string; path?: string; person?: string }) => void) =>
            listen('open', (said) => {
              const o = openedOf(said);
              if (o) fn(o);
            }),
        }
      : {}),
  }),
  searchIndex: (call) => ({
    put: async (items) => void (await call('put', items.map(searchItemJson))),
    remove: async (workspace, paths, person) => void (await call('remove', String(workspace), paths.map(String), ...(typeof person === 'string' ? [person] : []))),
    forget: async (workspace, person) => void (await call('forget', String(workspace), ...(typeof person === 'string' ? [person] : []))),
    clear: async (person) => void (await call('clear', ...(typeof person === 'string' ? [person] : []))),
  }),
  keyStore: (call) => ({
    get: (name) => call('get', String(name)).then(secretOrNone),
    set: async (name, secret) => void (await call('set', String(name), String(secret))),
    remove: async (name) => void (await call('remove', String(name))),
    // The app answers `{ declined: true }` where the person did not say it was them (0578).
    unlock: (name, reason) =>
      call('unlock', String(name), String(reason)).then((v) => {
        if ((v as { declined?: unknown } | null)?.declined === true) throw new PresenceDeclined();
        return secretOrNone(v);
      }),
    hold: (name, kind, publicKey) => call('hold', String(name), String(kind), String(publicKey)).then(heldOrNone),
    make: (prefix, kind) =>
      call('make', String(prefix), String(kind)).then((v) => {
        if (typeof v !== 'string' || !/^[0-9a-f]{64}$/.test(v)) throw new Error('No key was made');
        return v;
      }),
    unlockHold: (name, reason, publicKey, act) =>
      call('unlockHold', String(name), String(reason), String(publicKey), ...(act === undefined ? [] : [String(act)])).then((v) => {
        if ((v as { declined?: unknown } | null)?.declined === true) throw new PresenceDeclined();
        return heldOrNone(v);
      }),
  }),
  wake: (call) => ({
    registration: () =>
      call('registration').then((v) => {
        const o = (v ?? {}) as { [k: string]: unknown };
        return typeof o.relay === 'string' && typeof o.device === 'string' ? { relay: o.relay, device: o.device, sandbox: o.sandbox === true } : null;
      }),
  }),
  // Said and forgotten: a drag the app could not take out of the page stays the page's.
  trash: (call) => ({
    put: async (path) => void (await call('put', String(path))),
  }),
  bookmarks: (call) => ({
    make: (path) => call('make', String(path)).then((v) => {
      if (typeof v !== 'string' || !v) throw new Error('No bookmark was made');
      return v;
    }),
    resolve: (bookmark) => call('resolve', String(bookmark)).then((v) => {
      const o = (v ?? {}) as { [k: string]: unknown };
      return typeof o.path === 'string' && o.path ? { path: o.path, stale: o.stale === true } : null;
    }),
  }),
  dragOut: (call) => ({
    carry: (paths) => void call('carry', paths.map(String)).catch(() => undefined),
    end: () => void call('end').catch(() => undefined),
  }),
  // Asked once, then told of each change: none where the app could not tell the page of one.
  device: (call, listen) => {
    if (!listen) return null;
    let facts: DeviceFacts = {};
    const told = new Set<(facts: DeviceFacts) => void>();
    const take = (said: unknown) => {
      facts = deviceFacts(said);
      for (const fn of told) fn(facts);
    };
    listen('change', take);
    void call('facts').then(take, () => undefined);
    return {
      facts: () => facts,
      onChange: (fn) => {
        told.add(fn);
        return () => void told.delete(fn);
      },
    };
  },
};

/** A notification as the app is given it: only what the contract names, each word a string. */
export function notificationJson(n: SystemNotification): Json {
  const out: { [k: string]: Json } = { title: String(n.title) };
  if (typeof n.body === 'string') out.body = n.body;
  if (typeof n.tag === 'string') out.tag = n.tag;
  if (n.open && typeof n.open.workspace === 'string') out.open = { workspace: n.open.workspace, ...(typeof n.open.path === 'string' ? { path: n.open.path } : {}), ...(typeof n.open.person === 'string' ? { person: n.open.person } : {}) };
  if (typeof n.person === 'string') out.person = n.person;
  return out;
}

/** A document as the app is given it for the system's search: only what the contract names, each word a string. */
export function searchItemJson(item: SearchItem): Json {
  const out: { [k: string]: Json } = { workspace: String(item.workspace), path: String(item.path), title: String(item.title) };
  if (typeof item.description === 'string') out.description = item.description;
  if (typeof item.text === 'string') out.text = item.text;
  if (typeof item.person === 'string') out.person = item.person;
  return out;
}

/** What a click opens, as the app says it: null where it says nothing that can be opened. */
export function openedOf(said: unknown): { workspace: string; path?: string; person?: string } | null {
  const o = (said ?? {}) as { [k: string]: unknown };
  if (typeof o.workspace !== 'string' || !o.workspace) return null;
  return { workspace: o.workspace, ...(typeof o.path === 'string' && o.path ? { path: o.path } : {}), ...(typeof o.person === 'string' && o.person ? { person: o.person } : {}) };
}

/** The facts as the app says them: only what the contract names, each a boolean. */
export function deviceFacts(said: unknown): DeviceFacts {
  const o = (said ?? {}) as { [k: string]: unknown };
  const out: DeviceFacts = {};
  for (const k of ['lowPower', 'onBattery', 'expensive', 'constrained', 'online'] as const) if (typeof o[k] === 'boolean') out[k] = o[k];
  return out;
}

/** Menus as the app is given them: only what the contract names, each word a string. */
const menuBarJson = (menus: MenuBarMenu[]): Json =>
  menus.map((m) => ({
    id: String(m.id),
    label: String(m.label),
    items: m.items.map((i) => (i ? { id: String(i.id), label: String(i.label), ...(i.keys ? { keys: String(i.keys) } : {}), ...(i.disabled ? { disabled: true } : {}) } : null)),
  }));

/** The methods a service is nothing without, where the app may give only some of them. */
const REQUIRED: { readonly [K in PlatformServiceName]?: readonly string[] } = { pick: ['files'] };

/**
 * The catalog: from what the app reports and how to call it (and how it tells the page: `listen`), each service it
 * gives at the version this contract speaks; else, where the page has one of its own (a web standard that really does
 * it: `web`), that; else none.
 */
export function makePlatform(report: PlatformReport = {}, call?: PlatformCall, web: Partial<PlatformServices> = {}, listen?: PlatformListen): Platform {
  const made = new Map<PlatformServiceName, object>();
  const order = Object.keys(PLATFORM_SERVICES) as PlatformServiceName[];
  // The app's, where it offers the major this catalog speaks: a newer minor is all this catalog's and more; an older
  // one, what a member since then does there is the app's to say (it ignores what it does not know).
  const offeredBy = (name: PlatformServiceName): PointVersion | null => {
    const v = reportedVersion(report[name]);
    return v && versionParts(v).major === versionParts(platformVersion(name)).major ? v : null;
  };
  const fromApp = (name: PlatformServiceName) => !!call && offeredBy(name) !== null;
  const get = <K extends PlatformServiceName>(name: K): PlatformServices[K] | null => {
    if (!isPlatformService(name)) return null;
    let s = made.get(name) as PlatformServices[K] | undefined;
    if (!s) {
      const told = listen ? (event: string, fn: (value: unknown) => void) => listen(name, event, fn) : null;
      const app = fromApp(name) ? FROM_CALLS[name]((method, ...args) => call!(name, method, args), told, offeredBy(name)) : null;
      const page = web[name];
      // Each method the app's where it gives it, else the page's own (`pick`: the app's folder, the page's files).
      s = (app && page ? { ...page, ...app } : (app ?? page)) as PlatformServices[K] | undefined;
      if (!s || (REQUIRED[name] ?? []).some((m) => typeof (s as unknown as { [m: string]: unknown })[m] !== 'function')) return null;
      made.set(name, s);
    }
    return s;
  };
  const version = (name: PlatformServiceName): PointVersion | null => (get(name) === null ? null : fromApp(name) ? offeredBy(name) : platformVersion(name));
  return Object.freeze({
    get,
    has: (name: PlatformServiceName) => get(name) !== null,
    version,
    serves: (name: PlatformServiceName, asked: string) => {
      const v = version(name);
      return v !== null && serves(v, asked);
    },
    offered: () => order.filter((n) => get(n) !== null),
  });
}

/** A device that offers nothing: a page with no app around it, and none of its own. */
export const NO_PLATFORM: Platform = makePlatform();

/**
 * Of the platform's points a feature's manifest requires (`{ "platform.menuBar": "1.0" }`, 0403), the services this
 * device does not offer at a version serving them, by name, in their order: one this page does not know at all (a
 * feature written for a newer catalog) among them, as it cannot be given either.
 */
export function platformLacks(requires: { readonly [point: string]: string } | undefined, platform: Platform): string[] {
  return Object.entries(requires ?? {}).flatMap(([ref, asked]) => {
    if (!ref.startsWith('platform.')) return [];
    const name = platformServiceOf(ref);
    return name && platform.serves(name, asked) ? [] : [ref.slice('platform.'.length)];
  });
}

/** A service as people read it, for a row that says why a feature is not in use: "the system's voices". */
export const platformServiceLabel = (name: string): string => (isPlatformService(name) ? PLATFORM_SERVICES[name].label : `the system's ${name}`);
