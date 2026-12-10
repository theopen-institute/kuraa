// What the graph draws (0572), made from what the host says and the filters chosen: nodes and the links between them,
// for the graph of links (documents, the files they link to, and the codes they are coded with, where asked) and for
// the graph of codes (codes, and the documents coded with them; or codes alone, linked where they are used together).
// Nothing here draws: ./renderer.ts does.

/** What a node is: a document, a file a document links to, a path linked to with nothing there, or a code. */
export type NodeKind = 'document' | 'file' | 'missing' | 'code';

export interface GraphNode {
  /** Its key: a path, or `code:` and a code's id. */
  id: string;
  kind: NodeKind;
  label: string;
  /** The file it is (null for a code). */
  path: string | null;
  /** A code's own colour, from the codebook. */
  color: string | null;
  /** How much it is linked (its size): the other nodes it links with, or a code's codings. */
  weight: number;
  /** A document's header fields, as words (a search's or a group's `[khaani-type:observation]`); none for the rest. */
  fields?: Record<string, string[]>;
}

/** A link: from a document to what it links to (`link`), a document to a code (`coded`), a code to the one it is under (`broader`), or two codes used together (`together`). */
export interface GraphLink {
  source: string;
  target: string;
  kind: 'link' | 'coded' | 'broader' | 'together';
  /** How many times: codings of a code in a document, or times two codes are used together. */
  weight: number;
}

export interface Graph {
  nodes: GraphNode[];
  links: GraphLink[];
}

/** What the host says (./routes.ts: GRAPH). */
export interface Workspace {
  documents: { path: string; title: string | null; fields?: Record<string, string[]> }[];
  links: { from: string; to: string }[];
  files: string[];
}

/** What Coding says (`coding.codebook` 1.1): its codes in use, and every document coded. */
export interface Coding {
  codes: { id: string; label: string; broader?: string; color?: string }[];
  coded: { path: string; codings: { code: string; at: { from: number; to: number } | null; whole: boolean }[] }[];
}

/** What is shown: the filters of the settings' first section. */
export interface Filters {
  /** Words a node's name or path has (`path:` for its path alone); '' all. */
  search: string;
  /** Nodes linked with nothing. */
  orphans: boolean;
  /** The graph of links: files that are not documents (images, PDFs) that documents link to. */
  attachments: boolean;
  /** The graph of links: only what is there (not a path linked to with nothing there). */
  existingOnly: boolean;
  /** The graph of links: the codes each document is coded with, as nodes of their own. */
  codes: boolean;
  /** The graph of codes: the documents coded, as nodes (else codes alone, linked where used together). */
  documents: boolean;
  /** The graph of codes: each code linked to the one it is under. */
  tree: boolean;
  /** The graph of codes without documents: used together in one passage (overlapping), or in one document. */
  together: 'passage' | 'document';
}

/** What a folder view shows: a folder ('' all), or the files and folders chosen (a folder's ending in `/`). */
export interface Scope {
  folder: string;
  selection: string[] | null;
}

export const ALL: Scope = { folder: '', selection: null };

/** Whether a path is in what is shown. */
export function inScope(scope: Scope, path: string): boolean {
  if (scope.selection) return scope.selection.some((s) => (s.endsWith('/') ? path.startsWith(s) : path === s));
  return !scope.folder || path.startsWith(`${scope.folder}/`);
}

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
/** A file's name without its extension: how a document with no title is called. */
export const shownName = (p: string) => nameOf(p).replace(/\.[^.]+$/, '') || nameOf(p);
export const codeKey = (id: string) => `code:${id}`;

/** A document's field in brackets, as Obsidian searches properties: `[khaani-type]` (it has one), `[khaani-type:memo]` (one of its values has the words). */
const FIELD_TERM = /\[([^\]:]+)(?::([^\]]*))?\]/g;

/** Whether a node's fields answer `[name]` or `[name:words]`: the field by its name, case aside, and one of its values having the words. */
function hasField(fields: Record<string, string[]> | undefined, name: string, words: string | undefined): boolean {
  const n = name.trim().toLowerCase();
  const w = words?.trim().replace(/^"(.*)"$/, '$1').toLowerCase() ?? '';
  return Object.entries(fields ?? {}).some(([k, vs]) => k.toLowerCase() === n && vs.some((v) => v.toLowerCase().includes(w)));
}

/**
 * Whether a node answers a search: its name, or its path, has the words (`path:` its path alone), and its header has
 * each field in brackets (`[khaani-type:observation]`: a document's alone, as Obsidian's `[property:value]`); case aside.
 */
export function matches(node: Pick<GraphNode, 'label' | 'path' | 'fields'>, search: string): boolean {
  for (const [, name, words] of search.matchAll(FIELD_TERM)) if (!hasField(node.fields, name!, words)) return false;
  const s = search.replace(FIELD_TERM, ' ').trim().toLowerCase();
  if (!s) return true;
  if (s.startsWith('path:')) {
    const p = s.slice(5).trim();
    return !!node.path && node.path.toLowerCase().includes(p);
  }
  return node.label.toLowerCase().includes(s) || (!!node.path && node.path.toLowerCase().includes(s));
}

/** Searched, then without orphans where asked: each node's weight its links' other ends (a code's, its codings, where given). */
function finish(nodes: Map<string, GraphNode>, links: GraphLink[], filters: Filters, keep: (n: GraphNode, matched: Set<string>) => boolean): Graph {
  let shown = [...nodes.values()];
  if (filters.search.trim()) {
    const matched = new Set(shown.filter((n) => matches(n, filters.search)).map((n) => n.id));
    shown = shown.filter((n) => matched.has(n.id) || keep(n, matched));
  }
  const ids = new Set(shown.map((n) => n.id));
  let kept = links.filter((l) => ids.has(l.source) && ids.has(l.target));
  const neighbours = new Map<string, Set<string>>();
  for (const l of kept) {
    if (!neighbours.has(l.source)) neighbours.set(l.source, new Set());
    if (!neighbours.has(l.target)) neighbours.set(l.target, new Set());
    neighbours.get(l.source)!.add(l.target);
    neighbours.get(l.target)!.add(l.source);
  }
  if (!filters.orphans) {
    shown = shown.filter((n) => neighbours.has(n.id));
    const left = new Set(shown.map((n) => n.id));
    kept = kept.filter((l) => left.has(l.source) && left.has(l.target));
  }
  return { nodes: shown.map((n) => ({ ...n, weight: neighbours.get(n.id)?.size ?? 0 })), links: kept };
}

/** The graph of links: the documents shown, what they link to, and (where asked) the codes they are coded with. */
export function linksGraph(ws: Workspace, coding: Coding | null, filters: Filters, scope: Scope = ALL): Graph {
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const files = new Set(ws.files);
  const folders = new Set(ws.files.flatMap((f) => f.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
  const titles = new Map(ws.documents.map((d) => [d.path, d.title]));
  for (const d of ws.documents) {
    if (!inScope(scope, d.path)) continue;
    nodes.set(d.path, { id: d.path, kind: 'document', label: d.title?.trim() || shownName(d.path), path: d.path, color: null, weight: 0, fields: d.fields });
  }
  for (const l of ws.links) {
    if (!nodes.has(l.from)) continue;
    if (titles.has(l.to)) {
      if (nodes.has(l.to)) links.push({ source: l.from, target: l.to, kind: 'link', weight: 1 });
      continue;
    }
    const there = files.has(l.to);
    if (there ? !filters.attachments : filters.existingOnly) continue;
    // A folder linked to is no node: only a path with no file and no folder there is one missing.
    if (!there && folders.has(l.to)) continue;
    if (!nodes.has(l.to)) nodes.set(l.to, { id: l.to, kind: there ? 'file' : 'missing', label: there ? nameOf(l.to) : shownName(l.to), path: l.to, color: null, weight: 0 });
    links.push({ source: l.from, target: l.to, kind: 'link', weight: 1 });
  }
  if (filters.codes && coding) {
    const codes = new Map(coding.codes.map((c) => [c.id, c]));
    for (const d of coding.coded) {
      if (!nodes.has(d.path) || nodes.get(d.path)!.kind !== 'document') continue;
      for (const [id, n] of tally(d.codings)) {
        const c = codes.get(id);
        if (!c) continue;
        const key = codeKey(id);
        if (!nodes.has(key)) nodes.set(key, { id: key, kind: 'code', label: c.label, path: null, color: c.color ?? null, weight: 0 });
        links.push({ source: d.path, target: key, kind: 'coded', weight: n });
      }
    }
  }
  return finish(nodes, links, filters, () => false);
}

/** How many codings of each code. */
function tally(codings: readonly { code: string }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of codings) out.set(c.code, (out.get(c.code) ?? 0) + 1);
  return out;
}

/** Two codings used together: in one passage (their passages overlapping, or one of the document as a whole), or in one document. */
const together = (a: { at: { from: number; to: number } | null; whole: boolean }, b: typeof a, by: Filters['together']) =>
  by === 'document' || a.whole || b.whole || (!!a.at && !!b.at && a.at.from < b.at.to && b.at.from < a.at.to);

/**
 * The graph of codes: each code used in what is shown (every code, with orphans), and the documents coded with it, or,
 * without documents, codes linked where they are used together; each code linked to the one it is under, where asked.
 */
export function codesGraph(ws: Pick<Workspace, 'documents'>, coding: Coding, filters: Filters, scope: Scope = ALL): Graph {
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const codes = new Map(coding.codes.map((c) => [c.id, c]));
  const docs = new Map(ws.documents.map((d) => [d.path, d]));
  const used = new Map<string, number>();
  const pairs = new Map<string, number>();
  const addCode = (id: string) => {
    const c = codes.get(id)!;
    const key = codeKey(id);
    if (!nodes.has(key)) nodes.set(key, { id: key, kind: 'code', label: c.label, path: null, color: c.color ?? null, weight: 0 });
  };
  for (const d of coding.coded) {
    if (!inScope(scope, d.path)) continue;
    const codings = d.codings.filter((c) => codes.has(c.code));
    if (!codings.length) continue;
    for (const [id, n] of tally(codings)) {
      used.set(id, (used.get(id) ?? 0) + n);
      addCode(id);
      if (filters.documents) {
        if (!nodes.has(d.path)) nodes.set(d.path, { id: d.path, kind: 'document', label: docs.get(d.path)?.title?.trim() || shownName(d.path), path: d.path, color: null, weight: 0, fields: docs.get(d.path)?.fields });
        links.push({ source: d.path, target: codeKey(id), kind: 'coded', weight: n });
      }
    }
    if (filters.documents) continue;
    // Codes alone: each pair of different codes used together, once for each time in a passage, once a document by document.
    const seen = new Set<string>();
    for (let i = 0; i < codings.length; i++) {
      for (let j = i + 1; j < codings.length; j++) {
        const a = codings[i]!;
        const b = codings[j]!;
        if (a.code === b.code || !together(a, b, filters.together)) continue;
        const key = a.code < b.code ? `${a.code}\n${b.code}` : `${b.code}\n${a.code}`;
        if (filters.together === 'document' && seen.has(key)) continue;
        seen.add(key);
        pairs.set(key, (pairs.get(key) ?? 0) + 1);
      }
    }
  }
  for (const [key, n] of pairs) {
    const [a, b] = key.split('\n') as [string, string];
    links.push({ source: codeKey(a), target: codeKey(b), kind: 'together', weight: n });
  }
  // Every code, with orphans: those not used here too.
  if (filters.orphans) for (const id of codes.keys()) addCode(id);
  if (filters.tree) {
    // The codes above those shown, so the tree they are in is whole.
    for (const key of [...nodes.keys()]) {
      if (!key.startsWith('code:')) continue;
      const seen = new Set<string>();
      for (let c = codes.get(key.slice(5)); c?.broader && codes.has(c.broader) && !seen.has(c.broader); c = codes.get(c.broader)) {
        seen.add(c.broader);
        addCode(c.broader);
        links.push({ source: codeKey(c.id), target: codeKey(c.broader), kind: 'broader', weight: 1 });
      }
    }
  }
  // A search for a code keeps the documents coded with it; one for a document, its codes.
  const near = (n: GraphNode, matched: Set<string>) => links.some((l) => l.kind === 'coded' && ((l.source === n.id && matched.has(l.target)) || (l.target === n.id && matched.has(l.source))));
  const g = finish(nodes, uniqueLinks(links), filters, near);
  // A code's size is its codings (a code under others, used nowhere, its links).
  return { ...g, nodes: g.nodes.map((n) => (n.kind === 'code' && used.has(n.id.slice(5)) ? { ...n, weight: used.get(n.id.slice(5))! } : n)) };
}

/** Each link once (a code's way up met twice). */
function uniqueLinks(links: GraphLink[]): GraphLink[] {
  const seen = new Set<string>();
  return links.filter((l) => {
    const k = `${l.kind}\n${l.source}\n${l.target}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** A colour group (Obsidian's groups): the nodes a search finds, drawn in its colour. The first that finds a node colours it. */
export interface ColourGroup {
  query: string;
  color: string;
}

/** The colour a node is drawn in by the groups (null: none finds it). */
export function groupColour(groups: readonly ColourGroup[], node: Pick<GraphNode, 'label' | 'path'>): string | null {
  for (const g of groups) if (g.query.trim() && matches(node, g.query)) return g.color;
  return null;
}

/**
 * How far around a document the local graph reaches (Obsidian's local graph): what is linked with it, out to a depth,
 * by its links to others (outgoing) and theirs to it (incoming); and whether the links between what it reaches are drawn
 * too (neighbours), or only those it was reached by. A document's codes, and a code's way up, are reached either way.
 */
export interface Around {
  depth: number;
  incoming: boolean;
  outgoing: boolean;
  neighbours: boolean;
}

/**
 * The local graph: the part of a graph around one node (`centre`: alone where the graph has it not), to `around`'s
 * depth, searched (the centre always kept). Each node keeps its size in the whole graph.
 */
export function localGraph(g: Graph, centre: GraphNode, around: Around, search = ''): Graph {
  if (!g.nodes.some((n) => n.id === centre.id)) return { nodes: [centre], links: [] };
  const on = new Map<string, GraphLink[]>();
  for (const l of g.links) {
    for (const end of [l.source, l.target]) {
      if (!on.has(end)) on.set(end, []);
      on.get(end)!.push(l);
    }
  }
  // A link to another document is followed as it goes (out of a node, or into it); any other, either way.
  const follows = (l: GraphLink, from: string) => (l.kind !== 'link' ? true : l.source === from ? around.outgoing : around.incoming);
  const depth = new Map([[centre.id, 0]]);
  let frontier = [centre.id];
  for (let d = 1; d <= around.depth && frontier.length; d++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const l of on.get(id) ?? []) {
        const other = l.source === id ? l.target : l.source;
        if (other === id || depth.has(other) || !follows(l, id)) continue;
        depth.set(other, d);
        next.push(other);
      }
    }
    frontier = next;
  }
  const nodes = g.nodes.filter((n) => depth.has(n.id) && (n.id === centre.id || matches(n, search)));
  const kept = new Set(nodes.map((n) => n.id));
  const links = g.links.filter((l) => {
    if (!kept.has(l.source) || !kept.has(l.target)) return false;
    if (around.neighbours) return true;
    // Only the links it was reached by: from a node a step nearer, the way they are followed.
    const ds = depth.get(l.source)!;
    const dt = depth.get(l.target)!;
    return Math.abs(ds - dt) === 1 && follows(l, ds < dt ? l.source : l.target);
  });
  return { nodes, links };
}
