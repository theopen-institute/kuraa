// The Library (docs/decisions/0177-reference-libraries.md, step 2): your
// reference libraries (Zotero), browsed in the sidebar: their collections, an
// item's details, and Cite, which puts it in the document last written in, as
// typing @ does. The libraries are References' (0427: each source a provider's,
// reached with your own key); this, its host half, says what it is and that it
// is on by default, and keeps which reference each PDF of the workspace is (0215: Quote,
// in `.kuraa/sources.json`), following the PDFs as they are renamed or moved.
import { contribute, contributeOpened, defineHost, OUTSIDE_LINKS, route, routeError, WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/host-kit';
import { libraryAccess, referenceRoutes, yourSources } from './references.js';
import { noteLinks } from './links.js';
import { libraryPart } from './person-part.js';
import { ENTRIES, LINK_PDF, PDF_SOURCE, YOUR_SOURCES } from './routes.js';
import { PROPERTIES } from '@kuraa-writer/search/contract';
import { citeProperties } from './cites.js';

export { citedKeys } from './cites.js';

/** Which reference each PDF of the workspace is (0215), by path: the workspace's, kept with it, read by anyone. */
export const SOURCES = '.kuraa/sources.json';

/** A PDF's reference: an entry of the workspace's bibliography by its key, or an item of a library by its address. */
export interface SourceLink {
  key?: string;
  id?: string;
}

const KEY = /^[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*$/u;

/** The links as the file has them; {} where there is none, or it is not one (a hand edit gone wrong: left, not written over). */
export function readSources(text: string | null): Record<string, SourceLink> | null {
  if (text === null) return {};
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const out: Record<string, SourceLink> = {};
    for (const [path, link] of Object.entries(v as Record<string, unknown>)) {
      const l = link as SourceLink | null;
      if (!l || typeof l !== 'object') continue;
      if (typeof l.key === 'string' && KEY.test(l.key)) out[path] = { key: l.key };
      else if (typeof l.id === 'string' && l.id) out[path] = { id: l.id };
    }
    return out;
  } catch {
    return null;
  }
}

/** The links written: by path, in order, one to a line, so a diff reads as links added and removed. */
export function writeSources(links: Record<string, SourceLink>): string | null {
  const paths = Object.keys(links).sort();
  if (!paths.length) return null;
  return `{\n${paths.map((p) => `  ${JSON.stringify(p)}: ${JSON.stringify(links[p])}`).join(',\n')}\n}\n`;
}

/** An entry of the workspace's bibliography, as a picker lists it. */
export interface BibliographyEntry {
  key: string;
  title: string;
  authors: string[];
  year: string;
}

/** The workspace's bibliography's entries (CSL JSON: an array of items, each its key as `id`); none where it cannot be read. */
export function bibliographyEntries(text: string | null): BibliographyEntry[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text) as unknown;
    if (!Array.isArray(v)) return [];
    return v.flatMap((e) => {
      const item = e as { id?: unknown; title?: unknown; author?: { family?: string; literal?: string }[]; issued?: { 'date-parts'?: unknown[][] } };
      if (typeof item?.id !== 'string' || !item.id) return [];
      const year = item.issued?.['date-parts']?.[0]?.[0];
      return [{
        key: item.id,
        title: typeof item.title === 'string' ? item.title : '',
        authors: Array.isArray(item.author) ? item.author.map((a) => a.family ?? a.literal ?? '').filter(Boolean) : [],
        year: typeof year === 'number' || typeof year === 'string' ? String(year) : '',
      }];
    });
  } catch {
    return [];
  }
}

/** A PDF named for a key (`sources/smith2020.pdf`): that key; else null. */
export const keyOfName = (path: string) => /^(.+)\.pdf$/i.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? null;

export const libraryFeature = defineHost({
  id: 'library',
  // Its drafts of notes, the person's (0427: its libraries are References'), and its pages told as the libraries change.
  person: libraryPart,
  files: () => [SOURCES],
  // What a search can be narrowed by (0218, 0988): `cites:`, the keys a document cites.
  contributes: [contributeOpened(PROPERTIES, citeProperties)],
  workspace(ctx) {
    // Changes to the links, one at a time: each reads what the last wrote.
    const inTurn = ctx.serial();
    const entries = async () => bibliographyEntries(await ctx.read(WORKSPACE_BIBLIOGRAPHY));
    // A PDF renamed or moved, or a folder with PDFs in it: its link follows it, as its comments do.
    ctx.on('rename', ({ from, to, folder }) => void inTurn(async () => {
      const links = readSources(await ctx.read(SOURCES));
      if (!links) return;
      let changed = false;
      for (const path of Object.keys(links)) {
        const next = folder ? (path.startsWith(`${from}/`) ? `${to}${path.slice(from.length)}` : null) : path === from ? to : null;
        if (!next) continue;
        links[next] = links[path]!;
        delete links[path];
        changed = true;
      }
      if (changed) await ctx.write(SOURCES, writeSources(links)).catch((e: Error) => ctx.log(`${SOURCES} not changed after a rename: ${e.message}`));
    }));
    const access = libraryAccess(ctx);
    // Documents linked to notes, kept in step while the host runs (0196, step 10: the core's until now).
    const links = noteLinks(ctx, access);
    return {
      contributes: [contribute(OUTSIDE_LINKS, links.outside)],
      close: () => links.stop(),
      routes: [
        // Searching, citing, browsing and notes, and documents linked to notes (0196, step 10: the core's until now).
        ...referenceRoutes(ctx, access),
        ...links.routes,
        // The person's libraries, as they switched them in References' panel: refused, saying why, on a host not theirs.
        route(YOUR_SOURCES, () => yourSources(access)),
        // A PDF's reference (0215): as linked, else by its name where the workspace's bibliography has that key; null where neither.
        route(PDF_SOURCE, async ({ body: { path } }) => {
          const linked = readSources(await ctx.read(SOURCES))?.[path];
          if (linked) return { link: linked, by: 'linked' as const };
          const named = keyOfName(path);
          if (named && (await entries()).some((e) => e.key === named)) return { link: { key: named }, by: 'named' as const };
          return { link: null, by: null };
        }),
        // A PDF linked to its reference (0215), or the link taken away (neither key nor id).
        route(LINK_PDF, ({ body: b, person }) => inTurn(async () => {
          const path = b.path;
          if (!(await ctx.list()).includes(path)) throw routeError('not-found', `No file ${path} here`);
          const links = readSources(await ctx.read(SOURCES));
          if (!links) throw routeError('conflict', `${SOURCES} can’t be read. Mend it first.`);
          if (b.key !== undefined && KEY.test(b.key)) links[path] = { key: b.key };
          else if (b.id) links[path] = { id: b.id };
          else delete links[path];
          await ctx.write(SOURCES, writeSources(links), { by: person });
          return { link: links[path] ?? null };
        })),
        // The workspace's bibliography's entries, to choose a PDF's reference from.
        route(ENTRIES, () => entries()),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default libraryFeature;
