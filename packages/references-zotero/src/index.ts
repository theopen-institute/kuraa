// Zotero, as a reference library (decision 0177): a person's own library and
// their groups', reached with their API key through Zotero's web API. The host
// keeps the key on this computer and knows Zotero only through the
// ReferenceSource contract in @kuraa-writer/run-kit; whoever starts the host passes it
// (with @kuraa-writer/run-components).
import { defineRunComponent, type ReferenceAccount, type ReferenceLibraryInfo, type ReferenceSource } from '@kuraa-writer/run-kit';
import { ZoteroApi, type ApiOptions } from './api.js';
import { ZoteroLibrary } from './library.js';
import { watchZotero, type StreamOptions } from './stream.js';

export { ZoteroApi, ZOTERO_API, type ApiOptions } from './api.js';
export { watchZotero, ZOTERO_STREAM, type StreamOptions } from './stream.js';
export { ZoteroLibrary, LIBRARY, familyNames, ownCitationKey, yearOf } from './library.js';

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

/** Zotero as a reference source; `o` points it elsewhere, for tests. */
export function zoteroSource(o: ApiOptions & { stream?: StreamOptions } = {}): ReferenceSource {
  return {
    id: 'zotero',
    label: 'Zotero',
    description: 'Cite from your Zotero library, or a group library you share. What you cite is copied into the workspace’s bibliography, so everyone in it can render the documents, with Zotero or without.',
    credential: {
      label: 'API key',
      placeholder: 'P9NiFoyLeZu2bZNvvuQPDWsd',
      help: 'Make a key at zotero.org/settings/keys/new with “Allow library access” and “Allow notes access” (and read access to the groups you cite from). Write access is needed only to add notes to Zotero from Kuraa; without it, Kuraa only reads. The key is kept on this computer alone, never in a workspace.',
      // A key, the same on any computer: it may go to the person's other computers when they say so (0206).
      travels: true,
      check: async ({ secret }) => ({ credential: secret.trim(), account: await connectZotero(secret, o) }),
    },
    open: (key, library, ctx) => new ZoteroLibrary(key.trim(), library, ctx, o),
    watch: (key, onChange, ctx) => watchZotero(key.trim(), onChange, { ...o.stream, log: (m) => ctx.log(m) }),
  };
}

export const zotero = zoteroSource();

export default defineRunComponent({ name: '@kuraa-writer/references-zotero', references: [zotero] });
