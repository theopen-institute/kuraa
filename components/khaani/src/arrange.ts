// A project's documents kept in their kinds' folders (docs/decisions/0599-khaani-keeps-each-kind-in-its-folder.md): a
// document given a kind, or another, moved into that kind's folder in its project, as the file tree moves one; and a
// kind's folder renamed or moved inside the project, the project's file following it. Khaani's host part, for one
// workspace: told what changed (a document saved, files committed, moved, brought in or changed on disk), it looks
// again at those a quiet moment later, and at every project's documents as it starts and as a project's file changes.
import type { Serial, WorkspaceContext } from '@kuraa-writer/host-kit';
import { inFolders, SHAPES_SERVICE } from '@kuraa-writer/shapes/contract';
import { isKind, KIND, KIND_FIELD, kindFoldersMoved, placeFor, projectFileOf, projectFolder, readProject, withKindFolder, type Kind, type Project } from './method.js';

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** A name for a file moved into a folder: its own, or with -2, -3 … where one of that name is there (case aside). */
export function freeName(folder: string, name: string, files: readonly string[]): string {
  const prefix = folder ? `${folder}/` : '';
  const taken = new Set(files.filter((p) => p.toLowerCase().startsWith(prefix.toLowerCase()) && !p.slice(prefix.length).includes('/')).map((p) => nameOf(p).toLowerCase()));
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  let candidate = name;
  for (let n = 2; taken.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`;
  return `${prefix}${candidate}`;
}

/**
 * When it looks: `quietMs` after what it was told, so a burst of changes is looked at once; `firstMs` after it starts, at
 * every project. Its tests set them, and `on`: false while it is to move nothing (what it was told kept for when it is on).
 */
export const ARRANGING = { on: true, quietMs: 1500, firstMs: 4000 };

/** Keeps a workspace's projects' documents in their kinds' folders. `one`: the part's queue, so it never runs beside a route that writes. */
export function arrange(ctx: WorkspaceContext, one: Serial) {
  let everything = true;
  const asked = new Set<string>();
  // A move refused (a file this person may not change, say): not tried again until the document changes.
  const refused = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  function soon(ms = ARRANGING.quietMs) {
    if (closed || timer) return;
    timer = setTimeout(() => {
      timer = null;
      one(round).catch((e) => console.warn(`[khaani] arranging the projects’ documents: ${(e as Error).message}`));
    }, ms);
  }
  const look = (paths: readonly string[]) => {
    for (const p of paths) {
      if (projectFolder(p) !== null) everything = true;
      else {
        asked.add(p);
        refused.delete(p);
      }
    }
    soon();
  };
  const lookAll = () => {
    everything = true;
    soon();
  };

  async function projects(): Promise<Project[]> {
    const out: Project[] = [];
    for (const p of await ctx.list()) {
      const folder = projectFolder(p);
      if (folder === null) continue;
      const t = await ctx.read(p);
      if (t !== null) out.push(readProject(folder, t));
    }
    // The nearest first: a document in a project inside another is the inner one's.
    return out.sort((a, b) => b.folder.length - a.folder.length);
  }

  async function round() {
    if (!ARRANGING.on) return;
    const all = everything;
    everything = false;
    const paths = [...asked];
    asked.clear();
    const list = await projects();
    if (!list.length) return;
    let files = await ctx.list();
    const present = new Set(files);
    // Templates are set aside (0591 §3): a concept map saved as a template stays where it is.
    const aside = (await ctx.service(SHAPES_SERVICE)?.setAside?.().catch(() => null)) ?? [];
    const projectOf = (p: string) => list.find((x) => !x.folder || p.startsWith(`${x.folder}/`));
    const moves: { from: string; to: string; kind: Kind; folder: string }[] = [];
    for (const p of all ? files : paths.filter((x) => present.has(x))) {
      if (refused.has(p) || ctx.belongsTo(p) !== null || inFolders(p, aside)) continue;
      const project = projectOf(p);
      const type = project && ctx.typeOf(p);
      if (!project || !type?.header) continue;
      const text = (await ctx.live(p)) ?? (await ctx.read(p, { maxBytes: 4_000_000 }));
      const kind: unknown = text === null ? null : type.header.read(text)?.[KIND_FIELD];
      if (!isKind(kind)) continue;
      const folder = placeFor(project, p, kind);
      if (folder === null) continue;
      const to = freeName(folder, nameOf(p), files);
      moves.push({ from: p, to, kind, folder });
      files = [...files, to];
    }
    const [first] = moves;
    if (!first) return;
    // All in one commit (1149): putting a project in order is one step in History.
    const message = moves.length > 1 ? 'Keep documents in the folders of their kinds' : `Keep ${nameOf(first.from)} with the ${plural(first.kind)}, in ${first.folder || 'the top level'}`;
    const not = await ctx.renameAll(moves.map(({ from, to }) => ({ from, to })), { message });
    for (const { from, why } of not) {
      refused.add(from);
      console.warn(`[khaani] ${from} not moved: ${why}`);
    }
    if (not.length < moves.length) ctx.tell({ changed: true });
  }

  /** A folder renamed or moved: each project's kind folders that were it, or inside it, followed in its file. */
  async function follow(from: string, to: string) {
    for (const project of await projects()) {
      const now = kindFoldersMoved(project, from, to);
      const kinds = Object.keys(now) as Kind[];
      if (!kinds.length) continue;
      const file = projectFileOf(project.folder);
      const was = await ctx.read(file);
      if (was === null) continue;
      let text = was;
      try {
        for (const k of kinds) text = withKindFolder(text, k, now[k]!);
      } catch (e) {
        console.warn(`[khaani] ${file} not changed for ${to}: ${(e as Error).message}`);
        continue;
      }
      if (text !== was) await ctx.write(file, text);
    }
  }

  const stops = [
    ctx.on('save', ({ path }) => look([path])),
    ctx.on('commit', ({ paths }) => look(paths)),
    ctx.on('merge', ({ paths }) => look(paths)),
    ctx.on('disk', ({ paths, all }) => (all ? lookAll() : look(paths))),
    ctx.on('rename', ({ from, to, folder }) => {
      if (!folder) return look([to]);
      // The project's file first, so its documents, where they are now, are where it says they are kept.
      void one(() => follow(from, to)).catch((e) => console.warn(`[khaani] following ${from} to ${to}: ${(e as Error).message}`));
      lookAll();
    }),
  ];
  soon(ARRANGING.firstMs);

  return {
    /** Stop: nothing more looked at (a round under way finishes). */
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      stops.forEach((s) => s());
    },
  };
}

const plural = (k: Kind) => KIND[k].many.toLowerCase();
