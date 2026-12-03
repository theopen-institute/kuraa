// reMarkable, as a device (decision 0181): a person's tablet, reached through
// reMarkable's cloud with a pairing they make once from a one-time code, by
// rmapi-js (reMarkable publishes no API; the protocol is worked out by others).
// The host keeps the pairing with the person's settings on this computer and
// knows reMarkable only through the Device contract in @kuraa/run-kit; whoever
// starts the host passes it (with @kuraa/run-components).
//
// Step 1 sends documents: a PDF added to `Kuraa/<folder>/` on the tablet, never
// replacing anything (folder.ts keeps the component to that folder), and says
// when the tablet has synced. Step 2 reads the highlights made on what was sent,
// step 3 its ink (ink.ts), step 5 the notebooks put in the Kuraa folder
// (notebook.ts). The Devices view lists the whole library, and reads a
// document of it only when it is opened there: since 0252, its pages as the
// tablet draws them (pages.ts).
//
// Since 0242 (run contract 2.0) what is drawn into a PDF sent and read from it is
// the component's, not the core's: where it came from written in and read back
// (origin.ts), its comments drawn in as a reMarkable shows them (comments.ts),
// and ink placed by the words of the page it was made on (place.ts), the PDF's
// text read by the format the host shows PDFs with (DeviceContext.pdfText).
import { readFileSync } from 'node:fs';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { platform } from 'node:os';
import { join } from 'node:path';
import { auth, AuthError, register, RegisterError, remarkable, ResponseError, type RemarkableOptions } from 'rmapi-js';
import { defineRunComponent, type Device, type DeviceAccount, type DeviceConnection, type DeviceContext, type PdfOrigin, type PdfPage, type SentDocument } from '@kuraa/run-kit';
import { withComments } from './comments.js';
import { KuraaFolder, LIMITS, type Limits, type Remarkable } from './folder.js';
import { notebookMarkdown } from './notebook.js';
import { originOf, withOrigin } from './origin.js';

export { DPI, hexOf, inkMarks, strokesOf, svgOf, type Stroke } from './ink.js';
export { escaped, notebookBlocks, notebookMarkdown } from './notebook.js';
export { blankPage, drawnPage, typedText } from './pages.js';
export { blankScene, editedPage, KURAA_AUTHOR, pageForm } from './edit.js';
export { KuraaFolder, TOP, LIMITS, TimedOut, joined, type Cloud, type Limits, type Remarkable } from './folder.js';
export { drawable, withComments } from './comments.js';
export { ORIGIN_KEY, originOf, withOrigin } from './origin.js';
export { lineText, placeInk } from './place.js';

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
  /** How long a session is used before another is asked for (they expire; a day, as reMarkable's are now). */
  sessionMs?: number;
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

/** A failure said in words: rmapi-js's own errors name status codes. */
function inWords(e: unknown, what: string): Error {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof AuthError || (e instanceof ResponseError && (e.status === 401 || e.status === 403)) || /\b(401|403)\b/.test(m)) return new Error(`reMarkable no longer accepts this pairing (${what}). Remove it, and pair again with a new code.`, { cause: e });
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i.test(m)) return new Error(`reMarkable’s cloud could not be reached (${what}). Check the connection to the internet.`, { cause: e });
  return e instanceof Error ? e : new Error(m);
}

export function remarkableDevice(o: DeviceOptions = {}): Device {
  const { authHost, rawHost, uploadHost } = o;
  const sessionMs = o.sessionMs ?? 60 * 60_000;
  return {
    id: 'remarkable',
    label: 'reMarkable',
    // reMarkable counts each pairing as one of the account's devices, and may refuse one used on several computers:
    // it travels only where its person allows it first (0206: one computer for now, to be tried).
    travels: 'if-allowed',
    description: 'A reMarkable paper tablet, through reMarkable’s cloud: documents sent to read and mark up on it.',
    pairing: {
      label: 'One-time code',
      placeholder: 'abcdefgh',
      help: `Get a code at ${CONNECT_AT} (signed in to your reMarkable account). It lasts a few minutes and works once.`,
    },
    reach: 'Pairing lets Kuraa read and change everything in your reMarkable cloud: reMarkable gives no narrower pairing. Kuraa only adds documents to a folder named Kuraa, and changes nothing else unless you switch on editing pages from Kuraa, and then only the pages you edit there. It lists your whole library, to browse in Kuraa, and reads a document only when you open it there, bring it in or link it, or what is in the Kuraa folder. Nothing of it goes into a workspace unless you bring it in or link it.',

    async pair(secret: string, _ctx: DeviceContext) {
      const code = secret.trim().toLowerCase();
      if (!CODE.test(code)) throw new Error(`A one-time code is eight letters, as ${CONNECT_AT} shows it.`);
      let token: string;
      try {
        token = await register(code, { deviceDesc: deviceDesc(), ...(authHost ? { authHost } : {}) });
      } catch (e) {
        if (e instanceof RegisterError) throw new Error(`reMarkable did not accept this code: a code lasts a few minutes and works once. Get a new one at ${CONNECT_AT}.`, { cause: e });
        throw inWords(e, 'when pairing');
      }
      let session: string;
      try {
        session = await auth(token, authHost ? { authHost } : {});
      } catch (e) {
        throw inWords(e, 'when pairing');
      }
      return { credential: token, account: accountOf(session) };
    },

    open(credential: string, ctx: DeviceContext): DeviceConnection {
      let made: { at: number; api: Promise<Remarkable> } | null = null;
      /** A session, asked for again once it is old (they expire). */
      // rmapi-js's copy of the library's small files (each by its hash), kept in the component's own folder on this
      // computer: listing a library of hundreds of items reads every one the first time (most of a minute on the
      // spike's), and after that only what changed, across restarts too. Documents' own files are not kept.
      const cacheFile = join(ctx.cacheDir, 'cloud.json');
      let kept: string | undefined;
      try {
        kept = readFileSync(cacheFile, 'utf8');
      } catch { /* none yet */ }
      const keep = async () => {
        try {
          const a = await made?.api;
          if (!a) return;
          // Only what the library still holds: given a while (it may read what it lacks), not waited on past it.
          let timer: ReturnType<typeof setTimeout> | undefined;
          await Promise.race([a.pruneCache().catch(() => undefined), new Promise((r) => (timer = setTimeout(r, 20_000)))]);
          clearTimeout(timer);
          // It names the person's documents: readable only by them, as their pairing is.
          await writeFile(cacheFile, a.dumpCache(), { mode: 0o600 });
          await chmod(cacheFile, 0o600);
        } catch (e) {
          ctx.log(`reMarkable: could not keep the copy of the library's list: ${(e as Error).message}`);
        }
      };
      const api = (): Promise<Remarkable> => {
        if (!made || Date.now() - made.at > sessionMs) {
          const opts: RemarkableOptions = { ...(authHost ? { authHost } : {}), ...(rawHost ? { rawHost } : {}), ...(uploadHost ? { uploadHost } : {}), maxCachedBytes: 256 * 1024, ...(kept ? { cache: kept } : {}) };
          kept = undefined;
          const p = remarkable(credential, opts).catch((e: unknown) => {
            made = null;
            throw inWords(e, 'when signing in');
          });
          made = { at: Date.now(), api: p };
        }
        return made.api;
      };
      // Documents found anywhere (0251: a PDF linked, wherever the person keeps it), whose file and marks may be read.
      const found = new Set<string>();
      const folder = async () => new KuraaFolder(await api(), ctx.cacheDir, o.limits ?? LIMITS, o.dpi, found);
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
              throw inWords(e, `when sending ${name}`);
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
              for (const d of docs) {
                // A file that could not be read now is read again next time.
                const origin = known.has(d.id) ? known.get(d.id)! : d.format === 'pdf' ? await f.fileOf(d).then(originOf, () => undefined) : null;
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
              throw inWords(e, 'when listing what was sent');
            } finally {
              void keep();
            }
          },
          async file(item) {
            try {
              return await (await folder()).file(item);
            } catch (e) {
              throw inWords(e, `when reading ${item.name}`);
            }
          },
          async find(id) {
            try {
              const d = await (await folder()).findDocument(id);
              if (!d) return null;
              const { format: _f, ...item } = d;
              return item;
            } catch (e) {
              throw inWords(e, 'when looking for a document in your library');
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
              throw inWords(e, `when reading the marks on ${item.name}`);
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
              throw inWords(e, 'when listing the notebooks in the Kuraa folder');
            } finally {
              void keep();
            }
          },
          async find(id) {
            try {
              return await (await folder()).findNotebook(id);
            } catch (e) {
              throw inWords(e, 'when looking for a notebook in your library');
            } finally {
              void keep();
            }
          },
          async take(capture, filesDir) {
            try {
              return notebookMarkdown(await (await folder()).notebook(capture), filesDir);
            } catch (e) {
              throw inWords(e, `when reading ${capture.name}`);
            }
          },
        },
        // The whole library, to browse (the Devices view): listed, and a document read only when it is opened.
        library: {
          async list() {
            try {
              return await (await folder()).library();
            } catch (e) {
              throw inWords(e, 'when listing your library');
            } finally {
              void keep();
            }
          },
          async open(id) {
            try {
              return await (await folder()).open(id);
            } catch (e) {
              throw inWords(e, 'when opening the document');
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
              throw inWords(e, 'when reading the document’s pages');
            }
          },
          async edit(id, edits) {
            try {
              return await (await folder()).edit(id, edits, await api());
            } catch (e) {
              throw inWords(e, 'when writing to the document');
            } finally {
              void keep();
            }
          },
        },
        changes(onChange) {
          // reMarkable tells, over a websocket, of each device that finished syncing; this computer's own syncs are not
          // news. Made again when it drops, waiting longer each time (at most five minutes).
          let stopped = false;
          let wait = 5_000;
          let it: AsyncGenerator<unknown> | null = null;
          const run = async () => {
            while (!stopped) {
              try {
                const a = await api();
                it = a.listen() as AsyncGenerator<unknown>;
                wait = 5_000;
                for await (const ev of it) {
                  if (stopped) break;
                  const source = (ev as { attributes?: { sourceDeviceID?: string } }).attributes?.sourceDeviceID;
                  if (source !== a.deviceId) onChange();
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
            void it?.return?.(undefined);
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

export default defineRunComponent({ name: '@kuraa/device-remarkable', devices: [remarkableDevice()] });
