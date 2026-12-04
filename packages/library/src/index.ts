// The Library (docs/decisions/0177-reference-libraries.md, step 2): your
// reference libraries (Zotero), browsed in the sidebar: their collections, an
// item's details, and Cite, which puts it in the document last written in, as
// typing @ does. The libraries are the core's (reference sources, reached with
// your own key); this, its host half, says what it is and that it is on by
// default, and keeps which reference each PDF of the workspace is (0215: Quote,
// in `.kuraa/sources.json`), following the PDFs as they are renamed or moved.
import { LINKED_DOCUMENTS_SERVICE, WORKSPACE_BIBLIOGRAPHY, defineFeature, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { REFERENCES_SERVICE } from '@kuraa/run-kit';
import { libraryAccess, NOT_HERE, referenceRoutes } from './references.js';
import { noteLinks } from './links.js';
import { libraryPart } from './person-part.js';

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

export const libraryFeature = defineFeature({
  id: 'library',
  label: 'Library',
  description: 'Your reference libraries (Zotero), browsed in the sidebar, to cite from; and quoting a PDF with its citation.',
  onByDefault: true,
  // The person's libraries (0196, step 10: the core's service), and the bibliographies citing changes.
  uses: [REFERENCES_SERVICE, LINKED_DOCUMENTS_SERVICE, 'workspace.edit'],
  // The person's libraries as their settings have them (0298): theirs, not a workspace's.
  person: libraryPart,
  files: () => [SOURCES],
  open(ctx) {
    // Changes to the links, one at a time: each reads what the last wrote.
    let queue: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.catch(() => undefined);
      return next;
    };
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
      outsideLinks: links.outside,
      close: () => links.stop(),
      routes: [
        // Searching, citing, browsing and notes, and documents linked to notes (0196, step 10: the core's until now).
        ...referenceRoutes(ctx, access),
        ...links.routes,
        // The person's libraries as their settings have them are its person part's (person-part.ts), served before
        // these where the host manages its person: anywhere else, asked for here, refused, saying why.
        { method: 'GET', path: 'sources', handle: async () => ({ status: 404, body: { error: NOT_HERE } }) },
        {
          // A PDF's reference (0215): as linked, else by its name where the workspace's bibliography has that key; null where neither.
          method: 'POST',
          path: 'source',
          async handle({ body }): Promise<FeatureResponse> {
            const path = typeof (body as { path?: unknown })?.path === 'string' ? (body as { path: string }).path : '';
            if (!path) return { status: 400, body: { error: 'Say which file' } };
            const linked = readSources(await ctx.read(SOURCES))?.[path];
            if (linked) return { body: { link: linked as unknown as Json, by: 'linked' } };
            const named = keyOfName(path);
            if (named && (await entries()).some((e) => e.key === named)) return { body: { link: { key: named }, by: 'named' } };
            return { body: { link: null, by: null } };
          },
        },
        {
          // A PDF linked to its reference (0215), or the link taken away (neither key nor id).
          method: 'POST',
          path: 'link',
          handle: ({ body, person }) => inTurn(async (): Promise<FeatureResponse> => {
            const b = (body ?? {}) as { path?: unknown; key?: unknown; id?: unknown };
            const path = typeof b.path === 'string' ? b.path : '';
            if (!path || !(await ctx.list()).includes(path)) return { status: 404, body: { error: `No file ${path} here` } };
            const links = readSources(await ctx.read(SOURCES));
            if (!links) return { status: 409, body: { error: `${SOURCES} is not a list of links as it stands (perhaps an edit by hand went wrong): put it right first` } };
            if (typeof b.key === 'string' && KEY.test(b.key)) links[path] = { key: b.key };
            else if (typeof b.id === 'string' && b.id) links[path] = { id: b.id };
            else delete links[path];
            await ctx.write(SOURCES, writeSources(links), { by: person });
            return { body: { link: (links[path] ?? null) as unknown as Json } };
          }),
        },
        {
          // The workspace's bibliography's entries, to choose a PDF's reference from.
          method: 'GET',
          path: 'entries',
          async handle(): Promise<FeatureResponse> {
            return { body: (await entries()) as unknown as Json };
          },
        },
      ],
    };
  },
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default libraryFeature;
