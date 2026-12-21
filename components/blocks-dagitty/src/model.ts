// A causal diagram's model, as DAGitty's library has it (0475, 0784): what Kuraa reads and changes of it. DAGitty
// parses the block's text, writes it again, lays it out and works out what it implies; Kuraa draws it and changes it.
// Nothing here touches the page: it is the model alone, so that it can be tried without one.

/** A variable, as DAGitty has it. */
export interface Vertex {
  id: string;
  layout_pos_x?: number;
  layout_pos_y?: number;
}

/** A link between two variables: `directed` is its kind (DAGitty's `Graph.Edgetype`). */
export interface Edge {
  v1: Vertex;
  v2: Vertex;
  directed: number;
  /** A point its curve is bent toward, where the text gives one (`a -> b [pos="x,y"]`). */
  layout_pos_x?: number;
  layout_pos_y?: number;
}

/** A model, as DAGitty has it: the part of its `Graph` Kuraa uses. */
export interface Graph {
  getType(): string;
  getVertices(): Vertex[];
  getVertex(id: string): Vertex | undefined;
  addVertex(v: Vertex): void;
  deleteVertex(v: Vertex): void;
  renameVertex(from: string, to: string): void;
  getEdges(): Edge[];
  getEdge(from: string, to: string, kind: number): Edge | undefined;
  addEdge(from: string, to: string, kind: number): Edge | undefined;
  deleteEdge(from: string, to: string, kind: number): boolean;
  hasCompleteLayout(): boolean;
  getBoundingBox(): number[] | null;
  setBoundingBox(bb: number[]): void;
  toString(): string;
  [method: string]: unknown;
}

/** What DAGitty's script defines, as the page's globals. */
export interface DagittyLibrary {
  Graph: { Vertex: new (o: { id: string; layout_pos_x?: number; layout_pos_y?: number }) => Vertex; Edgetype: Record<string, number> };
  GraphParser: { parseDot(text: string): Graph };
  GraphLayouter: { Spring: new (g: Graph) => { layout(): void } };
  GraphAnalyzer: {
    listMsasTotalEffect(g: Graph): Vertex[][];
    listMsasDirectEffect(g: Graph): Vertex[][];
    directEffectEqualsTotalEffect(g: Graph): boolean;
    /** Each instrument, with what it is conditional on (empty: nothing); false for more than one exposure or outcome. */
    conditionalInstruments(g: Graph): [Vertex, Vertex[]][] | false;
    listBasisImplications(g: Graph): [string, string[], Vertex[][]][];
    containsCycle(g: Graph): string | false;
  };
  GraphTransformer: { activeBiasGraph(g: Graph): Graph; causalFlowGraph(g: Graph): Graph };
}

// --- Kinds of link -------------------------------------------------------------------------------------------------

/** DAGitty's kinds of link (`Graph.Edgetype`), fixed in its language. */
export const LINK = { undirected: 0, directed: 1, bidirected: 2, unspecified: 3, partDirected: 4, partUndirected: 5 } as const;

/** The kinds a link may be made, from its toolbar: one way, both ways (a common cause left out), no direction. */
export type LinkKind = 'directed' | 'bidirected' | 'undirected';

export const kindOf = (e: Edge): LinkKind | null =>
  e.directed === LINK.directed ? 'directed' : e.directed === LINK.bidirected ? 'bidirected' : e.directed === LINK.undirected ? 'undirected' : null;

/** Whether a kind reads the same either way round. */
const symmetric = (kind: number) => kind !== LINK.directed && kind !== LINK.partDirected && kind !== LINK.partUndirected;

/** A link's name, the same for as long as it joins the same two variables the same way. */
export function linkKey(e: { v1: { id: string }; v2: { id: string }; directed: number }): string {
  const [a, b] = symmetric(e.directed) && e.v2.id < e.v1.id ? [e.v2.id, e.v1.id] : [e.v1.id, e.v2.id];
  return `${e.directed}\u0001${a}\u0001${b}`;
}

/** Any link between two variables, either way round. */
export function linksBetween(g: Graph, a: string, b: string): Edge[] {
  return g.getEdges().filter((e) => (e.v1.id === a && e.v2.id === b) || (e.v1.id === b && e.v2.id === a));
}

// --- What a variable is ---------------------------------------------------------------------------------------------

/** What a variable may be marked as, one at a time, as in DAGitty. */
export type Role = 'exposure' | 'outcome' | 'adjusted' | 'latent' | 'selected';
export const ROLES: readonly Role[] = ['exposure', 'outcome', 'adjusted', 'latent', 'selected'];

/** DAGitty's name for each, in its methods (`isSource`, `addTarget`, `removeLatentNode`). */
const METHOD: Record<Role, string> = { exposure: 'Source', outcome: 'Target', adjusted: 'AdjustedNode', latent: 'LatentNode', selected: 'SelectedNode' };

const call = (g: Graph, name: string, v: Vertex): unknown => (g[name] as (v: Vertex) => unknown).call(g, v);

export function roleOf(g: Graph, v: Vertex): Role | null {
  for (const r of ROLES) if (call(g, `is${METHOD[r]}`, v)) return r;
  return null;
}

/** A variable marked as `role` (and nothing else, as DAGitty allows one), or as nothing. */
export function setRole(g: Graph, id: string, role: Role | null): void {
  const v = g.getVertex(id);
  if (!v) return;
  for (const r of ROLES) if (r !== role && call(g, `is${METHOD[r]}`, v)) call(g, `remove${METHOD[r]}`, v);
  if (role && !call(g, `is${METHOD[role]}`, v)) call(g, `add${METHOD[role]}`, v);
}

// --- Names ------------------------------------------------------------------------------------------------------------

/** Why a name cannot be a variable's (DAGitty writes it quoted where it has spaces), or null where it can. */
export function nameProblem(g: Graph, name: string, own?: string): 'empty' | 'taken' | 'quote' | null {
  const n = name.trim();
  if (!n) return 'empty';
  if (/["\n\r]/.test(n)) return 'quote';
  if (n !== own && g.getVertex(n)) return 'taken';
  return null;
}

/** A name no variable has yet: `base`, else `base 2`, `base 3`… */
export function freeName(g: Graph, base: string): string {
  if (!g.getVertex(base)) return base;
  for (let i = 2; ; i++) if (!g.getVertex(`${base} ${i}`)) return `${base} ${i}`;
}

// --- Changes ------------------------------------------------------------------------------------------------------------

export type Refusal = { refused: 'cycle'; cycle: string } | { refused: 'exists' };

/**
 * A link made from `from` to `to`, of a kind; refused where one is there already, or where a DAG would then have a
 * cycle (DAGitty's word for it, `a→b→a`, said back).
 */
export function link(lib: DagittyLibrary, g: Graph, from: string, to: string, kind: LinkKind = 'directed'): Refusal | null {
  if (from === to) return { refused: 'exists' };
  if (linksBetween(g, from, to).some((e) => e.directed === LINK[kind] && (symmetric(e.directed) || e.v1.id === from))) return { refused: 'exists' };
  g.addEdge(from, to, LINK[kind]);
  return acyclic(lib, g, () => g.deleteEdge(from, to, LINK[kind]));
}

/** A link made another kind, or turned round; refused, and left as it was, where a DAG would have a cycle. */
export function relink(lib: DagittyLibrary, g: Graph, e: Edge, kind: LinkKind, flip = false): Refusal | null {
  const [a, b] = flip ? [e.v2.id, e.v1.id] : [e.v1.id, e.v2.id];
  const was = { from: e.v1.id, to: e.v2.id, kind: e.directed, x: e.layout_pos_x, y: e.layout_pos_y };
  if (was.from === a && was.to === b && was.kind === LINK[kind]) return null;
  g.deleteEdge(was.from, was.to, was.kind);
  const made = g.addEdge(a, b, LINK[kind]);
  const back = () => {
    g.deleteEdge(a, b, LINK[kind]);
    const again = g.addEdge(was.from, was.to, was.kind);
    if (again && was.x !== undefined) Object.assign(again, { layout_pos_x: was.x, layout_pos_y: was.y });
  };
  if (made && was.x !== undefined) Object.assign(made, { layout_pos_x: was.x, layout_pos_y: was.y });
  return acyclic(lib, g, back);
}

function acyclic(lib: DagittyLibrary, g: Graph, undo: () => void): Refusal | null {
  if (g.getType() !== 'dag') return null;
  const cycle = lib.GraphAnalyzer.containsCycle(g);
  if (!cycle) return null;
  undo();
  return { refused: 'cycle', cycle: String(cycle).replace(/&rarr;/g, ' → ') };
}

/** The drawing's bounds, where the text keeps them (DAGitty's `bb`), made to hold every variable again. */
export function keepBounds(g: Graph): void {
  const bb = g.getBoundingBox();
  if (!bb) return;
  const vs = g.getVertices().filter((v) => typeof v.layout_pos_x === 'number' && typeof v.layout_pos_y === 'number');
  if (!vs.length) return;
  const xs = vs.map((v) => v.layout_pos_x!);
  const ys = vs.map((v) => v.layout_pos_y!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const m = Math.max(x1 - x0, y1 - y0, 1) * 0.15;
  g.setBoundingBox([round(x0 - m), round(y0 - m), round(x1 + m), round(y1 + m)]);
}

const round = (n: number) => Math.round(n * 1000) / 1000;

// --- What it implies --------------------------------------------------------------------------------------------------

/** What DAGitty works out of a model, as the drawing and its panel say it. */
export interface Analysis {
  exposures: string[];
  outcomes: string[];
  /** The variables marked adjusted. */
  adjusted: string[];
  /**
   * What to adjust for to estimate the exposures' total effect on the outcomes: no exposure or outcome marked
   * (`unset`), no set that would do (`impossible`), or the minimal sets (one of them empty: none is needed).
   */
  adjustment: 'unset' | 'impossible' | string[][];
  /**
   * What to adjust for to estimate the exposures' direct effect on the outcomes (not through what lies between): as
   * `adjustment`, or `same` where nothing lies between, so that it is the total effect.
   */
  direct: 'unset' | 'same' | 'impossible' | string[][];
  /**
   * The instruments for the exposure's effect on the outcome, each with what it is conditional on (empty: nothing);
   * `unset` unless one exposure and one outcome are marked.
   */
  instruments: 'unset' | { instrument: string; given: string[] }[];
  /** Links on a causal path from an exposure to an outcome, and on a biasing path left open (`linkKey`). */
  causal: Set<string>;
  biasing: Set<string>;
  /** What the model says should hold in data: `x ⊥ y | z…`. */
  implications: string[];
  /** Too large to work out as it is drawn. */
  tooLarge: boolean;
}

/** The most variables the analysis is worked out for as the model changes: beyond it, drawing comes first. */
export const ANALYSIS_MAX = 60;

export function analyse(lib: DagittyLibrary, g: Graph): Analysis {
  const ids = (vs: Vertex[]) => vs.map((v) => v.id);
  const marked = (role: Role) => g.getVertices().filter((v) => roleOf(g, v) === role).map((v) => v.id);
  const a: Analysis = {
    exposures: marked('exposure'),
    outcomes: marked('outcome'),
    adjusted: marked('adjusted'),
    adjustment: 'unset',
    direct: 'unset',
    instruments: 'unset',
    causal: new Set(),
    biasing: new Set(),
    implications: [],
    tooLarge: g.getVertices().length > ANALYSIS_MAX,
  };
  if (a.tooLarge) return a;
  const quietly = <T>(fn: () => T, or: T): T => {
    try {
      return fn();
    } catch {
      return or;
    }
  };
  if (a.exposures.length && a.outcomes.length) {
    const sets = quietly(() => lib.GraphAnalyzer.listMsasTotalEffect(g).map(ids), null);
    a.adjustment = sets === null ? 'unset' : sets.length ? sets : 'impossible';
    const direct = quietly(() => (lib.GraphAnalyzer.directEffectEqualsTotalEffect(g) ? 'same' : lib.GraphAnalyzer.listMsasDirectEffect(g).map(ids)), null);
    a.direct = direct === null ? 'unset' : direct === 'same' || direct.length ? direct : 'impossible';
    const ivs = quietly(() => lib.GraphAnalyzer.conditionalInstruments(g), false);
    if (ivs) a.instruments = ivs.map(([z, w]) => ({ instrument: z.id, given: ids(w) }));
    for (const e of quietly(() => lib.GraphTransformer.causalFlowGraph(g).getEdges(), [])) a.causal.add(linkKey(e));
    for (const e of quietly(() => lib.GraphTransformer.activeBiasGraph(g).getEdges(), [])) a.biasing.add(linkKey(e));
  }
  for (const [x, ys, zs] of quietly(() => lib.GraphAnalyzer.listBasisImplications(g), [])) {
    const given = zs[0]?.length ? ` | ${ids(zs[0]).join(', ')}` : '';
    for (const y of ys) a.implications.push(`${x} ⊥ ${y}${given}`);
  }
  return a;
}
