// Links to Kuraa from other apps (0391, step 2): what the app's `links` service tells the page, done here.
//
//   kuraa://open?workspace=…&path=…            a workspace (by its id or its name; else the one open), a document in it
//   kuraa://open?workspace=…&doc=…             a document by its id (0182: Links gives them), found wherever it was moved
//   kuraa://settings?section=…&kind=…&id=…     Settings at a place (0502: 0183's), nothing changed
//   kuraa://settings?section=you&open=…        and in You, Add a device… (`add-device`), for a browser on a server
//                                              (`add-browser`, `&server=` its address), or Sign in here (`sign-in`)
//   kuraa://settings?section=you&open=sign-in&server=…&email=…&name=…&invite=…
//   kuraa://settings?section=you&open=sign-in&server=…&email=…&id=…&passcode=…&for=make|reset
//                                              an account on a server (0639), from its mail: its invitation, or the
//                                              passcode it sent, filled in; the person chooses a password and says go
//
// Each may say whose it is (`&person=`, a search result's on a device several people are signed in on, 0479): one of
// someone else's is not opened in this window's person's, nor one of a workspace another person signed in here has.
//   kuraa://new?workspace=…&folder=…&title=…&text=…   a new document, opened
//   kuraa://add?workspace=…&path=…&text=…      text added at a document's end, a paragraph of its own (made if not there)
//   kuraa://command?workspace=…&path=…&id=…    a command run (a component's, by `feature:id` or its id), a document open first
//
// Any web page may open a link, so what changes something (new, add, command) is asked about first, naming what and
// where, until the person says not to on this device; opening is not, nor is Settings opened at a place. Pairing words
// and a server's code are never in a link, nor filled in from one (0502): a link opens where they are shown or typed,
// and the person shows or types them there, so a page cannot sign a device of its own in as them. An account's
// invitation or passcode (0639) is filled in, as it only proves an address is the person's: nothing is made or signed
// in until they choose a password there and say go, the server and the address shown.
import { browserStorage, type BrowserStore } from '@kuraa-writer/feature-kit/storage';
import type { BoundCommand } from './commands.js';
import { folderName, pathForTitle } from './filenames.js';
import type { ComponentKind } from './settingsSections.js';
import { S } from './strings.js';

/**
 * An account on a server a link fills in (0639), from the server's mail: the address, the name it was invited by, and
 * the invitation, or the passcode mailed (by the id it is confirmed by), for making an account or a new password.
 */
export interface AccountGiven {
  email: string;
  name?: string;
  invite?: string;
  passcode?: { id: string; code: string; reset: boolean };
}

/** In You, what a link may open (0502): where pairing words or a server's code are shown or typed, never filled in. */
export type YouPart = 'add-device' | 'add-browser' | 'sign-in';
const YOU_PARTS: readonly YouPart[] = ['add-device', 'add-browser', 'sign-in'];
const SECTIONS = ['you', 'device', 'document', 'workspace', 'host', 'components'] as const;
const KINDS: readonly ComponentKind[] = ['formats', 'blocks', 'features'];

/**
 * A place in Settings a link opens (0502): 0183's, and in You a part of it. `server`, for a browser on a server: its
 * address, as its sign-in page says it (the code it shows is typed by the person, never given).
 */
export type LinkPlace =
  | { section: 'you'; open?: YouPart; server?: string; account?: AccountGiven }
  | { section: 'device' | 'document' | 'workspace' | 'host' }
  | { section: 'components'; kind?: ComponentKind; id?: string };

export type KuraaLink = { person?: string } & (
  | { action: 'open'; workspace?: string; path?: string; doc?: string }
  | { action: 'settings'; place: LinkPlace }
  | { action: 'new'; workspace?: string; folder?: string; title?: string; text?: string }
  | { action: 'add'; workspace?: string; path: string; text: string }
  | { action: 'command'; workspace?: string; path?: string; id: string }
);

/** A link as given (`kuraa://open?…`, `kuraa:open?…`), or null: not Kuraa's, or not one it knows. */
export function parseLink(url: string): KuraaLink | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol.toLowerCase() !== 'kuraa:') return null;
  const action = (u.hostname || u.pathname.replace(/^\/+/, '')).split('/')[0]!.toLowerCase();
  const q = (k: string) => {
    const v = u.searchParams.get(k);
    return v === null || v === '' ? undefined : v;
  };
  const workspace = q('workspace');
  const person = q('person');
  const at = (o: object) => ({ ...(workspace ? { workspace } : {}), ...(person ? { person } : {}), ...o });
  const path = q('path')?.replace(/^\/+/, '');
  switch (action) {
    case 'open': {
      // A document's id (0182), as a link between documents names it, a heading of it after `#`.
      const doc = q('doc')?.replace(/^doc:/i, '');
      return at({ action, ...(doc ? { doc } : path ? { path } : {}) }) as KuraaLink;
    }
    case 'settings': {
      const place = placeOf(q);
      return place ? ({ action, place, ...(person ? { person } : {}) } as KuraaLink) : null;
    }
    case 'new': {
      const folder = q('folder')?.replace(/^\/+|\/+$/g, '');
      return at({ action, ...(folder ? { folder } : {}), ...(q('title') ? { title: q('title') } : {}), ...(q('text') ? { text: q('text') } : {}) }) as KuraaLink;
    }
    case 'add':
      return path && q('text') ? (at({ action, path, text: q('text') }) as KuraaLink) : null;
    case 'command':
      return q('id') ? (at({ action, id: q('id'), ...(path ? { path } : {}) }) as KuraaLink) : null;
    default:
      return null;
  }
}

/** The place in Settings a link's words name; none named, You. Null: one Settings does not have. */
function placeOf(q: (k: string) => string | undefined): LinkPlace | null {
  const section = (q('section') ?? 'you').toLowerCase();
  if (!(SECTIONS as readonly string[]).includes(section)) return null;
  if (section === 'you') {
    const open = q('open')?.toLowerCase() as YouPart | undefined;
    if (open && !YOU_PARTS.includes(open)) return null;
    const server = open === 'add-browser' || open === 'sign-in' ? serverAddress(q('server')) : undefined;
    const account = open === 'sign-in' && server ? accountGiven(q) : undefined;
    return { section, ...(open ? { open } : {}), ...(server ? { server } : {}), ...(account ? { account } : {}) };
  }
  if (section === 'components') {
    const kind = q('kind')?.toLowerCase() as ComponentKind | undefined;
    if (kind && !KINDS.includes(kind)) return null;
    const id = q('id');
    return { section, ...(kind ? { kind } : {}), ...(kind && id ? { id } : {}) };
  }
  return { section } as LinkPlace;
}

/** An account a sign-in link fills in (0639), where its address is one; what is not as the server mails it, left out. */
function accountGiven(q: (k: string) => string | undefined): AccountGiven | undefined {
  const email = q('email')?.trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+$/.test(email)) return undefined;
  const name = q('name')?.trim().slice(0, 200);
  const invite = q('invite');
  const id = q('id');
  const code = q('passcode')?.replace(/\D/g, '');
  const token = (t: string | undefined) => !!t && /^[A-Za-z0-9_-]{16,64}$/.test(t);
  return {
    email,
    ...(name ? { name } : {}),
    ...(token(invite) ? { invite } : token(id) && code?.length === 8 ? { passcode: { id: id!, code, reset: q('for') === 'reset' } } : {}),
  };
}

/** A server's address as a sign-in page gives it: its origin, on http or https alone; else none (left for the person). */
function serverAddress(given: string | undefined): string | undefined {
  if (!given) return undefined;
  try {
    const u = new URL(given);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A link to a document, for other apps (0502: Copy Kuraa link): its workspace by name, the same on each device (0061),
 * where the list's ids are this device's own; the document by its id where it has one (0182), found wherever it is
 * moved, else by its path.
 */
export function linkTo(o: { workspace: string; path: string; doc?: string | null }): string {
  const e = (v: string) => encodeURIComponent(v);
  return `kuraa://open?workspace=${e(o.workspace)}&${o.doc ? `doc=${e(o.doc)}` : `path=${e(o.path)}`}`;
}

/** The workspace a link names: by its id, else its name (any case); none named, the one open. Null: none such. */
export function workspaceFor(given: string | undefined, list: readonly { id: string; name: string }[], current: string | null): string | null {
  if (!given) return current;
  const byId = list.find((w) => w.id === given);
  if (byId) return byId.id;
  const lower = given.toLocaleLowerCase();
  return list.find((w) => w.name.toLocaleLowerCase() === lower)?.id ?? null;
}

/**
 * A new document's path, named as New file names one (the kernel's pathForTitle: its title's slug, never a name Windows
 * reserves, a number where the folder has one by that name, case aside), with the extension of the kind New file makes
 * (`extension`, with its dot), free of the workspace's `paths`. The folder the link names stays inside the workspace
 * (no `..`), each of its names spelled as a folder there already is (case aside), else made safe as a folder's name is.
 */
export function newPath(folder: string | undefined, title: string | undefined, paths: readonly string[], extension = '.md'): string {
  const folders = new Map<string, string>();
  for (const p of paths) for (let at = p.indexOf('/'); at > 0; at = p.indexOf('/', at + 1)) folders.set(p.slice(0, at + 1).toLowerCase(), p.slice(0, at + 1));
  const there = (dir: string) => folders.get(dir.toLowerCase());
  let dir = '';
  for (const part of (folder ?? '').split(/[\\/]+/)) {
    if (!part || part === '.' || part === '..') continue;
    const safe = `${dir}${folderName(part)}/`;
    dir = there(`${dir}${part}/`) ?? there(safe) ?? safe;
  }
  return pathForTitle(title ?? '', extension, dir, [...paths]);
}

/** The command a link names: `feature:id`, else an id (or a label) any component's command has. */
export function commandFor(id: string, commands: readonly BoundCommand[]): BoundCommand | null {
  return commands.find((c) => `${c.feature}:${c.id}` === id) ?? commands.find((c) => c.id === id) ?? commands.find((c) => c.label.toLocaleLowerCase() === id.toLocaleLowerCase()) ?? null;
}

export interface LinksContext {
  workspaces(): readonly { id: string; name: string }[];
  current(): string | null;
  /** The workspace opened (switched to where another is open, waited for), and a document in it: whether it was. */
  openIn(workspace: string, path?: string): Promise<boolean>;
  /** Whether the open workspace has a file at this path. */
  exists(path: string): boolean;
  /** A document of the open workspace opened by its id (0182, as `doc:` links are followed): whether one was found. */
  openDocument(id: string): boolean;
  /** Settings opened at a place (0502). */
  openSettings(place: LinkPlace): void;
  createFile(path: string, content: string): Promise<unknown>;
  /** The paths of the open workspace's files: a new document's is named free of them (newPath). */
  paths(): readonly string[];
  /** The extension, with its dot, of the kind of document New file makes (its type's `defaultNew`). */
  newExtension(): string;
  /** A new document's text with its title written in, as New file writes it (its kind's header), where it has one. */
  titled?(text: string, title: string): string;
  appendToFile(path: string, text: string): Promise<unknown>;
  commands(): readonly BoundCommand[];
  run(command: BoundCommand): void;
  /**
   * Whose what a link names is (0479, hubApi.whose): `mine`, someone else's signed in on this device (their name), or
   * null, no one's here. None: this window's person's.
   */
  whose?(o: { workspace?: string; person?: string }): Promise<'mine' | { name: string | null } | null>;
  /** Asked before a link changes something, unless the person said not to on this device. */
  confirm(message: string, ok: string): Promise<boolean>;
  notify(text: string, kind?: 'info' | 'warn'): void;
}

/** A document's name as people read it: its file's, without the extension. */
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** What a link says, done: the workspace opened first. */
export async function followLink(url: string, ctx: LinksContext): Promise<void> {
  const link = parseLink(url);
  if (!link) return ctx.notify(S.links.notUnderstood, 'warn');
  const list = ctx.workspaces();
  const whose = (o: { workspace?: string; person?: string }) => (ctx.whose ? ctx.whose(o).catch(() => 'mine' as const) : Promise.resolve('mine' as const));
  // Saying whose it is (0479): someone else's signed in here is theirs, not opened in this window's person's.
  if (link.person) {
    const w = await whose({ person: link.person });
    const named = link.action === 'settings' ? undefined : link.workspace;
    if (w === null) return ctx.notify(named ? S.links.noWorkspace(named) : S.links.noneOpen, 'warn');
    if (w !== 'mine') return ctx.notify(S.links.theirs(w.name), 'warn');
  }
  // Settings: this window's, whichever workspace is open, or none.
  if (link.action === 'settings') return ctx.openSettings(link.place);
  const ws = workspaceFor(link.workspace, list, ctx.current());
  if (!ws && link.workspace && !link.person) {
    // Not this window's person's: another's signed in here, perhaps (0479).
    const w = await whose({ workspace: link.workspace });
    if (w && w !== 'mine') return ctx.notify(S.links.theirs(w.name), 'warn');
  }
  if (!ws) return ctx.notify(link.workspace ? S.links.noWorkspace(link.workspace) : S.links.noneOpen, 'warn');
  const wsName = list.find((w) => w.id === ws)?.name ?? '';
  try {
    switch (link.action) {
      case 'open':
        if (!(await ctx.openIn(ws))) return;
        if (link.doc) {
          if (!ctx.openDocument(link.doc)) ctx.notify(S.links.noDocument(link.doc), 'warn');
          return;
        }
        if (link.path) {
          if (!ctx.exists(link.path)) return ctx.notify(S.links.noDocument(link.path), 'warn');
          await ctx.openIn(ws, link.path);
        }
        return;
      case 'new': {
        if (!(await ctx.confirm(S.links.askNew(link.title || S.links.untitled, wsName), S.links.make))) return;
        if (!(await ctx.openIn(ws))) return;
        const path = newPath(link.folder, link.title, ctx.paths(), ctx.newExtension());
        // Its title kept as written, as New file keeps it, now that the file's name is its slug.
        const text = link.text ? `${link.text}\n` : '';
        const title = (link.title ?? '').replace(/\s+/g, ' ').trim();
        await ctx.createFile(path, title && ctx.titled ? ctx.titled(text, title) : text);
        await ctx.openIn(ws, path);
        return;
      }
      case 'add': {
        const words = link.text.length > 200 ? `${link.text.slice(0, 199)}…` : link.text;
        if (!(await ctx.confirm(S.links.askAdd(words, nameOf(link.path), wsName), S.links.add))) return;
        if (!(await ctx.openIn(ws))) return;
        await ctx.appendToFile(link.path, link.text);
        return ctx.notify(S.links.added(nameOf(link.path)));
      }
      case 'command': {
        if (!(await ctx.openIn(ws, link.path))) return;
        const c = commandFor(link.id, ctx.commands());
        if (!c) return ctx.notify(S.links.noCommand(link.id), 'warn');
        if (!(await ctx.confirm(S.links.askCommand(c.label, wsName), S.links.run))) return;
        ctx.run(c);
        return;
      }
    }
  } catch (e) {
    ctx.notify(S.links.failed((e as Error).message), 'warn');
  }
}

/** Where this device keeps that links may change things without asking (this browser's, the person's own: 0173). */
const ALLOWED = 'links.allowed';

/** Whether links may change things on this device without asking. */
export function linksAllowed(store: BrowserStore = browserStorage().local): boolean {
  return store.get(ALLOWED) === '1';
}

/** Say whether links may change things on this device without asking. */
export function setLinksAllowed(allowed: boolean, store: BrowserStore = browserStorage().local): void {
  if (allowed) store.set(ALLOWED, '1');
  else store.remove(ALLOWED);
}
