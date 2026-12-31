import { AnyTranslation, PointVersion, Json } from '../feature-kit/index.js';

/** platform-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'platform.spelling': "1.0";
    readonly 'platform.speech': "1.2";
    readonly 'platform.save': "1.0";
    readonly 'platform.share': "1.0";
    readonly 'platform.open': "1.0";
    readonly 'platform.menuBar': "1.1";
    readonly 'platform.pick': "1.0";
    readonly 'platform.popupMenus': "1.4";
    readonly 'platform.haptics': "1.0";
    readonly 'platform.device': "1.0";
    readonly 'platform.notify': "1.5";
    readonly 'platform.links': "1.0";
    readonly 'platform.searchIndex': "1.1";
    readonly 'platform.keyStore': "1.3";
    readonly 'platform.wake': "1.0";
    readonly 'platform.dragOut': "1.0";
    readonly 'platform.trash': "1.0";
    readonly 'platform.bookmarks': "1.0";
    readonly 'platform.onnx': "1.0";
}>;
/**
 * The older majors of platform-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;

/** Every step of platform-kit's translations. */
declare const TRANSLATIONS: readonly AnyTranslation[];

/** The system's spell checker (the desktop app's on a Mac: NSSpellChecker), for menus the page draws itself. */
interface SpellingService {
    /** A misspelled word's suggestions (perhaps none); null if it is spelled right, or the spell checker did not answer. */
    suggest(word: string): Promise<string[] | null>;
    /** Take a word as spelled right from now on, in the system's own dictionary. */
    learn(word: string): void;
}

/** One of the system's voices (0254). */
interface SystemVoice {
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
interface SpokenPassage {
    sampleRate: number;
    /** 16-bit PCM, little-endian, one channel, as base64. */
    audio: string;
    marks: {
        from: number;
        to: number;
        at: number;
        kind: 'word' | 'sentence';
    }[];
}
/** The system's voices (0254: the desktop app's, on a Mac from macOS 14; the iPhone app's, from iOS 17). */
interface SpeechService {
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
interface SpeechReading {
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
    /**
     * Where the player asks for each passage itself (0811), a voice the app does not render: one of the page's feature's
     * own routes (a POST taking JSON), with a body for each passage, in order. So it reads on where the page cannot
     * answer `want` (suspended on a phone). The page goes on answering `want` too: an app before 1.2 asks it, and one
     * that cannot reach the host. @since platform.speech 1.2
     */
    ask?: SpeechAsk;
}
/** A feature's own route, and a body for each passage, which the app's player asks the host. @since platform.speech 1.2 */
interface SpeechAsk {
    route: {
        method: string;
        path: string;
    };
    bodies: unknown[];
}
/**
 * What the core gives the app of a reading's `ask` (0811): the route's address and headers, made for the feature whose
 * page asked, a body for each passage. Never a page's to give: the core drops one a page passes.
 */
interface SpeechHostAsk {
    url: string;
    headers: {
        [name: string]: string;
    };
    bodies: string[];
}
/**
 * What the player tells of a reading (0695): a passage begun, a word said (a range of the passage's text), a passage
 * it wants given (a voice the app does not render), paused or playing again by the person elsewhere (the lock screen,
 * a call, headphones taken out), its end, or why it stopped. @since platform.speech 1.1
 */
type SpeechReadingEvent = {
    reading: string;
    kind: 'passage';
    passage: number;
} | {
    reading: string;
    kind: 'word';
    passage: number;
    from: number;
    to: number;
} | {
    reading: string;
    kind: 'want';
    passage: number;
} | {
    reading: string;
    kind: 'state';
    state: 'playing' | 'paused';
} | {
    reading: string;
    kind: 'end';
} | {
    reading: string;
    kind: 'error';
    message: string;
};
/** The app's own player (0695). One reading at a time: a reading started stops the one before. @since platform.speech 1.1 */
interface SpeechPlayer {
    read(reading: SpeechReading): Promise<void>;
    /** A passage it wanted, rendered by the page (a voice of the host's), or why it could not be. */
    give(reading: string, passage: number, said: SpokenPassage | {
        failed: string;
    }): void;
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
interface FileBytes {
    readonly size: number;
    readonly type: string;
    arrayBuffer(): Promise<ArrayBuffer>;
}
/** A file handed to the device: its name (never a path), its media type if known, its bytes. */
interface PlatformFile {
    name: string;
    type?: string;
    data: Uint8Array | FileBytes;
}

/**
 * A file saved where the person says (0369, step 3): the desktop app's save dialog, an iPhone's share sheet (Save to
 * Files, AirDrop…), a browser's downloads. Every device has it.
 */
interface SaveService {
    /** Handed over to be saved; resolves once it is (where to, and whether, is the person's to say: not told). */
    save(file: PlatformFile): Promise<void>;
}

/** What is shared: a title, words, an address, files; any of them. */
interface Shared {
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
interface ShareService {
    /** Whether it can share this (some share an address and words, not files). */
    can(what: Shared): boolean;
    /** Shared: true; the person cancelled: false. Rejects where it could not be. */
    share(what: Shared): Promise<boolean>;
}

/** Opening elsewhere (0369, step 3): an address in its own app (the browser, mail), a file in another app. */
interface OpenService {
    /** An address opened in its own app (the system's browser for the web, its mail app for `mailto:`), never in the page. */
    link(url: string): void;
    /**
     * A file offered to the device's other apps to open (an iPhone's Open In…), resolving once one has it or the person
     * closed the choice; rejects where no app opens it. Absent where the device cannot (a browser: saved instead).
     */
    file?(file: PlatformFile): Promise<void>;
}

/** An item of Kuraa's in the app's menu bar: what is said when it is chosen, its words, its keys. */
interface MenuBarItem {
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
interface MenuBarMenu {
    id: string;
    label: string;
    items: (MenuBarItem | null)[];
}
/**
 * The app's menu bar (0369, step 4): a computer's (the desktop app's), later an iPad's. Kuraa's items are put in it,
 * all at once, beside the app's own (About, Quit, Edit's, Window's, which stay the app's); the app says which is
 * chosen. A device with no menu bar (a phone, a browser) has none of this.
 */
interface MenuBarService {
    /** Kuraa's items, in place of those set before; none (`[]`) takes them all away. */
    set(menus: MenuBarMenu[]): Promise<void>;
    /** Be told the id of an item chosen. Returns how to stop. */
    onChoose(fn: (id: string) => void): () => void;
}

/** A file the person chose: its name, its type, its bytes; where a folder's files were chosen, its path in it. */
interface PickedFile {
    name: string;
    type: string;
    data: FileBytes;
    /** Its path within the folder chosen ('Project/Draft/1.rtf'), for a folder's files. */
    path?: string;
}
/** What a folder of this device's is chosen for, which the dialog says: a workspace, new workspaces, data, a component. */
type FolderPurpose = 'open' | 'workspaces' | 'data' | 'component';
/**
 * Choosing (0369, step 4): files with the system's picker (a computer's dialog, an iPhone's Files), on every device;
 * a folder's files where the device can; a folder of this device's, by its path, where the app has a dialog for the
 * host on the device (the desktop app).
 */
interface PickService {
    /**
     * Files the person chose, none (`[]`) where they chose none. `accept`: media types or name endings
     * ('application/json', '.json'); `multiple`: more than one.
     */
    files(o?: {
        accept?: string[];
        multiple?: boolean;
    }): Promise<PickedFile[]>;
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
interface PopupMenuItem {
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
     * One of the system's own edits (0791: a text's right-click menu), done by the system on what has the focus, as its
     * Edit menu's Cut, Copy and Paste are: drawn as the system draws that item, its words and keys its own, and when it
     * is chosen, the menu answers none (the system has done it). A system without them shows the item as any other.
     * @since platform.popupMenus 1.3
     */
    edit?: 'cut' | 'copy' | 'paste';
    /**
     * A line to read, never chosen (1017): a heading over the items after it, or a note, greyed. The page hands such a
     * menu only to a device that offers 1.4. @since platform.popupMenus 1.4
     */
    line?: 'heading' | 'note';
    /** It takes something away: drawn as the system draws such an item (red). @since platform.popupMenus 1.4 */
    danger?: boolean;
    /** A smaller line under its words (how far a copy has come). @since platform.popupMenus 1.4 */
    detail?: string;
}
/** A menu of the page's, at a point of the page (its CSS pixels from the top left), `null` a line between items. */
interface PopupMenu {
    at: {
        x: number;
        y: number;
    };
    items: (PopupMenuItem | null)[];
}
/**
 * The system's own menus, for the page's (0369, step 4): a right-click's, a file's, drawn by the system as its other
 * apps' are. Where the device has none (a browser), the page draws its own.
 */
interface PopupMenuService {
    /** Shown at its point; the id of the item chosen, null where it was closed with none. */
    show(menu: PopupMenu): Promise<string | null>;
}

/** How heavy a tap is felt. */
type HapticWeight = 'light' | 'medium' | 'heavy';
/** What a notice's feel says: done, careful, or failed. */
type HapticNotice = 'success' | 'warning' | 'error';
/**
 * The device's touch feedback (0369, step 4): a tap felt, as its other apps give one. A phone's feedback generators,
 * a Mac's trackpad (felt only under a finger on it), a vibration where the browser has one on a touch screen; none on
 * most computers. Said and forgotten: nothing comes back.
 */
interface HapticsService {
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
interface DragOutService {
    /** The drag under way is of these files (or folders) of this computer, each by its full path. */
    carry(paths: string[]): void;
    /** The drag is over: it is of none. */
    end(): void;
}

/**
 * What the device says of its power and its network (0389), each fact only where it tells it (a browser tells little),
 * never guessed.
 */
interface DeviceFacts {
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
interface DeviceService {
    /** The facts as last told: none yet where the device has not said (just started). */
    facts(): DeviceFacts;
    /** Told each time they change. Returns how to stop. */
    onChange(fn: (facts: DeviceFacts) => void): () => void;
}

/**
 * A notification (0391): what the system shows the person while Kuraa is not in front, in its own place for them
 * (Notification Centre, the lock screen).
 */
interface SystemNotification {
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
    open?: {
        workspace: string;
        path?: string;
        person?: string;
    };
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
interface NotifyService {
    /** Show it: whether it was (false: the person has not allowed them, or Kuraa is in front). */
    show(notification: SystemNotification): Promise<boolean>;
    /**
     * Ask the person now whether Kuraa may show them, while Kuraa is in front (a phone asks only then, and `show` is for
     * while it is not; a browser asks only from a click): whether they allow them. Asked once; after, what they said.
     */
    allow(): Promise<boolean>;
    /** Told when one is clicked, with what it opens. Returns how to stop. Absent on the host's side: the app opens it. */
    onOpen?(fn: (open: {
        workspace: string;
        path?: string;
        person?: string;
    }) => void): () => void;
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
    /**
     * The number on the app's icon (1114 §7): how many things are new; 0, none shown. Shown only where the person
     * allows it, as the system has it. An app from before does nothing. @since platform.notify 1.4
     */
    badge?(count: number): Promise<void>;
    /**
     * The system's own settings of Kuraa's notifications opened (1123), where the person has said no to them and only they
     * can say otherwise: whether they were. The page's side alone; absent in a browser, which has none a page can open. An
     * app from before opens nothing: false. @since platform.notify 1.5
     */
    openSettings?(): Promise<boolean>;
}

/**
 * Links to Kuraa that other apps open (0391, step 2): `kuraa://open?workspace=…&path=…`, and `new`, `add`, `command`,
 * from Shortcuts, a launcher, a script, a web page. The app registers the scheme with the system and tells its own
 * page of each, whole, as it came; the page does what it says.
 */
interface LinksService {
    /**
     * Told of each link as it comes, and of those that came before anything listened (one that started the app): each
     * once. Returns how to stop.
     */
    onLink(fn: (url: string) => void): () => void;
}

/** A document as the system's search is given it (0391, step 3). */
interface SearchItem {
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
interface SearchIndexService {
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
interface KeyStoreService {
    /** The secret kept by this name; null where none is. */
    get(name: string): Promise<string | null>;
    /**
     * Kept by this name, in place of any kept by it before. Refused for this device's keys the app's signer holds (they are
     * put there by `make` alone), and, where one is kept, for an identity's or a recovery key's name (never written over;
     * the same secret again is nothing to do): 0971.
     */
    set(name: string, secret: string): Promise<void>;
    /** Taken out; nothing where none was. */
    remove(name: string): Promise<void>;
    /**
     * The secret kept by this name once the person has said it is them (0578: Touch ID or the Mac's password, Face ID,
     * Touch ID or the passcode on an iPhone, Windows Hello), the system's dialog saying `reason`, which finishes the
     * sentence "Kuraa is trying to …" ("add Ada's iPhone to your devices"); null where none is kept. Refused with
     * `PresenceDeclined` where they do not; given without asking where the device has no way to ask (no password set, a
     * Linux desktop). Only the recovery key (`recovery/<public key>`) is given this way, in the app's words, whatever
     * `reason` says (0971); the identity's key is read only into the app's signer (`unlockHold`), and `get` refuses both.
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
     * and its signer signs with the key, for that act, only what the act signs (0743, step 5). Refused without one, or
     * with one that is not an act, before anything is asked (0971).
     * @since platform.keyStore 1.2
     */
    unlockHold?(name: string, reason: string, publicKey: string, act?: string): Promise<boolean | null>;
}
/** The person did not say it was them when the system asked (0578: KeyStoreService.unlock): nothing is given. */
declare class PresenceDeclined extends Error {
    readonly presenceDeclined = true;
    constructor(message?: string);
}

/**
 * The system's Trash (0541: the Trash on a Mac, the Recycle Bin on Windows, the freedesktop trash on Linux), the app's
 * own: a file or folder moved there, for the person to take back from it as they take back anything else. The host's
 * side only: where a device offers none, the host keeps what it puts away itself.
 */
interface TrashService {
    /** The file or folder at this absolute path moved to the Trash; thrown where it could not be. */
    put(path: string): Promise<void>;
}

/** A tensor given to a model or given back: its name in the model, its numbers, and its shape. */
type OnnxTensor = {
    name: string;
    type: 'float32';
    dims: number[];
    data: Float32Array;
} | {
    name: string;
    type: 'int64';
    dims: number[];
    data: BigInt64Array;
};
/** How a model is run: on how many threads (1 where unsaid). */
interface OnnxOptions {
    threads?: number;
}
/**
 * A model of the ONNX format run by ONNX Runtime in the device's own app (0812: an iPhone's, whose host runs no native
 * code of its own but what it carries), the host's side only: Kokoro's voice there. On the CPU; while the app is in the
 * background, paced to stay within what the system lets an app spend there (iOS ends one that takes 80% of a core
 * over a minute). One run at a time for each model.
 */
interface OnnxService {
    /** The model in the file at this absolute path, loaded: a number naming it. Thrown where it could not be. */
    open(path: string, options?: OnnxOptions): Promise<number>;
    /** A run of the model: its outputs, by the names `outputs` says, each as it gave it. Thrown where it failed. */
    run(model: number, inputs: OnnxTensor[], outputs: string[]): Promise<OnnxTensor[]>;
    /** The model let go of (its memory the app's again). */
    close(model: number): Promise<void>;
}

/** Where a bookmark's folder is now (BookmarksService.resolve), and whether its bookmark is to be made again. */
interface BookmarkFound {
    path: string;
    stale: boolean;
}
/**
 * Bookmarks of folders (0700 step 3: on a Mac, the system's bookmark data): a workspace's folder found again after the
 * person moved or renamed it on its disk, as the Finder finds an alias's original. The host's side only; where a device
 * offers none, the host asks the person where the folder went.
 */
interface BookmarksService {
    /** A bookmark of the file or folder at this absolute path, as text to keep; thrown where none could be made. */
    make(path: string): Promise<string>;
    /** Where a bookmark's file or folder is now; null where it is gone (deleted, or on a disk not here). Never asks the person, nor mounts a disk. */
    resolve(bookmark: string): Promise<BookmarkFound | null>;
}

/** This device's registration for waking by push (0400): the app's wake relay, its push token, its environment. */
interface WakeRegistration {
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
interface WakeService {
    /** Its registration, once the system has given the app a push token; null where it has none (no relay, refused). */
    registration(): Promise<WakeRegistration | null>;
}

/** Every service of the contract, by name. A device offers some of them, or none. */
interface PlatformServices {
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
    onnx: OnnxService;
    bookmarks: BookmarksService;
}
/** A service by its name: 'spelling'. */
type PlatformServiceName = keyof PlatformServices;
/** A service as a feature's `uses` and `needs` name it: 'platform.spelling'. `platform` is a first-party id no feature takes. */
type PlatformServiceRef = `platform.${PlatformServiceName}`;
/** Where a service may be given: in the page, or (later) to the device's own host. */
type PlatformSide = 'page' | 'host';
/** What the contract says of each service. */
interface PlatformServiceInfo {
    /** Where it may be given. */
    readonly sides: readonly PlatformSide[];
    /**
     * Whether a page that is not the app's own (a joined host's, 0127) may ask it; else only the app's own hub's pages:
     * the one rule the app tells its pages by (`forPage`, 1000 K10), as its shell answers them.
     */
    readonly anyPage: boolean;
    /** What it is, for people: "Needs the system's voices, which this app does not offer." */
    readonly label: string;
}
declare const PLATFORM_SERVICES: {
    readonly [K in PlatformServiceName]: PlatformServiceInfo;
};
/** The version this catalog speaks of a service (POINTS' `platform.<name>`): '1.1'. */
declare const platformVersion: (name: PlatformServiceName) => PointVersion;
/**
 * A version an app reports as the catalog reads it: `major.minor`; a whole number (an app from before 0403) its `.0`;
 * anything else none.
 */
declare function reportedVersion(said: unknown): PointVersion | null;
/** Of an app's report, the services one side may be given (`PLATFORM_SERVICES`' `sides`): the page's, or the host's; each version as the catalog reads it. */
declare function reportFor(side: PlatformSide, report: PlatformReport | undefined): PlatformReport;
/**
 * Of an app's report, what one of its pages is told (1000 K10): all of it on the app's own pages; on another's (a joined
 * host's, 0127), only the services any page may ask (`anyPage`). Versions as the app said them.
 */
declare function forPage(report: PlatformReport | undefined, own: boolean): PlatformReport;
/** Whether a name is one of the contract's services. */
declare const isPlatformService: (name: string) => name is PlatformServiceName;
/** The service a `uses` or `needs` entry names ('platform.speech' → 'speech'), or null where it names none of the platform's. */
declare function platformServiceOf(ref: string): PlatformServiceName | null;
/**
 * What an app reports it gives: each service by name, at the version it offers (`"1.1"`; an app from before 0403 a
 * whole number, its major). A name it does not know, ignored.
 */
type PlatformReport = {
    readonly [service: string]: string | number;
};
/** One call to the app: a service, one of its methods, the arguments; its answer, or a rejection saying why. */
type PlatformCall = (service: string, method: string, args: Json[]) => Promise<unknown>;
/**
 * The app telling the page: `fn` given each value it says of a service's event (`menuBar`'s `choose`).
 * Returns how to stop.
 */
type PlatformListen = (service: string, event: string, fn: (value: unknown) => void) => () => void;
/** What this device offers, as the page (or later the host) has it. */
interface Platform {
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
/**
 * Of the platform's points a feature's manifest requires (`{ "platform.menuBar": "1.0" }`, 0403), the services this
 * device does not offer at a version serving them, by name, in their order: one this page does not know at all (a
 * feature written for a newer catalog) among them, as it cannot be given either.
 */
declare function platformLacks(requires: {
    readonly [point: string]: string;
} | undefined, platform: Platform): string[];
/** A service as people read it, for a row that says why a feature is not in use: "the system's voices". */
declare const platformServiceLabel: (name: string) => string;

/** Bytes as base64, for a call to the app: what its channel carries (JSON). With no dependency on the page or the host. */
declare function base64(bytes: Uint8Array): string;
/** Bytes from base64, as the app's channel carries them back. */
declare function unbase64(text: string): Uint8Array;
/** A file's bytes, whichever it was given as. */
declare const bytesOf: (data: PlatformFile["data"]) => Promise<Uint8Array>;
/** A notification as the app is given it: only what the contract names, each word a string. */
declare function notificationJson(n: SystemNotification): Json;
/** A document as the app is given it for the system's search: only what the contract names, each word a string. */
declare function searchItemJson(item: SearchItem): Json;
/** What a click opens, as the app says it: null where it says nothing that can be opened. */
declare function openedOf(said: unknown): {
    workspace: string;
    path?: string;
    person?: string;
} | null;
/** The facts as the app says them: only what the contract names, each a boolean. */
declare function deviceFacts(said: unknown): DeviceFacts;
/**
 * The catalog: from what the app reports and how to call it (and how it tells the page: `listen`), each service it
 * gives at the version this contract speaks; else, where the page has one of its own (a web standard that really does
 * it: `web`), that; else none.
 */
declare function makePlatform(report?: PlatformReport, call?: PlatformCall, web?: Partial<PlatformServices>, listen?: PlatformListen): Platform;
/** A device that offers nothing: a page with no app around it, and none of its own. */
declare const NO_PLATFORM: Platform;

export { NO_PLATFORM, PLATFORM_SERVICES, POINTS, PresenceDeclined, SERVED, TRANSLATIONS, base64, bytesOf, deviceFacts, forPage, isPlatformService, makePlatform, notificationJson, openedOf, platformLacks, platformServiceLabel, platformServiceOf, platformVersion, reportFor, reportedVersion, searchItemJson, unbase64 };
export type { BookmarkFound, BookmarksService, DeviceFacts, DeviceService, DragOutService, FileBytes, FolderPurpose, HapticNotice, HapticWeight, HapticsService, KeyStoreService, LinksService, MenuBarItem, MenuBarMenu, MenuBarService, NotifyService, OnnxOptions, OnnxService, OnnxTensor, OpenService, PickService, PickedFile, Platform, PlatformCall, PlatformFile, PlatformListen, PlatformReport, PlatformServiceInfo, PlatformServiceName, PlatformServiceRef, PlatformServices, PlatformSide, PopupMenu, PopupMenuItem, PopupMenuService, SaveService, SearchIndexService, SearchItem, ShareService, Shared, SpeechAsk, SpeechHostAsk, SpeechPlayer, SpeechReading, SpeechReadingEvent, SpeechService, SpellingService, SpokenPassage, SystemNotification, SystemVoice, TrashService, WakeRegistration, WakeService };
