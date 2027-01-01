export { D as DocumentHeaderFields, a as DocumentTitle, b as DocumentType, F as FileIcon, M as MergeResult, c as MergeSide, O as OWN_NAME, P as ParsedDocument, R as Reference, S as ShownGlyph, d as ShownGlyphPage, e as ShownText, f as SourceMap, o as ownerOf } from './shared-index.d.js';
import 'prosemirror-model';

/** A point's version, as people and manifests write it: '4.15'. */
type PointVersion = `${number}.${number}`;
/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
declare function versionParts(version: PointVersion): {
    major: number;
    minor: number;
};
/**
 * A component's id, as a pattern to put inside another (a route's path, a room's map's name): one of Kuraa's own is a
 * lower-case word ('annotations'); one from elsewhere is its publisher's word, a dot, and its own (0196:
 * 'acme.wordcloud'). The one way it is written (1000 K10): feature-kit gives it as `FEATURE_ID`, and the kits, the
 * host and the page read it from here; the session, which imports no package of Kuraa's (0627), writes it again, held
 * to it by its test.
 */
declare const FEATURE_ID_PATTERN = "[a-z][a-z0-9-]{0,40}(?:\\.[a-z][a-z0-9-]{0,40})?";
/** A component's id (FEATURE_ID_PATTERN), whole. */
declare const FEATURE_ID: RegExp;
/**
 * A point's id: the offering component's id (FEATURE_ID: 'files', or one from elsewhere, 'acme.wordcloud'), a dot,
 * and a name of letters, digits and dashes: 'files.rows', 'acme.wordcloud.shapes', 'platform.menuBar'. Its
 * component's is all before the last dot. The one way it is written (1000 K10): a token's, a manifest's, a format's.
 */
declare const POINT_ID: RegExp;

/**
 * A contribution point (0468): its id (the offering component's id, a dot, a name: `files.rows`) and its version,
 * carrying the type of what is contributed to it. Made with contributionPoint(); compared by id and version, never by
 * identity. A service point (`ServicePoint`) is the other kind of point: called, not contributed to.
 */
interface ContributionPoint<T = unknown> {
    readonly id: string;
    readonly version: number;
    /** Never set: it carries the contributions' type. */
    readonly contribution?: T;
    /** Never set: what keeps a service point's token from being taken for one (0468). */
    readonly kind?: 'contribution';
}
/**
 * A contribution point, by its name before 0468.
 * @deprecated Since 0468: `ContributionPoint`. Kept until feature-kit's next planned major (0434 §2).
 */
type ExtensionPoint<T = unknown> = ContributionPoint<T>;

/** A contribution point's token, for its /contract entry: `contributionPoint<RowExtension>('files.rows', 1)`. */
declare function contributionPoint<T>(id: string, version: number): ContributionPoint<T>;
/**
 * A contribution point's token, by its name before 0468.
 * @deprecated Since 0468: `contributionPoint`. Kept until feature-kit's next planned major (0434 §2).
 */
declare const extensionPoint: <T>(id: string, version: number) => ContributionPoint<T>;
/**
 * A service point (0468): its id (the offering component's id, a dot, a name: `references.libraries`; the core's under
 * `kuraa.`) and its major, carrying the type of the service offered at it. Made with servicePoint(); asked for with
 * `ctx.service(POINT)`, which gives that type, and offered from a part's `services` with `offer(POINT, service)`.
 * Compared by id and version, never by identity: a part is given the major its manifest names (0434 §4), and a token of
 * another major than the manifest's is refused.
 */
interface ServicePoint<T extends object = object> {
    readonly id: string;
    readonly version: number;
    readonly kind: 'service';
    /** True on the core's own page services, which the page always gives: `ctx.service` gives them, never null. */
    readonly always?: boolean;
    /** Never set: it carries the service's type. */
    readonly service?: T;
}
/** A service point's token, for its /contract entry: `servicePoint<ReferenceLibraries>('references.libraries', 1)`. */
declare function servicePoint<T extends object>(id: string, version: number): ServicePoint<T>;
/** A service offered at a service point (a part's `services`). */
interface Offer<T extends object = object> {
    readonly point: ServicePoint<T>;
    readonly service: T;
}
/** A service offered, its type checked against the point's: `services: [offer(REFERENCE_LIBRARIES, libraries)]`. */
declare function offer<T extends object>(point: ServicePoint<T>, service: T): Offer<T>;
/**
 * A part's services as it gives them: a list of offers (0468), or, as before it, a map of name to service (kept until
 * the kits' next planned majors, 0434 §2).
 */
type OfferedServices = readonly Offer[] | {
    readonly [name: string]: object;
};
/** A part's services by name, whichever way it gave them (a list of offers, or a map); undefined for none. */
declare function servicesByName(given: OfferedServices | undefined): {
    [name: string]: object;
} | undefined;
/** The offers among a part's services, each with its point's major (a map gives none). */
declare const offersOf: (given: OfferedServices | undefined) => readonly Offer[];
/** The name of a service asked for, by its token or (before 0468) by its name. */
declare const serviceName: (asked: string | {
    readonly id: string;
}) => string;
/**
 * Why a service may not be asked for, or offered, with this token: one of another major than the one its manifest names
 * (`named`, `major.minor`), so that what it is given is not what its code expects. Null for a name (before 0468), for a
 * point the manifest does not name (refused apart), and for a token of the major named.
 */
declare function serviceMajorProblem(token: string | {
    readonly id: string;
    readonly version: number;
}, named: string | undefined): string | null;
/** What a component brings to another's point: the point it was written for, and what it gives. */
interface Contribution<T = unknown> {
    readonly point: ExtensionPoint<T>;
    /** What it gives (absent for one made from its component's context: `opened`). */
    readonly contribution: T;
    /**
     * What it gives, made from its own component's context where that is open (contributeOpened): a host half's, made
     * once for each workspace it is open for.
     */
    readonly opened?: (ctx: never) => T;
}
/** A contribution, its type checked against the point's: `contribute(ROWS, { drop })`. */
declare function contribute<T>(point: ExtensionPoint<T>, contribution: T): Contribution<T>;
/**
 * A host half's contribution made from its own context (`WorkspaceContext`), for what it gives that reads the workspace
 * as the component does (its files, its companions, its settings): `contributeOpened(PROPERTIES, (ctx) => ({ … }))`.
 * Made once for each workspace the component is open for, when first asked for, and given up when it closes; not
 * asked for while it is not open. A page's halves have one context each and need none of this: on the page, such a
 * contribution is passed over.
 */
declare function contributeOpened<T, C>(point: ExtensionPoint<T>, make: (ctx: C) => T): Contribution<T>;
/** A contribution as its point's component is given it: from which component, and what it gives. */
interface Contributed<T> {
    /** The id of the component it is from. */
    from: string;
    value: T;
}
/** How a point is written down where only its name is wanted (Settings, FeatureStatus): `files.rows@1`. */
declare const pointKey: (p: {
    id: string;
    version: number;
}) => string;
/** The component a point's id names (`files` of `files.rows`, `acme.wordcloud` of `acme.wordcloud.shapes`). */
declare const pointOwner: (id: string) => string;
/** What a half of a component says of extension points. */
interface Extending {
    id: string;
    provides?: readonly ExtensionPoint[];
    contributes?: readonly Contribution[];
}
/** What is wrong with what a half says of extension points, in words; null if nothing. */
declare function extendingProblem(f: Extending): string | null;
/** A loop among the components' `requires` (`a`, `b`, `a`), or null. A required component not here is no loop. */
declare function requiresLoop(list: readonly {
    id: string;
    requires?: readonly string[];
}[]): string[] | null;
/**
 * Whether a component is in use, given whether each is on by itself
 * (`onAlone`) and what each requires: on, and every component it requires in
 * use, all the way down. A required component that is not here is not in use.
 */
declare function inUseWith(id: string, onAlone: (id: string) => boolean, requiresOf: (id: string) => readonly string[] | undefined, seen?: ReadonlySet<string>): boolean;
/**
 * A contribution made safe for its point's component: each function in it
 * (itself, or one of its own fields) wrapped, so that one that throws or
 * rejects is reported (`failed`) and taken as having said nothing
 * (undefined). A component built on another cannot break it.
 */
declare function guarded<T>(value: T, failed: (e: unknown) => void): T;
/**
 * The contributions to a point, for the component asking (`asker`, which must
 * offer it): those of the components in use (`inUse`, in their order) written
 * for this point and version, each guarded, its failures reported with the id
 * of the component it is from.
 */
declare function contributionsTo<T>(asker: Extending, point: ExtensionPoint<T>, inUse: readonly Extending[], failed: (from: string, e: unknown) => void, 
/** One made from its component's context (contributeOpened): made, or as made before; undefined where it is not open. Unsaid: passed over. */
opened?: (from: string, make: (ctx: never) => unknown) => unknown): Contributed<T>[];
/** Why a contribution is not used, whichever components are on: its point is offered by none here, or not in its version. */
interface PassedOver {
    /** The component whose contribution it is. */
    from: string;
    point: string;
    version: number;
    /** The versions of the point the component offering it has; none: no component here offers it. */
    offered: number[];
}
/** The contributions no component here could use (Settings says why), from every half loaded, on or off. */
declare function passedOver(halves: readonly Extending[]): PassedOver[];

/**
 * What the budget is made from of the device's facts (platform-kit's `DeviceFacts`, which satisfies it), so that this
 * kit, which both halves share, names no other kit (0434 §1).
 */
interface BudgetFacts {
    /** The system asked every app to save battery. */
    lowPower?: boolean;
    /** Running on its battery: said, never counted (0389, *Decided* 2). */
    onBattery?: boolean;
    /** The network costs. */
    expensive?: boolean;
    /** The person asked every app to save data. */
    constrained?: boolean;
    /** A network at all. */
    online?: boolean;
}
/** Spend as usual, or save. */
type Spend = 'spend' | 'save';
/** What the device may spend now (0389). */
interface Budget {
    battery: Spend;
    data: Spend;
    /** A network at all: where the device has not said, online. */
    online: boolean;
}
/** A person's choice for this device: follow the system (the default), or save always, or never. */
type SaveChoice = 'system' | 'always' | 'never';
/** This device's two choices (Settings › Host). */
interface SaveChoices {
    saveBattery: SaveChoice;
    saveData: SaveChoice;
}
declare const SAVE_CHOICES: readonly SaveChoice[];
declare const DEFAULT_SAVE_CHOICES: SaveChoices;
/** Nothing saved: a device that says nothing, a server. */
declare const SPEND: Budget;
/** The budget from the facts and the person's choices. */
declare function budgetOf(facts: BudgetFacts, choices?: SaveChoices): Budget;
/** Whether two budgets are the same. */
declare const sameBudget: (a: Budget, b: Budget) => boolean;
/** A round on a clock's resting pace while the device saves its battery (0389): a quarter of an hour. */
declare const RESTING_MS: number;
/**
 * Whether a round on a clock (looking at a device, a library) is due now, `lastMs` after the last one began (ms since
 * the epoch, 0 for none): never offline; while saving battery, only once RESTING_MS has passed; else whenever the
 * clock says. News of a change, or a commit, starts a round whatever this says: only the clock's rounds are paced.
 */
declare function roundDue(budget: Budget, lastMs: number, now?: number): boolean;

/**
 * A kind of notice as its component declares it (1113 §4: its manifest's `notices.kinds`), the person's to turn off:
 * its id, the feature's own or that, a dot and words of its own (`comments`, `acme.cloud.synced`); what its switch is
 * called; and `off`, where it is off until the person turns it on.
 */
interface NoticeKindDeclared {
    id: string;
    label: string;
    off?: boolean;
}
/** A kind's id: words of lower-case letters, digits and dashes, with dots between; 80 characters at most. */
declare const NOTICE_KIND_ID: RegExp;
/**
 * The core's own kinds (1113 §4), which no component declares: a render or run you asked for, done or failed, after
 * long enough to leave (`done`); sync trouble that lasts (`sync`); an update ready to install (`update`).
 */
declare const CORE_NOTICE_KINDS: readonly NoticeKindDeclared[];
/**
 * Whether a kind is never the person's to turn off (1113 §1: some must be seen whatever is on): what needs you, which
 * asks something only they can answer or says work of theirs is at risk.
 */
declare const noticeKindAlways: (kind: string) => boolean;
/** A component's kinds, as their switches are shown together under its name (1113 §4; 1114 §7): the core's under the app's. */
interface NoticeKindGroup {
    /** Its component's id; null: the core's. */
    component: string | null;
    name: string;
    kinds: NoticeKindDeclared[];
}
/** Whether a kind is one of the core's own. */
declare const coreNoticeKind: (kind: string) => boolean;
/**
 * Whether a kind is a feature's to declare and to say: the feature's id, or that, a dot and words of its own. Never one
 * of the core's.
 */
declare function noticeKindOf(feature: string, kind: string): boolean;
/**
 * The kinds of before 1113, the core's three and the comments': what a feature whose manifest declares none may say
 * (`kuraa.host` before 6.11).
 */
declare const NOTICE_KINDS: readonly ["comments", "done", "sync", "update"];
/**
 * A notice's kind, by its id: one of the core's (`CORE_NOTICE_KINDS`), or one the manifest of the feature that says it
 * declares (`notices.kinds`): a comment or reply on a document of yours, or replying to yours, is the comments'
 * (`comments`).
 */
type NoticeKind = string;
/** What a notice says. */
interface Notice {
    kind: NoticeKind;
    /** What happened, in a line: "Ana replied to your comment". */
    title: string;
    /** A line or two more: the reply's words, the document's name. */
    body?: string;
    /** The document of the workspace a click opens; else the workspace. */
    path?: string;
    /** One of a kind at a time: another with the same tag takes its place. */
    tag?: string;
}
/**
 * Whether the person's settings of the component that shows them leave a kind on: each is, unless turned off; one its
 * declaration has off (`declared.off`), only once turned on.
 */
declare function noticeKindOn(settings: {
    readonly [key: string]: unknown;
} | null | undefined, kind: NoticeKind, declared?: Pick<NoticeKindDeclared, 'off'>): boolean;
/** A notice as given, or null: a kind's id (whose it is, the host checks) and a title; the rest only where it is words. */
declare function noticeOf(said: unknown): Notice | null;

/** An event happened once; a condition is true until it is withdrawn. */
declare const NOTIFICATION_NATURES: readonly ["event", "condition"];
type NotificationNature = (typeof NOTIFICATION_NATURES)[number];
/**
 * How much it asks of the person: `passing`, said once and not kept; `normal`, kept in the list; `urgent`, what asks
 * something only they can answer, or work of theirs at risk (1114 §3: the one bar over the page).
 */
declare const NOTIFICATION_IMPORTANCE: readonly ["passing", "normal", "urgent"];
type NotificationImportance = (typeof NOTIFICATION_IMPORTANCE)[number];
/** A key within its source: letters, digits and `. _ : @ / -`, 200 characters at most ("c_81f2", "sync", "reply/c_81f2"). */
declare const NOTIFICATION_KEY: RegExp;
/** A button of a notification's, answered by the component that raised it. */
interface NotificationAction {
    id: string;
    label: string;
}
/**
 * What a notification is about, which a click opens: a document of the workspace, and a place in it. A place the
 * window opens at is one as a search match says it (`{ line, at, query, caseSensitive }`: its line from 1, where it
 * starts there, the words): found again in the document as it is when opened, so edits meanwhile do not move it.
 */
interface NotificationAbout {
    path?: string;
    anchor?: Anchor;
}
/** An event said together with others (`NotificationGiven.together`). */
interface NotificationTogether {
    who: string;
    said: string;
}
/** A notification as a component gives it (`raise`). */
interface NotificationGiven {
    /**
     * Stable, from the fact, within the component and the workspace it is raised in: raised again with the same key, it
     * takes the earlier one's place.
     */
    key: string;
    /** Its kind, one the component's manifest declares (`notices.kinds`), or the core's for the core's own. */
    kind: string;
    /** `event` where unsaid. */
    nature?: NotificationNature;
    /**
     * When its fact happened (an event), or since when it is true (a condition), in milliseconds: as the data says it
     * (a comment's time, a commit's), so that every device working the notification out gives it the same, and never
     * the moment it was worked out. The key and this time together are the fact: what the person saw or dismissed is
     * that fact, and the same key with a later time is news again. An event that is kept must say it; one older than
     * thirty days is not kept. A condition that cannot say it is true since this device first raised it, until it is
     * withdrawn: so one dismissed here stays dismissed across restarts, but on another device only where that device
     * raised it before the dismissal.
     */
    at?: number;
    /** `normal` where unsaid. */
    importance?: NotificationImportance;
    /** The persons it is for, by identity ID, where it is not this device's person's alone (1113 §8). */
    for?: string[];
    about?: NotificationAbout;
    /** The person whose act it was, by identity ID: for grouping, and so that none is said of your own. */
    by?: string;
    /** What happened, in a line of plain words: "Ana replied to your comment". */
    title: string;
    /**
     * How it is said together with others about the same document, in one line over them: who did it, and what, `{who}`
     * standing for everyone who did the same ("{who} commented": "Mateo and Ana commented"). @since kuraa.host 6.17
     */
    together?: NotificationTogether;
    /** A line or two more. */
    body?: string;
    actions?: NotificationAction[];
}
/** A notification as the list keeps it (not `Notification`, the browser's own): whose it is and since when, beside what was given. */
interface NotificationKept extends Omit<NotificationGiven, 'nature' | 'importance' | 'about'> {
    /**
     * Its key in the device's list (`notificationKey`): its source, the workspace it was raised in and the key given
     * ("comments:field-notes:c_81f2"; of no workspace, "core::update"), so that the same key in two workspaces is two.
     */
    key: string;
    /** Its key as its source gave it: with `source` and `about.workspace`, what `key` is made of, so that nobody takes `key` apart. */
    id: string;
    /** The component that raised it, by its feature's id; `core` for the core's own. */
    source: string;
    nature: NotificationNature;
    importance: NotificationImportance;
    /** What it is about: the workspace it was raised in, by its id, and what was given. */
    about?: NotificationAbout & {
        workspace?: string;
    };
    /** When its fact happened; a condition's, since when it is true (as given, else when this device first raised it). */
    at: number;
}
/**
 * A notification as the device's list gives it to who shows it (1114): with what its person has made of it. `unseen`:
 * an event they have not seen (the list not opened since, the thing itself not looked at): what is new. `dismissed`:
 * a condition they dismissed while it was true: out of the mark and the bar, in the list while it is true. An event
 * dismissed is not listed.
 */
interface NotificationListed extends NotificationKept {
    unseen?: true;
    dismissed?: true;
}
/** The most actions a notification has, and the most persons it names. */
declare const NOTIFICATION_ACTIONS_MOST = 4;
declare const NOTIFICATION_FOR_MOST = 200;
/**
 * A notification as given, or null where it is none: a key, a kind's id and a title; a nature and an importance the
 * contract has, where said (one misspelt is no event by default); for an event that is kept, when it happened. The
 * rest only where it is what the contract says, its words cut to their length (a title 200 characters, a body 1000).
 */
declare function notificationGivenOf(given: unknown): NotificationGiven | null;
/**
 * A notification's key in the device's list: its source, the workspace it was raised in (as the device names it; none:
 * empty) and the key given, with colons between. A source's id and a workspace's have no colon, so it reads one way.
 */
declare const notificationKey: (source: string, workspace: string | null, key: string) => string;

/** A validator that speaks Standard Schema (zod 4, valibot, arktype). */
interface StandardSchemaV1<Input = unknown, Output = Input> {
    readonly '~standard': StandardSchemaV1.Props<Input, Output>;
}
declare namespace StandardSchemaV1 {
    interface Props<Input = unknown, Output = Input> {
        readonly version: 1;
        readonly vendor: string;
        readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
        readonly types?: Types<Input, Output> | undefined;
    }
    type Result<Output> = SuccessResult<Output> | FailureResult;
    interface SuccessResult<Output> {
        readonly value: Output;
        readonly issues?: undefined;
    }
    interface FailureResult {
        readonly issues: ReadonlyArray<Issue>;
    }
    interface Issue {
        readonly message: string;
        readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
    }
    interface PathSegment {
        readonly key: PropertyKey;
    }
    interface Types<Input = unknown, Output = Input> {
        readonly input: Input;
        readonly output: Output;
    }
    type InferInput<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['input'];
    type InferOutput<S extends StandardSchemaV1> = NonNullable<S['~standard']['types']>['output'];
}
/** What a route's failure is, by code, and the status it is sent with. */
declare const ROUTE_ERRORS: {
    /** What was sent is not what the route takes. */
    readonly 'bad-request': 400;
    /** The person may not. */
    readonly forbidden: 403;
    /** No such thing, or no such route. */
    readonly 'not-found': 404;
    /** Not now: it is off, it changed meanwhile, or it is under way. */
    readonly conflict: 409;
    /** Too large to take. */
    readonly 'too-large': 413;
    /** It cannot be done as asked (a voice that will not say it). */
    readonly unprocessable: 422;
    /** It went wrong. */
    readonly failed: 500;
    /** What it needs is not here or not reached (a key not set, a device away). */
    readonly unavailable: 503;
};
type RouteErrorCode = keyof typeof ROUTE_ERRORS;
/**
 * How a route's failure is sent (1000 K7): as the core's routes send theirs, its words (`error`), its code, and the kind
 * of what failed where the host knows one (`disk-full`, `permission`: the page has plain words for it). What else the host
 * says of it (`needIdentity`, an act needing your identity's key) beside them.
 */
interface RouteFailure {
    error: string;
    code: RouteErrorCode;
    kind?: string;
}
/** A route's failure: thrown by a handler (`routeError`), and what the page catches. */
declare class RouteError extends Error {
    readonly code: RouteErrorCode;
    readonly name = "RouteError";
    /** The status it was sent with. */
    readonly status: number;
    constructor(code: RouteErrorCode, message: string, status?: number);
}
/** A failure to throw from a route's handler: sent as `{ error: message, code }`. */
declare function routeError(code: RouteErrorCode, message: string): RouteError;
/** The code of a status, for a failure that came without one (a host's own refusal). */
declare function codeOfStatus(status: number): RouteErrorCode;
/**
 * A failure as the page has it, from a status and what came with it: the one shape (`{ error, code, kind? }`, 1000 K7),
 * a core route's (`{ error, kind? }`, its code the status's), or the body's `message`, else `fallback`.
 */
declare function failureOf(status: number, body: unknown, fallback: string): RouteError;
/** Bytes, as a body or a reply: sent as they are, not as JSON. */
declare const BYTES: {
    readonly bytes: true;
};
type Bytes = typeof BYTES;
/** What a body or a reply is: JSON, as a schema says, or bytes; a reply a stream of JSON chunks too (`streamOf`, 0907). */
type Shape = StandardSchemaV1 | Bytes;
/** Whether a shape is BYTES. */
declare const isBytes: (s: Shape | undefined) => s is Bytes;
/**
 * A reply that streams (0907): chunks of JSON, each as its schema says, sent as the handler gives them (an
 * `AsyncIterable`) and read on the page as they come (`for await (const c of await ctx.route(ASK, …))`). For what is
 * made bit by bit and read as it is made: a reply written as it is thought, a long task's progress.
 * @since kuraa.host 6.5
 */
interface Stream<S extends StandardSchemaV1 = StandardSchemaV1> extends StandardSchemaV1<AsyncIterable<StandardSchemaV1.InferInput<S>>, AsyncIterable<StandardSchemaV1.InferOutput<S>>> {
    /** The schema each chunk is checked by, as it is sent. */
    readonly stream: S;
}
/**
 * A route's reply as a stream of chunks, each as `chunk` says (0907): `defineRoute({ …, reply: streamOf(z.object(…)) })`.
 * @since kuraa.host 6.5
 */
declare function streamOf<S extends StandardSchemaV1>(chunk: S): Stream<S>;
/** Whether a reply is a stream (`streamOf`). @since kuraa.host 6.5 */
declare const isStream: (s: Shape | undefined) => s is Stream;
/**
 * How a stream is sent (0907): a line of JSON for each chunk (`{ chunk }`), then `{ end: true }`, or, where it fails on
 * the way, its failure in the one shape (`RouteFailure`). A stream that stops with neither was cut short.
 * @since kuraa.host 6.5
 */
type StreamLine = {
    chunk: unknown;
} | {
    end: true;
} | RouteFailure;
/** A stream's media type: newline-delimited JSON, a `StreamLine` a line. @since kuraa.host 6.5 */
declare const STREAM_TYPE = "application/x-ndjson";
/** A reply of bytes, as a handler gives it: the data, its media type, the name it is saved by. */
interface BytesReply {
    data: Uint8Array | AsyncIterable<Uint8Array>;
    /** Its media type (`application/pdf`). */
    type: string;
    /** The name it is saved by, if it has one. */
    name?: string;
    /** Only saved, never shown (a type the page does not show), by its name. */
    download?: boolean;
    /** Its size in bytes, where it is known before it is sent. */
    size?: number;
}
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
/** The `:params` of a path, by name. */
type ParamsOf<P extends string> = P extends `${string}:${infer Name}/${infer Rest}` ? {
    [K in Name | keyof ParamsOf<Rest>]: string;
} : P extends `${string}:${infer Name}` ? {
    [K in Name]: string;
} : Record<never, never>;
/** A route, defined once: its host part serves it, its page asks it. */
interface RouteDef<M extends Method = Method, P extends string = string, Q extends StandardSchemaV1 | undefined = StandardSchemaV1 | undefined, B extends Shape | undefined = Shape | undefined, R extends Shape | undefined = Shape | undefined> {
    readonly method: M;
    /** What follows /api/features/<id>/: words joined by `/`, some of them `:params` (`shapes/:name`). */
    readonly path: P;
    /** What its query says, each value text, checked as it comes. */
    readonly query?: Q;
    /** Its body, checked as it comes: a schema of JSON, or BYTES. None for GET. */
    readonly body?: B;
    /** Its reply: a schema of JSON, checked as it is sent; BYTES; or a stream of chunks (`streamOf`, 0907). None: it answers with nothing. */
    readonly reply?: R;
}
/** A route's definition, as it is given: its types go with it to both halves. */
declare function defineRoute<const M extends Method, const P extends string, Q extends StandardSchemaV1 | undefined = undefined, B extends Shape | undefined = undefined, R extends Shape | undefined = undefined>(d: {
    method: M;
    path: P;
    query?: Q;
    body?: B;
    reply?: R;
}): RouteDef<M, P, Q, B, R>;
/** What a query or a body is, once checked, as a handler has it. */
type In<S> = S extends Bytes ? Uint8Array : S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : undefined;
/** What a query or a body is, as the page gives it. */
type Given<S> = S extends Bytes ? Uint8Array | Blob : S extends StandardSchemaV1 ? StandardSchemaV1.InferInput<S> : undefined;
/** What a reply is, as a handler gives it (for a stream, its schema's input: an AsyncIterable of chunks, 0907). */
type ReplyOut<S> = S extends Bytes ? BytesReply : S extends StandardSchemaV1 ? StandardSchemaV1.InferInput<S> : void;
/**
 * What a reply is, as the page has it: for bytes, the response itself, to read as it comes; for a stream, its chunks as
 * they come (0907), the iteration failing with a RouteError where the stream does.
 */
type ReplyIn<S> = S extends Bytes ? Response : S extends StandardSchemaV1 ? StandardSchemaV1.InferOutput<S> : void;
type ParamsOfDef<D> = D extends RouteDef<Method, infer P> ? ParamsOf<P> : never;
type QueryOfDef<D> = D extends RouteDef<Method, string, infer Q> ? Q : never;
type BodyOfDef<D> = D extends RouteDef<Method, string, StandardSchemaV1 | undefined, infer B> ? B : never;
type ReplyOfDef<D> = D extends RouteDef<Method, string, StandardSchemaV1 | undefined, Shape | undefined, infer R> ? R : never;
/** What the page gives `ctx.route` for a route: its params, query and body where it has them, and a signal. */
type RouteInput<D extends RouteDef> = (keyof ParamsOfDef<D> extends never ? {
    params?: undefined;
} : {
    params: ParamsOfDef<D>;
}) & (QueryOfDef<D> extends StandardSchemaV1 ? {
    query: Given<QueryOfDef<D>>;
} : {
    query?: undefined;
}) & (BodyOfDef<D> extends Shape ? {
    body: Given<BodyOfDef<D>>;
} : {
    body?: undefined;
}) & {
    signal?: AbortSignal;
};
/** Whether `ctx.route` may be called with no input for a route (none of params, query or body). */
type InputOptional<D extends RouteDef> = keyof ParamsOfDef<D> extends never ? (QueryOfDef<D> extends StandardSchemaV1 ? false : BodyOfDef<D> extends Shape ? false : true) : false;
/** What the page has back from `ctx.route` for a route. */
type RouteReply<D extends RouteDef> = ReplyIn<ReplyOfDef<D>>;
/** What a handler gives back for a route. */
type RouteAnswer<D extends RouteDef> = ReplyOut<ReplyOfDef<D>>;
/** What a handler is given for a route: its params, query and body, checked. */
interface RouteArgs<D extends RouteDef> {
    params: ParamsOfDef<D>;
    query: In<QueryOfDef<D>>;
    body: In<BodyOfDef<D>>;
}
/** A value checked by a schema: its output, or a RouteError saying what is wrong (`what`: query, body, reply). */
declare function checked<S extends StandardSchemaV1>(schema: S, value: unknown, what: 'query' | 'body' | 'reply'): Promise<StandardSchemaV1.InferOutput<S>>;
/** A schema's issues in words, the first three, each with where it is (`codebook: Expected string`). */
declare function issuesSaid(issues: ReadonlyArray<StandardSchemaV1.Issue>): string;
/** Whether a value is a schema that speaks Standard Schema (v1). */
declare function isStandardSchema(v: unknown): v is StandardSchemaV1;
/** A path's `:params` filled in, each encoded. */
declare function pathWith(path: string, params: Readonly<Record<string, string>> | undefined): string;
/** A path asked for, matched against a route's: its params, decoded; null where it is not that route's. */
declare function matchPath(pattern: string, path: string): Record<string, string> | null;
/** Whether two routes' paths could be the same path (a person part's and a workspace part's, on one method). */
declare function pathsOverlap(a: string, b: string): boolean;
/** A query as the page gives it, as the URL's: each value as text, none for undefined. */
declare function queryString(query: unknown): string;
/** A query as the host reads it for a schema: each name's value, or its values where it is given more than once. */
declare function queryObject(q: URLSearchParams): Record<string, string | string[]>;
/** The header a page says who asks in (`Person`, as JSON, URI-encoded): a body of bytes has no room for it. */
declare const ASKED_BY = "x-kuraa-by";

/**
 * A workspace's slots, by name: the page's providers (`citing`, `search`, `openLink` and `folderText`: `shell.citing`,
 * `shell.search`, `shell.open-link`, `shell.folder-text`, 0434 §5) and the host's one-answer points (`kuraa.compile-folder`, `kuraa.send-back`, `kuraa.draft-text`,
 * `kuraa.render-links`; `folderText` is `kuraa.folder-text` too, one choice for both halves, as one feature says which
 * file is a folder's text on both, and `draftText` is `shell.new-document` too, a new document's kind).
 */
declare const WORKSPACE_SLOTS: readonly ["citing", "search", "openLink", "folderText", "compileFolder", "sendBack", "draftText", "renderLinks"];
type WorkspaceSlot = (typeof WORKSPACE_SLOTS)[number];
/** A device's slots: the navigation region (by a surface's id), and the page's menus drawn another way (`popupMenus`). */
declare const DEVICE_SLOTS: readonly ["navigation", "popupMenus"];
type DeviceSlot = (typeof DEVICE_SLOTS)[number];
/** The host's one-answer points (0417 §5), each a workspace's slot. */
declare const HOST_SLOT_POINTS: {
    readonly [slot in WorkspaceSlot]?: string;
};
/**
 * What is chosen for each slot: a feature's id (for `navigation`, a surface's id). A slot not named is Kuraa's own: the
 * first in use, in the order the host lists features, where Kuraa's own come first.
 */
type SlotChoices = {
    [slot: string]: string;
};
/** Where a workspace's choices are kept in its .kuraa/features.json: a key no feature's id can be. */
declare const SLOTS_KEY = "$slots";
/** Whether a name is a workspace's slot. */
declare const isWorkspaceSlot: (name: string) => name is WorkspaceSlot;
/** Whether a name is a device's slot. */
declare const isDeviceSlot: (name: string) => name is DeviceSlot;
/** Choices as kept: each a slot's name and a string, the rest passed over. */
declare function slotChoicesOf(v: unknown, slot: (name: string) => boolean): SlotChoices;
/**
 * The one of several candidates a slot uses (0417 §7): the one chosen, where it is among them; else the first (Kuraa's
 * own, listed first). `id` says what a candidate's choice names it by.
 */
declare function chosenOf<T>(candidates: readonly T[], chosen: string | undefined, id: (c: T) => string): T | undefined;

/**
 * A day as YYYY-MM-DD, where this is (a Date's own day, not UTC's).
 * @since feature-kit 7.3
 */
declare const dayString: (d: Date) => string;
/**
 * The day `n` days after `day` (before, for below nought).
 * @since feature-kit 7.3
 */
declare function addDays(day: string, n: number): string;
/**
 * The day a number of months after `day` (before, below nought), its day of the month kept where the month has it, else its last.
 * @since feature-kit 7.3
 */
declare function addMonths(day: string, n: number): string;
/**
 * The day a week begins on, here: the language's own (Monday in most of the world, Sunday in some), where the browser
 * says; else Monday. 1 Monday … 7 Sunday, as `Intl.Locale`'s week info numbers them.
 * @since feature-kit 7.3
 */
declare function firstDayOfWeek(language?: string): number;
/**
 * The first day of the week `day` is in, the week beginning on `firstDay` (1 Monday … 7 Sunday).
 * @since feature-kit 7.3
 */
declare function weekStart(day: string, firstDay?: number): string;
/**
 * The days of a week, from the first of the week `day` is in (`firstDay`: 1 Monday … 7 Sunday).
 * @since feature-kit 7.3
 */
declare function weekOf(day: string, firstDay: number): string[];
/**
 * The first day of the month a day is in.
 * @since feature-kit 7.3
 */
declare const monthStart: (day: string) => string;
/**
 * The month a day is in as a calendar shows it: its weeks, whole (days of the months either side at their ends), from
 * the week its first day is in to the week its last is in: four to six of them.
 * @since feature-kit 7.3
 */
declare function monthGrid(day: string, firstDay: number): string[][];

/** What is switched for you, as the page and the host read it: each a feature's id (as `switchedAs` says it) and on or off. */
interface PersonChoices {
    /** Your default, everywhere (0657): the switch in Settings › Components' list. */
    person: Readonly<Record<string, boolean>>;
    /** Set otherwise for the open workspace (0657), over your default; none where no workspace is open. */
    workspace?: Readonly<Record<string, boolean>>;
    /** Set otherwise on this device (0657), over the workspace's and your default. */
    here?: Readonly<Record<string, boolean>>;
    /**
     * What the server keeping your identity sets for you (0699): a component on or off at first, under your own switch;
     * or always (`fixed`), over every switch of yours.
     */
    server?: Readonly<Record<string, Readonly<{
        on: boolean;
        fixed: boolean;
    }>>>;
}
/** A feature as its choice is read: its id, the feature it is listed with, and its manifest's `onByDefault`. */
interface SwitchedFeature {
    id: string;
    listedWith?: string;
    onByDefault?: boolean;
}
/**
 * The id a feature's choice is kept under (0667): the feature it is listed with, where its manifest names one
 * (`listedWith`: Library sources, the Library's), so that it is switched with it; its own otherwise.
 */
declare const switchedAs: (f: Pick<SwitchedFeature, "id" | "listedWith">) => string;
/** A person's feature the server keeping your identity set always on or off (0699): how; null where it did not. */
declare function fixedForYou(f: Pick<SwitchedFeature, 'id' | 'listedWith'>, choices: PersonChoices): boolean | null;
/**
 * A person's feature as your default has it (0657), before any exception: as that server fixed it; else as you
 * switched it; else as that server sets it at first; else as its manifest says.
 */
declare function defaultForYou(f: SwitchedFeature, choices: PersonChoices): boolean;
/** Whether a person's feature is on for you (1000 R7): as fixed for you; else this device's, the workspace's, your default. */
declare function onForYou(f: SwitchedFeature, choices: PersonChoices): boolean;

/**
 * Whether an offer of a point serves one asked for (0403): the same major, a minor no older. One asked for that is not
 * a version (`major.minor`) is served by none.
 */
declare function serves(offered: PointVersion, asked: string): boolean;

/** The older majors a kit still serves of its points, each at its last minor (0434 §2): `{ 'shell.tabs': ['1.3'] }`. */
type ServedPoints = {
    readonly [point: string]: readonly PointVersion[];
};
/**
 * One step of a point's translation (0434 §4), from a major (`from`) to the next: what the host gives, offered in the
 * old shape over the new (`given`: a function of the new major's object), and an old provider's contribution wrapped
 * into the new contract, with defaults where the new one wants what the old cannot give (`contributed`). A point that
 * only gives has the first; a provider contract the second; one that is both, both.
 */
interface PointTranslation<New = unknown, Old = unknown> {
    readonly point: string;
    /** The older major; the step goes to `from + 1`. */
    readonly from: number;
    readonly given?: (newer: New) => Old;
    readonly contributed?: (older: Old) => New;
    /**
     * Where the next major left members to points of their own (a point split, 0434 §5: `kuraa.page` 6 without `ctx.drag`,
     * now `kuraa.drag`'s): those points, each at its version, which a component naming the older major is taken to name
     * as well, so that the host and the page give it those members as before (namedAs).
     */
    readonly names?: {
        readonly [point: string]: PointVersion;
    };
    /**
     * A retired point's last step (`retirement`): a contribution to its last major made into contributions to the points
     * it went into (`names`). On an ordinary step (a point split in part, 0434 §5): the contributions to the older major
     * that the next one no longer takes, each made into contributions to the points they went into, in its place (none:
     * it stays, and goes on through `contributed`).
     */
    readonly split?: (older: Old) => readonly Contribution[];
}
/** Any step, whatever its types: what a kit's list (`TRANSLATIONS`) holds. */
type AnyTranslation = {
    readonly point: string;
    readonly from: number;
    readonly given?: (newer: never) => unknown;
    readonly contributed?: (older: never) => unknown;
    readonly names?: {
        readonly [point: string]: PointVersion;
    };
    readonly split?: (older: never) => readonly Contribution[];
};
/**
 * A step of a point's translation, its types checked against its two majors' declarations:
 * `translation<Tab2, Tab>('shell.tabs', 1, { given: (t) => ({ … }), contributed: (old) => ({ …old, frame: 'plain' }) })`.
 */
declare function translation<New, Old>(point: string, from: number, o: {
    given?: (newer: New) => Old;
    contributed?: (older: Old) => New;
    names?: {
        readonly [point: string]: PointVersion;
    };
    split?: (older: Old) => readonly Contribution[];
}): PointTranslation<New, Old>;
/**
 * The last step of a retired point (0434 §5): a point split into points of its own, which no kit offers any more, its
 * last major (`from`) still served. `into`, the points its members went into (the step's `names`, each at its token's
 * major, `.0`: a manifest naming the retired point is taken to name them, namedAs); `split`, an old provider's
 * contribution made into contributions to them, each written for the major of its token (the newest's now; wrapped up through their
 * own steps once they have newer ones), none for what it does not give:
 * `retirement<ShellProviders>('shell.providers', 1, [SHELL_CITING, …], (old) => old.citing ? [contribute(SHELL_CITING, …)] : [])`.
 * A provider contract alone: a retired point gives nothing (a context, a service) to translate down to.
 */
declare function retirement<Old>(point: string, from: number, into: readonly ContributionPoint[], split: (older: Old) => readonly Contribution[]): PointTranslation<never, Old>;
/** What the host and the page serve of the kits' points: their newest versions, the older majors, the translations. */
interface PointsServed {
    readonly offered: {
        readonly [point: string]: PointVersion;
    };
    readonly served: ServedPoints;
    readonly translations: readonly AnyTranslation[];
}
/** The kits' tables merged into what is served: each kit's `POINTS`, `SERVED` and `TRANSLATIONS`. */
declare function pointsServed(kits: readonly {
    POINTS: {
        readonly [point: string]: string;
    };
    SERVED?: ServedPoints;
    TRANSLATIONS?: readonly AnyTranslation[];
}[]): PointsServed;
/**
 * The version of a point that serves one asked for (0434 §2), or null: the newest (`offered`) where it serves it, else
 * the older major served (`served`) that does. One asked for that is not a version (`major.minor`) is served by none.
 */
declare function servedBy(offered: PointVersion | undefined, served: readonly PointVersion[] | undefined, asked: string): PointVersion | null;
/**
 * Whether what a manifest names of a point (`asked`, `major.minor`; undefined: it names none) is served here (1000 K6):
 * the version serving it (`servedBy`), or null. The one question asked wherever the host gives a point (a core service)
 * or takes one (the contributions to the core's points, a run provider, a notice listener). A point the table does not
 * hold is not one it judges: served as asked, as `givenAs` gives it as it is. `newerMinor`: a newer minor of a major
 * served is taken as served, as a service's members added within a major are looked for by their `@since`; a newer
 * major, or an older one no longer served, is not.
 */
declare function servedHere(ps: PointsServed, point: string, asked: string | undefined, o?: {
    newerMinor?: boolean;
}): string | null;
/**
 * What the host gives a component of a point (its context, a service), in the major its manifest names (`asked`,
 * `major.minor`): the newest's object as it is where that is the major asked (or the point is not one served here),
 * else through each step's `given`, from the newest down (0434 §4).
 */
declare function givenAs<T = unknown>(ps: PointsServed, point: string, asked: string | undefined, value: unknown): T;
/**
 * The points a manifest names as the newest reads them (0434 §5, a point split): those it names, and, for each point it
 * names in an older major, the points each step from that major up to the newest says its members left for (`names`),
 * at the versions the steps say, where it does not name them itself. What the host and the page gate a member by, so
 * that a component built against the older major is given what it was given then. A retired point's manifest names, the same way, the
 * points its retirement names (0434 §5: `shell.providers` 1.0 names `shell.citing`, …).
 */
declare function namedAs(ps: PointsServed, named: {
    readonly [point: string]: string;
}): {
    [point: string]: string;
};
/**
 * The points a retired point went into (0434 §5), or null where it is not one: a manifest naming it (`shell.providers`
 * 1.0) names these too, so that its contributions, read as theirs, are used.
 */
declare function retiredInto(ps: PointsServed, point: string): readonly string[] | null;
/**
 * A component's contribution as the broker reads it (0434 §4): one written for an older major of a point served here
 * is wrapped into the newest's contract, its token the newest's (one made from its component's context, `opened`, made
 * so and then wrapped); any other as it is (the newest's, a component's own point's, or a major not served, which its
 * reader passes over as before). The same object for the same contribution, so that what is made from it is made once.
 */
declare function contributionAsNewest<T = unknown>(ps: PointsServed, c: Contribution<T>): Contribution<T>;
/**
 * A half's contributions as the brokers read them: each as contributionAsNewest makes it, one to a retired point
 * (0434 §5) as the contributions to the points it went into, and one to an older major of a point split in part that
 * the newest no longer takes as the contributions to the points it went into (movedAsNewest).
 */
declare const contributionsAsNewest: (ps: PointsServed, list: readonly Contribution[] | undefined) => Contribution[];
/**
 * What is wrong with what is served (0434 §2, §4), each in words; none where every older major served is one below its
 * point's newest, at a version, and has its steps up to the newest, and every step is of a point and major served.
 */
declare function servedProblems(ps: PointsServed): string[];

/**
 * A comment sent out of Kuraa with the passage it is on (as an annotation names it; null: on the whole document), by
 * whom, its text and its replies: drawn into a PDF sent to a device (0181, step 4) or put into a render (0216).
 */
interface SentComment {
    quote: {
        exact: string;
        prefix?: string;
        suffix?: string;
    } | null;
    by: string;
    text: string;
    /** A highlight kept, with nothing written: only its passage highlighted, no box. */
    highlightOnly?: boolean;
    /** Its replies, in order; `date`, when each was made (`@since kuraa.run.renderers 1.4`). */
    replies: {
        by: string;
        text: string;
        date?: string;
    }[];
    /**
     * When it was made, ISO 8601.
     * @since kuraa.run.renderers 1.4
     */
    date?: string;
    /**
     * Its thread is resolved: sent to what can mark it so (Word), and not to what cannot.
     * @since kuraa.run.renderers 1.4
     */
    resolved?: boolean;
    /**
     * In a book joined from several documents (0093), the identifier where the comment's own document begins in it (its
     * anchor, 0182): its words are found only in that document's part, which runs to where the next document begins
     * (RenderRequest.parts). One
     * on the whole document is at the start of that part; one whose words are not found there is left out (0999).
     * @since kuraa.run.renderers 1.2
     */
    within?: string;
}

/** The groups Settings › Acknowledgments shows, by what the projects in each do in Kuraa: in its order, most important first. */
declare const ACKNOWLEDGMENT_GROUPS: readonly ["editing", "together", "documents", "fonts", "platform", "programs"];
type AcknowledgmentGroup = (typeof ACKNOWLEDGMENT_GROUPS)[number];
interface Acknowledgment {
    /** The project's name: `Pandoc`. */
    name: string;
    /** Its licence, as its project states it (SPDX where it has one). */
    licence: string;
    /** Its page: a web address (http, https). */
    url: string;
    /** What it does in Kuraa, in a sentence. */
    about: string;
    /** Where Settings shows it: `programs` for one used where it is installed, not part of the app. */
    group: AcknowledgmentGroup;
}

/** A contract's version as people read it: '2.3'. */
declare const versionText: (major: number, minor?: number) => string;
/** What a feature keeps and sends: JSON. */
type Json = null | boolean | number | string | Json[] | {
    [key: string]: Json;
};
/**
 * A place in a live document that moves with everyone's editing: made by the
 * room (FeatureState.anchorAt, or a seed's anchorAt), read back as a position
 * (positionOf). Opaque: kept as it is, in the room's state.
 */
type Anchor = Json;
/** Who did something: as the app knows people (their name, email for credit, and colour). */
interface Person {
    name: string;
    email: string;
    color: string;
}
/** Where a workspace says which features are on, and each one's settings: committed, for everyone in it. */
declare const FEATURES_FILE = ".kuraa/features.json";
/**
 * The suffixes of companion folders, kept by the core so that every host keeps
 * companions with their documents, whether or not it has the feature that
 * made them: `interviews/p01.md` and `interviews/p01.md.annotations/`.
 */
declare const COMPANIONS_FILE = ".kuraa/companions.json";

/** The publisher an id names ('acme' of 'acme.wordcloud'); null for one of Kuraa's own, which has none (0196). */
declare const publisherOf: (id: string) => string | null;
/** A companion folder's suffix: a dot, then letters, digits, dots and dashes (`.annotations`). */
declare const COMPANION_SUFFIX: RegExp;

/** A feature's settings for a workspace: its entry in .kuraa/features.json, without `on`. */
type FeatureSettings = {
    [key: string]: Json;
};
/**
 * Where a feature is relevant, and to whom, so where it is switched on (0417 §10, 0592, its manifest's `scope`): a
 * workspace's changes how it is organised or what its documents hold for everyone, switched for everyone in it (in its
 * .kuraa/features.json); a person's is a way of seeing or working that nobody else notices, switched by each person in
 * every workspace and with none open (kept with their settings), the reading of a manifest that says none; a device's
 * works with the device's hardware or system, switched for this device (kept on it); a server's (1001) runs in a
 * server's own process, beside its hub, switched by whoever runs the server (kept with its settings), nowhere else.
 */
type FeatureScope = 'workspace' | 'person' | 'device' | 'server';
/**
 * What a feature does for the writer, its manifest's `category` (0585, step 4): the group Settings › Components lists
 * it under. One of a fixed list, so that every component, Kuraa's own or another's, lands in a group people know: what
 * helps write; organise; research (references, annotations, coding); run code and render; read aloud; bring in and
 * send out; reach other devices and keep copies; and the app's own parts (`system`: the editor, the sidebar, the file
 * tree, the device's menus), listed last. A feature that says none is listed under Other.
 */
declare const FEATURE_CATEGORIES: readonly ["writing", "organising", "research", "code", "reading-aloud", "in-and-out", "devices", "system"];
type FeatureCategory = (typeof FEATURE_CATEGORIES)[number];
/**
 * The topics of Settings that components' settings are listed under (1009), beside the core's own sections: a feature's
 * manifest's `settingsTopic` names one, and its settings are there and not on its page. The core's list: a component
 * cannot add one, and one this Kuraa does not know leaves its settings on its page.
 */
declare const SETTINGS_TOPICS: readonly ["editor", "notifications", "connections", "running-code"];
type SettingsTopic = (typeof SETTINGS_TOPICS)[number];
/** A feature as the host says it stands, for the open workspace (GET /api/features). */
interface FeatureStatus {
    id: string;
    label: string;
    description: string;
    /**
     * On here, as far as the host decides: it has it, the workspace has it on, and every feature it requires is on. A
     * person's or a device's feature (`scope`) is on here wherever the host has it: whether it is on for you, or for this
     * device, is the page's to say (0417 §10).
     */
    on: boolean;
    /** The host has it: always, as only what it has is listed (since 0201 no host turns one off; kept for components that read it). */
    host: boolean;
    /**
     * The workspace has it on (.kuraa/features.json). True for a person's or a device's feature, as no workspace decides
     * it: an entry for it in the workspace's file is not read.
     */
    workspace: boolean;
    /**
     * Where it is switched on (0417 §10): absent, for a workspace. Never a server's (1001): a server's feature runs in the
     * server's own process, and no host lists one to a page.
     */
    scope?: Exclude<FeatureScope, 'server'>;
    /** What it does for the writer (0585, step 4): its manifest's `category`, absent where it says none. */
    category?: FeatureCategory;
    /**
     * The feature it is listed with (0667): its manifest's `listedWith`, one people reach it only through. Listed with
     * that one, its parts with it, and switched with it. Absent for most.
     */
    listedWith?: string;
    /** The topic of Settings its settings are under (1009): its manifest's `settingsTopic`, one of `SETTINGS_TOPICS` or one a newer Kuraa has; absent, they are on its page. */
    settingsTopic?: string;
    /** Whether it is on where nothing says (its manifest's `onByDefault`): for a person's or a device's, the page's default. */
    onByDefault?: boolean;
    /** The kinds of notice it says (1113 §4): its manifest's `notices.kinds`, each the person's to turn off; absent where it declares none. */
    noticeKinds?: readonly NoticeKindDeclared[];
    /** Its settings for the workspace. */
    settings: FeatureSettings;
    /** Whether this person may change the workspace's choice and settings (who may change .kuraa/features.json). */
    mayChange: boolean;
    /** The suffixes of its companion folders. */
    companions: string[];
    /** You: this host's person's identity ID, whose own files you write; null until you have one. */
    me: string | null;
    /**
     * The features it is nothing without (0146): for each point of another's its manifest requires (0403), the feature
     * here providing it ('' where none does: it is never on). On only while they are.
     */
    requires?: string[];
    /** The extension points its host half contributes to, as `id@version` (0146). */
    contributes?: string[];
    /**
     * Its component's manifest's points (0403), each `major.minor`: those it is nothing without, those it uses, its own;
     * and what it may do. Empty where the host has no manifest for it.
     */
    points?: FeaturePoints;
    /**
     * What its manifest says of documents' header fields (0182, 0417: facts read without running anything), where it says
     * anything: those it keeps for itself (`own`, not listed among a document's fields in Document settings) and those a
     * past version restored keeps as the document has them now (`kept`).
     */
    header?: FeatureHeaderFields;
}
/** A feature's header fields, as its component's manifest says them (`"header": { "own": [...], "kept": [...] }`). */
interface FeatureHeaderFields {
    /** Fields it keeps for itself (0182: a document's id), not the writer's to fill in. */
    own: string[];
    /** Fields a past version restored keeps as the document has them now (0182: a document's id). */
    kept: string[];
}
/** A feature's points, as its component's manifest names them (0403). */
interface FeaturePoints {
    requires: {
        [point: string]: string;
    };
    uses: {
        [point: string]: string;
    };
    provides: {
        [point: string]: string;
    };
    may: string[];
}
/**
 * The order of a folder's files and folders, as people arrange them (0093): a
 * plain file in the folder, one name per line, read by anyone and by any tool.
 * What it does not name comes after what it does; a name of nothing there is
 * passed over. The core writes it; components read it (0126).
 */
declare const ORDER_FILE = ".kuraa-order";
/** The folder ('' for the top) an order file orders, or null if the path is not one. */
declare function orderedFolder(path: string): string | null;
/** The order file of a folder ('' for the top). */
declare const orderFileOf: (folder: string) => string;
/** The names an order file lists, in order: blank lines and `#` comments passed over, each name once. */
declare function parseOrder(text: string): string[];
/** The folder of a document's companions by a suffix: `p01.md.annotations`. */
declare function companionFolder(doc: string, suffix: string): string;
/** A person's own companion file of a document: `p01.md.annotations/@<id>.jsonld`. */
declare function ownFile(doc: string, suffix: string, person: string, extension: string): string;
/**
 * The document a companion belongs to, if `path` is a person's own file in a
 * companion folder by one of `suffixes` (and something is left of the folder's
 * name); else null.
 */
declare function documentOf(path: string, suffixes: readonly string[]): string | null;

export { ASKED_BY, BYTES, COMPANIONS_FILE, COMPANION_SUFFIX, CORE_NOTICE_KINDS, DEFAULT_SAVE_CHOICES, DEVICE_SLOTS, FEATURES_FILE, FEATURE_CATEGORIES, FEATURE_ID, FEATURE_ID_PATTERN, HOST_SLOT_POINTS, NOTICE_KINDS, NOTICE_KIND_ID, NOTIFICATION_ACTIONS_MOST, NOTIFICATION_FOR_MOST, NOTIFICATION_IMPORTANCE, NOTIFICATION_KEY, NOTIFICATION_NATURES, ORDER_FILE, POINT_ID, RESTING_MS, ROUTE_ERRORS, RouteError, SAVE_CHOICES, SETTINGS_TOPICS, SLOTS_KEY, SPEND, STREAM_TYPE, StandardSchemaV1, WORKSPACE_SLOTS, addDays, addMonths, budgetOf, checked, chosenOf, codeOfStatus, companionFolder, contribute, contributeOpened, contributionAsNewest, contributionPoint, contributionsAsNewest, contributionsTo, coreNoticeKind, dayString, defaultForYou, defineRoute, documentOf, extendingProblem, extensionPoint, failureOf, firstDayOfWeek, fixedForYou, givenAs, guarded, inUseWith, isBytes, isDeviceSlot, isStandardSchema, isStream, isWorkspaceSlot, issuesSaid, matchPath, monthGrid, monthStart, namedAs, noticeKindAlways, noticeKindOf, noticeKindOn, noticeOf, notificationGivenOf, notificationKey, offer, offersOf, onForYou, orderFileOf, orderedFolder, ownFile, parseOrder, passedOver, pathWith, pathsOverlap, pointKey, pointOwner, pointsServed, publisherOf, queryObject, queryString, requiresLoop, retiredInto, retirement, roundDue, routeError, sameBudget, servedBy, servedHere, servedProblems, serves, serviceMajorProblem, serviceName, servicePoint, servicesByName, slotChoicesOf, streamOf, switchedAs, translation, versionParts, versionText, weekOf, weekStart };
export type { Acknowledgment, AcknowledgmentGroup, Anchor, AnyTranslation, Budget, BudgetFacts, Bytes, BytesReply, Contributed, Contribution, ContributionPoint, DeviceSlot, Extending, ExtensionPoint, FeatureCategory, FeatureHeaderFields, FeaturePoints, FeatureScope, FeatureSettings, FeatureStatus, Given, In, InputOptional, Json, Method, Notice, NoticeKind, NoticeKindDeclared, NoticeKindGroup, NotificationAbout, NotificationAction, NotificationGiven, NotificationImportance, NotificationKept, NotificationListed, NotificationNature, NotificationTogether, Offer, OfferedServices, ParamsOf, PassedOver, Person, PersonChoices, PointTranslation, PointVersion, PointsServed, ReplyIn, ReplyOut, RouteAnswer, RouteArgs, RouteDef, RouteErrorCode, RouteFailure, RouteInput, RouteReply, SaveChoice, SaveChoices, SentComment, ServedPoints, ServicePoint, SettingsTopic, Shape, SlotChoices, Spend, Stream, StreamLine, SwitchedFeature, WorkspaceSlot };
