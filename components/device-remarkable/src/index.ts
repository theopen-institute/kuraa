// reMarkable (decision 0181): a person's tablet, reached through reMarkable's cloud with a pairing they make once from
// a one-time code, by rmapi-js (reMarkable publishes no API; the protocol is worked out by others). A provider of
// Devices (0427 §4): a person's feature whose person part contributes the tablet as a kind of device (`devices.kinds`),
// with its own credential (`pairing`, entered on its page in Settings › Components, kept in a server device too: `serverDevice:
// true`), which Devices never holds. Its requests go through the part's `fetch`, at the hosts its pairing declares, paced
// as one (pace.ts, 0287: the pause shared with every Kuraa on this computer in its own cache folder).
//
// Step 1 sends documents: a PDF added to `Kuraa/<folder>/` on the tablet, never replacing anything (folder.ts keeps it to
// that folder), and says when the tablet has synced. Step 2 reads the highlights made on what was sent, step 3 its ink
// (ink.ts), step 5 the notebooks put in the Kuraa folder (notebook.ts). The Devices view lists the whole library, and
// reads a document of it only when it is opened there: since 0252, its pages as the tablet draws them (pages.ts).
//
// Since 0242 what is drawn into a PDF sent and read from it is this feature's: where it came from written in and read
// back (origin.ts), its comments drawn in as a reMarkable shows them (comments.ts), and ink placed by the words of the
// page it was made on (place.ts), the PDF's text read by the format the host shows PDFs with (`shownType('sent.pdf')`).
//
// Sealed (0426 §3): it imports only what the host shares, Devices' contract, and its own files. It runs under Node only
// (`runtimes`), so the programs that start a host under Node pass it (@kuraa-writer/own-components/node).
import { mkdirSync, readFileSync } from 'node:fs';
import { chmod, readFile, rm, writeFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { join } from 'node:path';
import {
  Client, ConnectCodeError, DeviceToken, OtherDeviceError, ResponseError, SessionToken, SignedOutError, TimedOutError, TokenError, TransportError,
  UnansweredError, UnauthorizedError, type ClientOptions, type FetchFunction, type Platform,
} from 'rmapi-js/lazy';
import { contribute, defineHost, type FeatureCredential, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { DEVICE_KINDS, type DeviceAccount, type DeviceConnection, type DeviceKind, type PdfOrigin, type PdfPage, type SentDocument } from '@kuraa-writer/devices/contract';
import { clientCloud, clientLibraryWriter, clientWriter, sharedListing } from './cloud.js';
import { withComments } from './comments.js';
import { loadCore } from './core.js';
import { KuraaFolder, LIMITS, pool, type FolderMemory, type Limits } from './folder.js';
import { notebookMarkdown } from './notebook.js';
import { originOf, withOrigin } from './origin.js';
import { clock, filePaceStore, Pace, PACE, type PaceLimits } from './pace.js';

export { DPI, hexOf, inkMarks, strokesOf, svgOf, type Stroke } from './ink.js';
export { escaped, notebookBlocks, notebookMarkdown } from './notebook.js';
export { blankPage, drawnPage, typedText } from './pages.js';
export { authorsOf, blankScene, editedPage, KURAA_AUTHOR, orderedRuns, pageForm } from './edit.js';
export { KuraaFolder, TOP, LIMITS, joined, pagesOf, type Limits } from './folder.js';
export { clientCloud, clientLibraryWriter, clientWriter, sharedListing, type Cloud, type LibraryWriter, type PageWriter } from './cloud.js';
export { Scene, key, textUnits } from './scene.js';
export { corePath, loadCore } from './core.js';
export { drawable, withComments } from './comments.js';
export { ORIGIN_KEY, originOf, withOrigin } from './origin.js';
export { lineText, placeInk } from './place.js';
export { filePaceStore, Pace, PACE, retryAfter, type PaceLimits, type PaceShared, type PaceStore } from './pace.js';

export interface RemarkableHosts {
  /** Where pairing and sessions are asked for (reMarkable's own, unless a test's). */
  authHost?: string;
  /** Where the library is read and written. */
  rawHost?: string;
  uploadHost?: string;
}

export interface DeviceOptions extends RemarkableHosts {
  limits?: Limits;
  /** A stroke's units to the inch (ink.ts): a Paper Pro's, unless said. */
  dpi?: number;
  /** What requests go through (the part's `fetch`, checked against the pairing's hosts, unless a test's cloud). */
  fetch?: FetchFunction;
  /** What opens the socket that tells of syncs (the library's own, unless a test's cloud). */
  connect?: Platform['connect'];
  /** How it eases off when the cloud asks (0287): PACE, unless a test's. */
  pace?: PaceLimits;
}

/** A one-time code as my.remarkable.com shows it: eight letters. */
const CODE = /^[a-z]{8}$/;
const CONNECT_AT = 'my.remarkable.com/device/desktop/connect';

/** This computer, as reMarkable lists the devices paired with an account. */
function deviceDesc(): 'desktop-macos' | 'desktop-windows' | 'desktop-linux' {
  const p = platform();
  return p === 'darwin' ? 'desktop-macos' : p === 'win32' ? 'desktop-windows' : 'desktop-linux';
}

/** The claims of a session token (a JWT): whose account it is, and its plan ('connect'). */
function claimsOf(token: string): { email?: string; name?: string; level?: string } {
  try {
    const c = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { 'auth0-profile'?: { Email?: unknown; Name?: unknown }; level?: unknown };
    const p = c['auth0-profile'] ?? {};
    return {
      ...(typeof p.Email === 'string' && p.Email ? { email: p.Email } : {}),
      ...(typeof p.Name === 'string' && p.Name ? { name: p.Name } : {}),
      ...(typeof c.level === 'string' ? { level: c.level } : {}),
    };
  } catch {
    return {};
  }
}

/** Whose account a session is, as people know it, and what their plan keeps where that matters. */
function accountOf(session: string): DeviceAccount {
  const c = claimsOf(session);
  return {
    name: c.email ?? c.name ?? 'your reMarkable account',
    ...(c.level && c.level !== 'connect' ? { limits: 'Your reMarkable account is not on Connect, so its cloud may keep what Kuraa sends only for a while.' } : {}),
  };
}

/**
 * Where reMarkable's cloud is: pairing and sessions (`webapp-prod.cloud.remarkable.engineering`), the library
 * (`eu.tectonic.remarkable.com`) and uploads (`internal.cloud.remarkable.com`), as rmapi-js reaches them. The socket that
 * tells of syncs is the library's own, not through `fetch`.
 */
export const REMARKABLE_HOSTS = ['webapp-prod.cloud.remarkable.engineering', '*.remarkable.com'];

/** What the tablet is given as it opens: its own folder, the log, and the PDF format's reading of a PDF's text. */
export interface RemarkableContext {
  cacheDir: string;
  /** A file kept by a name, written whole by the host (its part's `kept`, 0823): where the folder's choices go. */
  kept?(name: string): { read(): Promise<string | null>; write(text: string): Promise<void> };
  log(message: string): void;
  pdfText(pdf: Uint8Array): Promise<PdfPage[]>;
}

/** The tablet, before it is a feature: what it is called, its pairing, and how it opens with one. */
export interface RemarkableDevice {
  id: string;
  label: string;
  description: string;
  credential: FeatureCredential<DeviceAccount>;
  open(credential: string, ctx: RemarkableContext): DeviceConnection;
  /** The way to the network its requests take, where its options give none: the feature's part's `fetch`. */
  through(fetch: FetchFunction): void;
}

/** How long a fresh listing of the library stands for the calls after it, unless the device says it changed (0287): a round's, not the next round's. */
const REFRESH_MS = 10_000;

/**
 * How often the copy of the library's list is pruned of what the library no longer holds: pruning reads the root, so
 * not after every call (as it was: a root read of its own for each, twice what reMarkable's cloud would take).
 */
const PRUNE_MS = 60 * 60_000;

/** How many of the PDFs sent are read at once to learn where each came from (a first listing; each a whole file). */
const ORIGIN_READS = 8;

/** A request the library gave up on, its time limit passed with no answer: a TransportError, a TimeoutError its cause. */
function gaveUp(e: unknown): boolean {
  for (let c: unknown = e, i = 0; c instanceof Error && i < 5; c = c.cause, i++) if (c.name === 'TimeoutError') return true;
  return false;
}

/** A failure said in words: rmapi-js's own errors are classes, and name status codes. `until`: when a pause ends (0287). */
function inWords(e: unknown, what: string, until = 0): Error {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof ResponseError && e.status === 429) {
    const again = until > Date.now() ? `after ${clock(until)}` : 'in a while';
    // The same words whatever was asked (0678): the pause is one, and Devices says it once, not a line for each thing asked.
    return new Error(`reMarkable asked Kuraa to slow down: it is asked again ${again}.`, { cause: e });
  }
  if (e instanceof UnauthorizedError || e instanceof TokenError || e instanceof OtherDeviceError || e instanceof SignedOutError || (e instanceof ResponseError && e.status === 403)) {
    return new Error(`reMarkable no longer accepts this pairing (${what}). Remove it, and pair again with a new code.`, { cause: e });
  }
  if (e instanceof TimedOutError || e instanceof UnansweredError || gaveUp(e)) return new Error(`reMarkable’s cloud did not answer (${what}). Try again in a while.`, { cause: e });
  if (e instanceof TransportError || /fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(m)) return new Error(`reMarkable’s cloud could not be reached (${what}). Check the connection to the internet.`, { cause: e });
  return e instanceof Error ? e : new Error(m);
}

export function remarkableDevice(o: DeviceOptions = {}): RemarkableDevice {
  const { authHost, rawHost, uploadHost } = o;
  const limits = o.limits ?? LIMITS;
  // The feature's way to the network (its part's `fetch`, or what checks its pairing), where its options give none.
  let reach: FetchFunction | null = null;
  // Every request of the tablet, whichever connection or round asks, paced as one (0287): a 429 pauses them all.
  const pace = new Pace((url, init) => {
    const f = o.fetch ?? reach;
    if (!f) return Promise.reject(new Error('reMarkable: no way to the network was given.'));
    return f(url, init);
  }, o.pace ?? PACE);
  /** What every client and request of the component is made with (`fetch`: a connection's own, around the pace's). */
  const options = (fetch: FetchFunction = pace.fetch): ClientOptions => ({
    ...(authHost ? { authHost } : {}), ...(rawHost ? { rawHost } : {}), ...(uploadHost ? { uploadHost } : {}),
    fetch, ...(o.connect ? { connect: o.connect } : {}),
    requestTimeoutMs: limits.requestMs, maxTransientRetries: limits.retries, concurrency: limits.concurrency,
  });
  /** Pair with a one-time code: the device's token to keep, and whose account it reaches. */
  async function pair(secret: string) {
    const words = (e: unknown, what: string) => inWords(e, what, pace.until);
    const code = secret.trim().toLowerCase();
    if (!CODE.test(code)) throw new Error(`A one-time code is eight letters, as ${CONNECT_AT} shows it.`);
    await loadCore();
    let device: DeviceToken;
    try {
      device = await DeviceToken.register(code, { ...options(), description: deviceDesc() });
    } catch (e) {
      if (e instanceof ConnectCodeError || (e instanceof ResponseError && e.status === 400)) throw new Error(`reMarkable did not accept this code: a code lasts a few minutes and works once. Get a new one at ${CONNECT_AT}.`, { cause: e });
      throw words(e, 'when pairing');
    }
    let session: SessionToken;
    try {
      session = await SessionToken.fetch(device, options());
    } catch (e) {
      throw words(e, 'when pairing');
    }
    return { credential: device.toString(), account: accountOf(session.toString()) };
  }
  return {
    id: 'remarkable',
    label: 'reMarkable',
    description: 'Send documents to your reMarkable tablet to read and mark up, through reMarkable’s cloud.',
    credential: {
      name: 'pairing',
      // A tablet paired in a browser server device is kept in the server device's own folder on its server (0385).
      serverDevice: true,
      hosts: REMARKABLE_HOSTS,
      label: 'One-time code',
      placeholder: 'abcdefgh',
      help: `Get a code at ${CONNECT_AT} (signed in to your reMarkable account). It lasts a few minutes and works once.`,
      // reMarkable counts each pairing as one of the account's devices, and may refuse one used on several computers:
      // it travels only where its person allows it first (0206: one computer for now, to be tried).
      travels: 'if-allowed',
      revoke: 'On my.remarkable.com, remove the device Kuraa paired, then pair it again in Devices.',
      reach: 'Pairing lets Kuraa read and change everything in your reMarkable cloud: reMarkable offers nothing narrower. Kuraa adds documents only to a folder named Kuraa and changes nothing else unless you switch on changing it from Kuraa; even then, nothing is deleted for good. Nothing goes into a workspace unless you bring it in or link it.',
      check: ({ secret }, ctx) => {
        if (!reach && ctx.fetch) reach = ctx.fetch as FetchFunction;
        return pair(secret);
      },
    },
    through(fetch) {
      reach = fetch;
    },

    open(credential: string, ctx: RemarkableContext): DeviceConnection {
      pace.log = ctx.log;
      // The pause kept beside the copy of the library's list: every Kuraa on this computer holding the pairing waits it out.
      pace.share(filePaceStore(join(ctx.cacheDir, 'pace.json')));
      const words = (e: unknown, what: string) => inWords(e, what, pace.until);
      // One client for the connection: it asks for a session when a call first needs one, and again as each expires.
      let made: Client | null = null;
      // The library's listing, read once for the calls of a round, not once for each (0287): read again where the
      // device says it changed (`changes`), or where Kuraa writes to the library (any request but a read, before and
      // after it), so that a call after a write sees it.
      const listing = sharedListing(async () => (await client()).listItems(), limits.fresh ?? REFRESH_MS);
      const tracked: FetchFunction = async (url, init) => {
        const writes = (init?.method ?? 'GET').toUpperCase() !== 'GET';
        if (writes) listing.stale();
        try {
          return await pace.fetch(url, init);
        } finally {
          if (writes) listing.stale();
        }
      };
      // The library's copy of the library's small files (each by its hash), kept in the component's own folder on this
      // computer: listing a library of hundreds of items reads every one the first time (most of a minute on the
      // spike's), and after that only what changed, across restarts too. Documents' own files are not kept. A copy an
      // earlier version of the library wrote is not read (`loadCache` says so), and written again.
      const cacheFile = join(ctx.cacheDir, 'cloud.json');
      let kept: string | undefined;
      try {
        kept = readFileSync(cacheFile, 'utf8');
      } catch { /* none yet */ }
      const client = async (): Promise<Client> => {
        if (made) return made;
        await loadCore();
        let c: Client;
        try {
          c = new Client(DeviceToken.parse(credential), options(tracked));
        } catch (e) {
          throw words(e, 'when signing in');
        }
        if (kept) {
          try {
            c.raw().loadCache(kept);
          } catch { /* read nothing of it: listed from nothing */ }
          kept = undefined;
        }
        return (made = c);
      };
      /** When the copy was last pruned, and what was last written of it. */
      let pruned = -Infinity;
      let written = '';
      const keep = async () => {
        try {
          const c = made;
          if (!c) return;
          // Only what the library still holds, now and then (PRUNE_MS): given a while (it may read what it lacks),
          // not waited on past it.
          if (Date.now() - pruned >= PRUNE_MS) {
            pruned = Date.now();
            let timer: ReturnType<typeof setTimeout> | undefined;
            await Promise.race([c.pruneCache().catch(() => undefined), new Promise((r) => (timer = setTimeout(r, 20_000)))]);
            clearTimeout(timer);
          }
          // Written where it changed. It names the person's documents: readable only by them, as their pairing is.
          const dump = c.raw().dumpCache();
          if (dump === written) return;
          await writeFile(cacheFile, dump, { mode: 0o600 });
          await chmod(cacheFile, 0o600);
          written = dump;
        } catch (e) {
          ctx.log(`reMarkable: could not keep the copy of the library's list: ${(e as Error).message}`);
        }
      };
      // Documents found anywhere (0251: a PDF linked, wherever the person keeps it), whose file and marks may be read.
      const found = new Set<string>();
      const folder = async () => new KuraaFolder(clientCloud(await client(), ctx.log, listing), ctx.cacheDir, folderMemory(ctx), limits, o.dpi, found);
      const stops = new Set<() => void>();
      // Where each document sent came from, as its PDF says: read once for each (what was sent never changes), kept
      // in the component's own folder on this computer across restarts.
      const originsFile = join(ctx.cacheDir, 'origins.json');
      let origins: Promise<Map<string, PdfOrigin | null>> | null = null;
      const knownOrigins = () => (origins ??= readFile(originsFile, 'utf8').then((t) => new Map(Object.entries(JSON.parse(t) as Record<string, PdfOrigin | null>)), () => new Map<string, PdfOrigin | null>()));
      const keepOrigins = async (m: Map<string, PdfOrigin | null>) => {
        try {
          // It names the person's documents: readable only by them, as their pairing is.
          await writeFile(originsFile, JSON.stringify(Object.fromEntries(m)), { mode: 0o600 });
        } catch (e) {
          ctx.log(`reMarkable: could not keep where what was sent came from: ${(e as Error).message}`);
        }
      };
      // Each sent PDF's text where it lies, kept in memory (the most recent few), for placing ink on it.
      const texts = new Map<string, Promise<PdfPage[] | null>>();
      const textOf = (id: string) => (read: () => Promise<Uint8Array>) => {
        let t = texts.get(id);
        if (!t) {
          t = read().then((b) => ctx.pdfText(b)).catch(() => null);
          texts.set(id, t);
          if (texts.size > 16) texts.delete(texts.keys().next().value!);
        }
        return t;
      };
      return {
        send: {
          formats: ['pdf'],
          async send(file, format, name, path, sending): Promise<SentDocument> {
            // Where it came from written in, then its comments drawn: in the file itself, before it goes.
            let bytes = file;
            let drawn: { inMargin: number; atEnd: number } | null = null;
            if (format === 'pdf' && sending?.origin) bytes = await withOrigin(bytes, sending.origin);
            if (format === 'pdf' && sending?.comments?.length) {
              const d = await withComments(bytes, sending.comments, (pdf) => ctx.pdfText(pdf));
              bytes = d.pdf;
              drawn = { inMargin: d.inMargin, atEnd: d.atEnd };
            }
            try {
              const item = await (await folder()).add(bytes, format, name, path);
              const known = await knownOrigins();
              known.set(item.id, format === 'pdf' ? sending?.origin ?? null : null);
              void keepOrigins(known);
              return { ...item, ...(drawn ?? {}) };
            } catch (e) {
              throw words(e, `when sending ${name}`);
            } finally {
              void keep();
            }
          },
          async sent() {
            try {
              const f = await folder();
              const docs = (await f.documents()).filter((d) => d.format !== 'notebook');
              const known = await knownOrigins();
              let read = false;
              const out = [];
              // The files of those not known yet, read several at once (a first listing: each a round trip; a whole PDF
              // each, so not all at once). A file that could not be read now is read again next time.
              const unknown = docs.filter((d) => !known.has(d.id) && d.format === 'pdf');
              const fresh = new Map(await pool(unknown, ORIGIN_READS, async (d) => [d.id, await f.fileOf(d).then(originOf, () => undefined)] as const));
              for (const d of docs) {
                const origin = known.has(d.id) ? known.get(d.id)! : d.format === 'pdf' ? fresh.get(d.id) : null;
                if (origin !== undefined && !known.has(d.id)) {
                  known.set(d.id, origin);
                  read = true;
                }
                const { format: _f, ...item } = d;
                out.push({ ...item, origin: origin ?? null });
              }
              // What is no longer there forgotten.
              const here = new Set(docs.map((d) => d.id));
              for (const id of [...known.keys()]) {
                if (!here.has(id)) {
                  known.delete(id);
                  read = true;
                }
              }
              if (read) await keepOrigins(known);
              return out;
            } catch (e) {
              throw words(e, 'when listing what was sent');
            } finally {
              void keep();
            }
          },
          async file(item) {
            try {
              return await (await folder()).file(item);
            } catch (e) {
              throw words(e, `when reading ${item.name}`);
            }
          },
          async find(id) {
            try {
              const d = await (await folder()).findDocument(id);
              if (!d) return null;
              const { format: _f, ...item } = d;
              return item;
            } catch (e) {
              throw words(e, 'when looking for a document in your library');
            } finally {
              void keep();
            }
          },
        },
        marks: {
          async marks(item) {
            try {
              return await (await folder()).marks(item, textOf(item.id));
            } catch (e) {
              throw words(e, `when reading the marks on ${item.name}`);
            } finally {
              void keep();
            }
          },
        },
        // Notebooks put in the Kuraa folder, listed; one anywhere in the library found when asked (0233: browsed, then
        // brought in or linked); each as a document.
        captures: {
          async list() {
            try {
              return (await (await folder()).documents()).filter((d) => d.format === 'notebook').map(({ format: _f, ...d }) => d);
            } catch (e) {
              throw words(e, 'when listing the notebooks in the Kuraa folder');
            } finally {
              void keep();
            }
          },
          async find(id) {
            try {
              return await (await folder()).findNotebook(id);
            } catch (e) {
              throw words(e, 'when looking for a notebook in your library');
            } finally {
              void keep();
            }
          },
          async take(capture, filesDir) {
            try {
              return notebookMarkdown(await (await folder()).notebook(capture), filesDir);
            } catch (e) {
              throw words(e, `when reading ${capture.name}`);
            }
          },
        },
        // The whole library, to browse (the Devices view): listed, and a document read only when it is opened.
        library: {
          async list() {
            try {
              return await (await folder()).library();
            } catch (e) {
              throw words(e, 'when listing your library');
            } finally {
              void keep();
            }
          },
          async open(id) {
            try {
              return await (await folder()).open(id);
            } catch (e) {
              throw words(e, 'when opening the document');
            }
          },
          // What each document is, for a folder linked whole (0465).
          async formats(ids) {
            try {
              return await (await folder()).formats(ids);
            } catch (e) {
              throw words(e, 'when reading what your documents are');
            } finally {
              void keep();
            }
          },
          // A folder made, and folders and documents moved to the trash, as the person asks in the Devices view (0390),
          // which the core lets happen only while the person allows changing the tablet from Kuraa.
          async makeFolder(name, parent) {
            try {
              return await (await folder()).makeFolderIn(name, parent, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, 'when making the folder');
            } finally {
              void keep();
            }
          },
          async trash(ids) {
            try {
              return await (await folder()).trash(ids, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, 'when moving it to the trash');
            } finally {
              void keep();
            }
          },
          // Moves, renames and notebooks made in a folder linked whole (0465, step 2), let happen as makeFolder is.
          async move(ids, parent) {
            try {
              return await (await folder()).moveInto(ids, parent, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, 'when moving it');
            } finally {
              void keep();
            }
          },
          async rename(id, name) {
            try {
              return await (await folder()).renameItem(id, name, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, 'when renaming it');
            } finally {
              void keep();
            }
          },
          async makeNotebook(name, parent, pages) {
            try {
              return await (await folder()).makeNotebookIn(name, parent, pages, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, 'when making the notebook');
            } finally {
              void keep();
            }
          },
          // A PDF or an EPUB dropped on a folder in the Devices view (0720), let happen as makeFolder is.
          async add(name, file, format, parent) {
            try {
              return await (await folder()).addFileIn(name, file, format, parent, clientLibraryWriter(await client()));
            } catch (e) {
              throw words(e, `when adding ${name}`);
            } finally {
              void keep();
            }
          },
        },
        // A document's pages as the tablet draws them (0252, step 2), to show each mark where it is; and edits made in
        // Kuraa written to them (step 3), which the core lets happen only while the person allows it.
        pages: {
          async read(id) {
            try {
              return await (await folder()).pages(id);
            } catch (e) {
              throw words(e, 'when reading the document’s pages');
            }
          },
          async edit(id, edits) {
            try {
              return await (await folder()).edit(id, edits, clientWriter(await client()));
            } catch (e) {
              throw words(e, 'when writing to the document');
            } finally {
              void keep();
            }
          },
        },
        changes(onChange) {
          // reMarkable tells, over a websocket, of each device that finished syncing; this computer's own syncs are not
          // news. The library opens the socket again when it drops, and says so (`reconnected`: a sync may have been
          // missed, so taken as one). Where it gives up (a pairing refused), tried again later, waiting longer each time
          // (at most five minutes).
          let stopped = false;
          let wait = 5_000;
          let notes: AsyncDisposable | null = null;
          const run = async () => {
            while (!stopped) {
              try {
                const c = await client();
                const n = c.notifications();
                notes = n;
                for await (const note of n) {
                  if (stopped) break;
                  wait = 5_000;
                  if (note.kind === 'reconnected' || !note.event.isFrom(c.deviceId)) {
                    listing.stale();
                    onChange();
                  }
                }
              } catch (e) {
                if (!stopped) ctx.log(`reMarkable: the news of syncs dropped: ${(e as Error).message}`);
              }
              if (stopped) break;
              await new Promise((r) => setTimeout(r, wait));
              wait = Math.min(wait * 2, 5 * 60_000);
            }
          };
          void run();
          const stop = () => {
            stopped = true;
            if (notes) void Promise.resolve(notes[Symbol.asyncDispose]()).catch(() => undefined);
          };
          stops.add(stop);
          return () => {
            stops.delete(stop);
            stop();
          };
        },
        close() {
          for (const s of [...stops]) s();
        },
      };
    },
  };
}

/**
 * Where the folder's choices are kept (0823): the host's kept file where the context gives one, else (a test's context)
 * the cache's `folder.json`, as before.
 */
function folderMemory(ctx: RemarkableContext): FolderMemory {
  const old = join(ctx.cacheDir, 'folder.json');
  if (!ctx.kept) return { read: () => readFile(old, 'utf8').catch(() => null), write: (t) => writeFile(old, t) };
  const kept = ctx.kept('folder');
  return {
    // TRANSITION(0823, until 0.33): the folder's id kept in the cache before 0823, moved where nothing is kept yet.
    read: async () => {
      const now = await kept.read();
      if (now !== null) return now;
      const before = await readFile(old, 'utf8').catch(() => null);
      if (before === null) return null;
      await kept.write(before);
      await rm(old, { force: true });
      return before;
    },
    write: async (t) => {
      await kept.write(t);
      await rm(old, { force: true });
    },
  };
}

/** The longest a PDF's text may take to read for the tablet. */
const PDF_TEXT_MS = 60_000;

/** The person part: the tablet contributed to Devices as a kind of device, opened with this feature's pairing. */
export function remarkablePart(ctx: PersonContext, device: RemarkableDevice): PersonPart {
  device.through(ctx.fetch as FetchFunction);
  const opened = (): RemarkableContext => {
    const dir = ctx.cacheDir();
    mkdirSync(dir, { recursive: true });
    return {
      cacheDir: dir,
      kept: (name) => ctx.kept(name),
      log: (m) => ctx.log(m),
      pdfText: async (pdf) => {
        const type = ctx.shownType('sent.pdf');
        if (!type?.layout) throw new Error('No format here reads PDFs: the PDF format is off, or not here.');
        return type.layout(pdf, { signal: AbortSignal.timeout(PDF_TEXT_MS) });
      },
    };
  };
  // What was kept of the library and of what was sent (they name the person's documents) let go of with the pairing.
  const stop = ctx.onCredentialsChange(() => {
    void ctx.credential('pairing').then(async (c) => {
      if (c) return;
      for (const f of ['cloud.json', 'origins.json']) await rm(join(ctx.cacheDir(), f), { force: true });
    }, () => undefined);
  });
  const kind: DeviceKind = {
    id: device.id,
    label: device.label,
    description: device.description,
    account: async () => {
      const c = await ctx.credential('pairing');
      return c ? { ...c.account } : null;
    },
    open: async () => {
      const c = await ctx.credential('pairing');
      return c ? device.open(c.secret, opened()) : null;
    },
    onAccount: (fn) => ctx.onCredentialsChange(fn),
  };
  return { contributes: [contribute(DEVICE_KINDS, kind)], close: stop };
}

/** The feature, over a tablet with these options (a test's cloud; reMarkable's own where none). */
export function remarkableFeature(o: DeviceOptions = {}) {
  const device = remarkableDevice(o);
  return defineHost({ id: 'device-remarkable', credentials: [device.credential], person: (ctx) => remarkablePart(ctx, device) });
}

export const remarkable = remarkableFeature();

export default remarkable;
