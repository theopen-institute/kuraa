// What Kuraa Khaani's page half knows of the workspace (0570): which folders are projects, for their marks in the file
// tree, their menus, and which folders the dashboard is offered for. Asked as it comes into use, and again whenever its
// host half says something changed.
import { shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { RouteReply } from '@kuraa-writer/feature-kit';
import { documentLinkOf } from '@kuraa-writer/feature-kit/workspace';
import { CODEBOOK_SERVICE, codesUnder, type CodeLink } from '@kuraa-writer/coding/contract';
import { mapCode, type ProjectLibrary } from './method.js';
import { MAKE_PROJECT, MAP_CODE, MAPS, PROJECT, PROJECT_CODE, PROJECT_LIBRARY, PROJECT_WORDS, PROJECTS } from './routes.js';
import { S } from './strings.js';

export const projects = shallowRef<ReadonlySet<string>>(new Set());
/** Each project's code (step 2), by its folder: its codes are those under it. */
export let projectCodes: Readonly<Record<string, string>> = {};
/** Each project's library (0600), by its folder, where it names one: Settings › Components › Kuraa Khaani shows them. */
export const projectLibraries = shallowRef<Readonly<Record<string, ProjectLibrary>>>({});

/**
 * What each project was when last shown here, by its folder (0603): its dashboard, a line's page and a kind's page drawn
 * from it at once, while the host is asked again.
 */
export const lastSeen = new Map<string, RouteReply<typeof PROJECT>>();
/** Its words, likewise, for its figures. */
export const lastWords = new Map<string, RouteReply<typeof PROJECT_WORDS>>();

/** The project a document is in (the deepest, where one is in another), or null. */
export function projectOf(path: string): string | null {
  let best: string | null = null;
  for (const f of projects.value) if (path.startsWith(`${f}/`) && (best === null || f.length > best.length)) best = f;
  return best;
}

let asked = 0;
export async function load(ctx: PageContext): Promise<void> {
  const n = ++asked;
  try {
    const r = await ctx.route(PROJECTS);
    if (n !== asked) return;
    projectCodes = r.codes;
    projectLibraries.value = r.libraries;
    const next = new Set(r.projects);
    if (next.size !== projects.value.size || [...next].some((p) => !projects.value.has(p))) {
      projects.value = next;
      ctx.files.marksChanged();
    }
  } catch {
    // Said where it matters: the dashboard, when shown, asks for itself.
  }
}

/** A project just made or unmade here, at once (the host's word follows). */
export function projectKnown(ctx: PageContext, folder: string, is: boolean): void {
  const next = new Set(projects.value);
  if (is) next.add(folder);
  else next.delete(folder);
  projects.value = next;
  ctx.files.marksChanged();
}

/**
 * A project's code made (step 2): a code named as its folder, at the codebook's top, its codes to be made under it; null
 * where Coding is not in use, or the code was not made (Coding said why).
 */
export async function makeProjectCode(ctx: PageContext, folder: string): Promise<string | null> {
  const codebook = ctx.service(CODEBOOK_SERVICE);
  if (!codebook) return null;
  await codebook.ready();
  const id = await codebook.add(folder.slice(folder.lastIndexOf('/') + 1));
  if (id) await setProjectCode(ctx, folder, id);
  return id;
}

/** A project's code set (null: none). */
export async function setProjectCode(ctx: PageContext, folder: string, code: string | null): Promise<void> {
  await ctx.route(PROJECT_CODE, { body: { folder, code } });
  projectCodes = code ? { ...projectCodes, [folder]: code } : Object.fromEntries(Object.entries(projectCodes).filter(([f]) => f !== folder));
}

/** A project's library set (0600; null: every library of the writer's), written into its file: known here at once. */
export async function setProjectLibrary(ctx: PageContext, folder: string, library: ProjectLibrary | null): Promise<void> {
  await ctx.route(PROJECT_LIBRARY, { body: { folder, library } });
  const next = { ...projectLibraries.value };
  if (library) next[folder] = library;
  else delete next[folder];
  projectLibraries.value = next;
}

/** Whether a route refused a new folder's name as taken (its RouteError's code). */
const taken = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 'conflict';

/** A folder made a project, with a code of its own where Coding is in use: shown as its dashboard at once. */
export async function makeProject(ctx: PageContext, folder: string, fresh = false): Promise<boolean> {
  try {
    await ctx.route(MAKE_PROJECT, { body: { folder, ...(fresh ? { new: true } : {}) } });
    await makeProjectCode(ctx, folder);
    projectKnown(ctx, folder, true);
    ctx.files.changed();
    if (!ctx.window.showFolder(folder, 'khaani:dashboard')) ctx.notify(S.made(folder.slice(folder.lastIndexOf('/') + 1)));
  } catch (e) {
    // A new one's name taken: said by whoever asked it, not here.
    if (fresh && taken(e)) return false;
    ctx.notify(ctx.explain(e).text, 'warn');
  }
  return true;
}

// ---------------------------------------------------------------------------
// Links to concept maps made codes (0589): notes brought in from Notion code a passage by a link to the concept map
// that explains the code. Coding asks, as it draws a document of a project, what each link stands for (`coding.links`):
// a link to one of the project's concept maps stands for the code it explains (its `code:`), or, where it names none,
// a code named as the map is titled; and the map is told the code once one is given for it.

interface MapKnown {
  folder: string;
  path: string;
  title: string;
  /** The code it explains, as written (an id, or a name), or null. */
  code: string | null;
}

/** The projects' concept maps, by id: read when first asked for, read again once anything changed (`mapsChanged`). */
let maps: Map<string, MapKnown> | null = null;
let mapsStale = true;
let mapsAsked = 0;
let mapsReading: Promise<void> | null = null;
const mapListeners = new Set<() => void>();

/** What is known of the concept maps may be out of date: read again when next asked for. */
export function mapsChanged(): void {
  mapsStale = true;
  if (mapListeners.size && maps) void readMaps(lastCtx);
}

let lastCtx: PageContext | null = null;

async function readMaps(ctx: PageContext | null): Promise<void> {
  if (!ctx || mapsReading) return;
  const n = ++mapsAsked;
  mapsStale = false;
  mapsReading = (async () => {
    try {
      const r = await ctx.route(MAPS);
      if (n !== mapsAsked) return;
      const next = new Map(r.maps.map((m) => [m.id, { folder: m.folder, path: m.path, title: m.title, code: m.code }]));
      const same = maps && maps.size === next.size && [...next].every(([id, m]) => {
        const was = maps!.get(id);
        return was && was.folder === m.folder && was.path === m.path && was.title === m.title && was.code === m.code;
      });
      maps = next;
      if (!same) for (const fn of [...mapListeners]) fn();
    } catch {
      // Not now: links stay links until it can say.
    } finally {
      mapsReading = null;
      if (mapsStale && n === mapsAsked) void readMaps(ctx);
    }
  })();
  await mapsReading;
}

/** Be told when what links to concept maps stand for may have changed. */
export function onMapsChange(fn: () => void): () => void {
  mapListeners.add(fn);
  return () => mapListeners.delete(fn);
}

/**
 * What a link in a project's document stands for (`coding.links`): for a link to one of the same project's concept
 * maps (by its id, not a heading in it), the code it explains, or one named as it is titled; null for any other link,
 * or one in no project.
 */
export function linkedCode(ctx: PageContext, path: string, href: string): CodeLink | null {
  const folder = projectOf(path);
  if (folder === null) return null;
  lastCtx = ctx;
  if (mapsStale) void readMaps(ctx);
  const target = documentLinkOf(href);
  const map = target && !target.anchor ? maps?.get(target.id) : undefined;
  if (!map || map.folder !== folder || map.path === path) return null;
  const codebook = ctx.service(CODEBOOK_SERVICE);
  const root = projectCodes[folder];
  const all = codebook?.codes() ?? [];
  const said = map.code ? (codebook?.resolve(map.code) ?? mapCode(map, root ? codesUnder(all, root) : all)) : null;
  return {
    label: map.title,
    code: said?.id ?? null,
    given(code) {
      // The map told the code it explains, where it names none yet (its own choice is never changed).
      if (said) return;
      map.code = code;
      void ctx.route(MAP_CODE, { body: { path: map.path, code } }).catch((e: unknown) => {
        map.code = null;
        ctx.notify(ctx.explain(e).text, 'warn');
      });
    },
  };
}

export function forget(): void {
  asked++;
  lastSeen.clear();
  lastWords.clear();
  projects.value = new Set();
  projectCodes = {};
  projectLibraries.value = {};
  mapsAsked++;
  maps = null;
  mapsStale = true;
  mapsReading = null;
}
