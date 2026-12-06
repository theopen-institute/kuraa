// Zotero, as a reference library (decisions 0177, 0427): a person's own library and their groups', reached with their
// API key through Zotero's web API. A provider of References (0427 §3): a person's feature whose person part
// contributes Zotero as a source (`references.sources`), and keeps its own credential (`key`, entered in its row in
// Settings › Components › You), which References never holds. Its copies of libraries are in its own cache folder;
// whose account the key reaches is kept beside it (`kept('account')`), so its libraries are known before Zotero is
// reached again. Its notes are read and written as Pandoc Markdown in the host's own type (`formats`, 0426 H6), and
// citations read with format-pandoc's published contract.
//
// Sealed (0426 §3): it imports only what the host shares, and its own files and dependencies. It runs under Node only
// (`runtimes`), so the programs that start a host under Node pass it (@kuraa-writer/run-components), not the phone's.
import { contribute, defineHost, DOCUMENT_TYPES_SERVICE, type DocumentTypesService, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { REFERENCE_SOURCES, type ReferenceAccount, type ReferenceLibraryInfo, type ReferenceSource } from '@kuraa-writer/references/contract';
import { ZoteroApi, type ApiOptions } from './api.js';
import { ZoteroLibrary } from './library.js';
import { watchZotero, type StreamOptions } from './stream.js';
import { keyMark } from './mark.js';

export { ZoteroApi, ZOTERO_API, type ApiOptions } from './api.js';
export { watchZotero, ZOTERO_STREAM, type StreamOptions } from './stream.js';
export { ZoteroLibrary, LIBRARY, familyNames, ownCitationKey, yearOf, type ZoteroContext } from './library.js';

interface KeyInfo {
  userID?: number;
  username?: string;
  access?: {
    user?: { library?: boolean; notes?: boolean; write?: boolean };
    groups?: Record<string, { library?: boolean; write?: boolean }>;
  };
}

interface Group { id: number; data?: { name?: string } }

/** A key as Zotero makes them: letters and digits. */
const KEY = /^[A-Za-z0-9]{10,64}$/;

/** The name of its credential among the feature's. */
export const KEY_NAME = 'key';

/** Who a key is and the libraries it reaches: its own, and each group it may read. */
export async function connectZotero(key: string, o: ApiOptions = {}): Promise<ReferenceAccount> {
  const k = key.trim();
  if (!KEY.test(k)) throw new Error('A Zotero API key is letters and digits, as zotero.org/settings/keys shows it.');
  const api = new ZoteroApi(k, o);
  const info = (await api.get<KeyInfo>('/keys/current')).body;
  if (typeof info?.userID !== 'number') throw new Error('Zotero did not say whose key this is.');
  const libraries: ReferenceLibraryInfo[] = [];
  const user = info.access?.user;
  if (user?.library) libraries.push({ id: `users/${info.userID}`, name: 'My Library', read: true, notes: !!user.notes, write: !!user.write });
  const groupAccess = info.access?.groups ?? {};
  if (Object.values(groupAccess).some((g) => g?.library)) {
    const groups: Group[] = [];
    for (let start = 0; ; start += 100) {
      const page = await api.get<Group[]>(`/users/${info.userID}/groups`, { limit: 100, start });
      groups.push(...(page.body ?? []));
      if (!page.body?.length || groups.length >= (page.total ?? groups.length)) break;
    }
    for (const g of groups) {
      const access = groupAccess[String(g.id)] ?? groupAccess.all;
      if (!access?.library) continue;
      libraries.push({ id: `groups/${g.id}`, name: g.data?.name ?? `Group ${g.id}`, read: true, notes: true, write: !!access.write });
    }
  }
  if (!libraries.length) throw new Error('This key allows reading no library: make one with "Allow library access" at zotero.org/settings/keys.');
  return { name: info.username ?? String(info.userID), libraries };
}

/** What `o` points elsewhere, for tests: Zotero's API and stream. */
export type ZoteroOptions = ApiOptions & { stream?: StreamOptions };

const isAccount = (v: unknown): v is ReferenceAccount =>
  !!v && typeof v === 'object' && typeof (v as ReferenceAccount).name === 'string' && Array.isArray((v as ReferenceAccount).libraries);

/**
 * Zotero as a source, for one person part: its key read with `ctx.credential`, Zotero reached with `ctx.fetch` (the
 * hosts its manifest and credential declare), its copies in `ctx.cacheDir()`. `o` points it elsewhere, for tests.
 */
export function zoteroSource(ctx: PersonContext, o: ZoteroOptions = {}): ReferenceSource {
  const api: ApiOptions = { fetch: ctx.fetch as typeof fetch, ...o };
  /** Whose account the key reaches, as last learnt, by the key's mark: asked of Zotero once for each key. */
  let known: { mark: string; account: ReferenceAccount } | null = null;
  const kept = ctx.kept('account');
  const type = () => {
    const t = ctx.service<DocumentTypesService>(DOCUMENT_TYPES_SERVICE)?.type('pandoc-markdown');
    if (!t) throw new Error('Notes are read and written as Pandoc Markdown, and this host has no such format on.');
    return t;
  };
  const secret = async () => (await ctx.credential(KEY_NAME))?.secret.trim() ?? null;

  return {
    id: 'zotero',
    label: 'Zotero',
    description: 'Cite from your Zotero library, or a group library you share. What you cite is copied into the workspace’s bibliography, so everyone in it can render the documents, with Zotero or without.',
    account: async () => {
      const key = await secret();
      if (!key) return null;
      const mark = keyMark(key);
      if (known?.mark === mark) return known.account;
      try {
        const account = await connectZotero(key, api);
        known = { mark, account };
        await kept.setJson({ key: mark, account: account as never }).catch((e: Error) => ctx.log(`could not keep whose Zotero account your key reaches: ${e.message}`));
        return account;
      } catch (e) {
        // Zotero not reached (offline, say): its libraries as last learnt for this key.
        const was = (await kept.json().catch(() => null)) as { key?: string; account?: unknown } | null;
        if (was?.key === mark && isAccount(was.account)) return was.account;
        ctx.log(`Zotero did not say what your key reaches: ${(e as Error).message}`);
        return null;
      }
    },
    open: async (library) => {
      const key = await secret();
      return key ? new ZoteroLibrary(key, library, { cacheDir: ctx.cacheDir(), log: (m) => ctx.log(m), type }, api) : null;
    },
    watch: (onChange) => {
      let stop: (() => void) | null = null;
      let stopped = false;
      void secret().then((key) => {
        if (key && !stopped) stop = watchZotero(key, onChange, { ...o.stream, log: (m) => ctx.log(m) });
      });
      return () => {
        stopped = true;
        stop?.();
      };
    },
    onAccount: (fn) => ctx.onCredentialsChange(() => {
      known = null;
      fn();
    }),
  };
}

/** Its person part: Zotero contributed to References as a source. */
export function zoteroPart(ctx: PersonContext, o: ZoteroOptions = {}): PersonPart {
  return { contributes: [contribute(REFERENCE_SOURCES, zoteroSource(ctx, o))] };
}

export const zoteroFeature = defineHost({
  id: 'references-zotero',
  credentials: [
    {
      name: KEY_NAME,
      label: 'API key',
      placeholder: 'P9NiFoyLeZu2bZNvvuQPDWsd',
      help: 'Make a key at zotero.org/settings/keys/new with “Allow library access” and “Allow notes access” (and read access to the groups you cite from). Write access is needed only to add notes to Zotero from Kuraa; without it, Kuraa only reads. The key is kept on this computer alone, never in a workspace.',
      reach: 'read your Zotero libraries, and change their notes and annotations where you allow it',
      // A key, the same on any computer: it may go to the person's other computers when they say so (0206).
      travels: true,
      hosts: ['api.zotero.org'],
      check: async ({ secret }, c) => {
        const account = await connectZotero(secret, c.fetch ? { fetch: c.fetch as typeof fetch } : {});
        return { credential: secret.trim(), account: { name: account.name } };
      },
    },
  ],
  person: (ctx) => zoteroPart(ctx),
});

export default zoteroFeature;
