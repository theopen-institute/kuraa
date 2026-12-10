// The graph's settings (0572), yours (the feature's settings for you: wherever you are), kept for each workspace and
// each graph apart: what is shown (Filters), coloured (Groups), how it is drawn (Display) and laid out (Forces), and
// which of those sections are open. Read through what is kept now, so anything missing or wrong is the default. The
// local graph's (beside a document, in the inspector) are kept apart (`LOCAL`), the same in every workspace: the
// inspector is not told which workspace it is in.
import type { Json, PageContext } from '@kuraa-writer/page-kit';
import { GRAPH_GROUPS } from './contract.js';
import type { Around, ColourGroup, Filters } from './model.js';
import { DISPLAY, FORCES, type Display, type Forces } from './renderer.js';

export type Which = 'links' | 'codes';
export type Section = 'filters' | 'groups' | 'display' | 'forces';

export interface ViewSettings {
  filters: Filters;
  /** The local graph's: how far around the document it reaches. */
  around: Around;
  groups: ColourGroup[];
  /** The components whose colour groups (given at `graph.groups`, 0572 §1d) are switched off here, by their ids. */
  givenOff: string[];
  display: Display;
  forces: Forces;
  /** The sections open in the settings' box. */
  open: Section[];
  /** The settings' box shown. */
  shown: boolean;
}

const FILTERS: Record<Which, Filters> = {
  links: { search: '', orphans: true, attachments: false, existingOnly: false, codes: false, documents: true, tree: false, together: 'passage' },
  codes: { search: '', orphans: false, attachments: false, existingOnly: true, codes: true, documents: true, tree: true, together: 'passage' },
};

/** The local graph's: what the document links with (and its codes, if shown); its codes and the documents coded with them. */
const LOCAL_FILTERS: Record<Which, Partial<Filters>> = { links: {}, codes: { tree: false } };
const AROUND: Record<Which, Around> = {
  links: { depth: 1, incoming: true, outgoing: true, neighbours: false },
  codes: { depth: 2, incoming: true, outgoing: true, neighbours: false },
};

/** Where the local graph's settings are kept among yours, in place of a workspace's key. */
export const LOCAL = 'local';

export const defaults = (which: Which, local = false): ViewSettings => ({
  filters: { ...FILTERS[which], ...(local ? LOCAL_FILTERS[which] : {}) },
  around: { ...AROUND[which] },
  groups: [],
  givenOff: [],
  display: { ...DISPLAY },
  forces: { ...FORCES },
  open: ['filters'],
  shown: false,
});

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);

/** What is kept for one graph, read: each field as kept where it is one, else its default. */
export function readView(kept: unknown, which: Which, local = false): ViewSettings {
  const d = defaults(which, local);
  if (!isObject(kept)) return d;
  const f = isObject(kept.filters) ? kept.filters : {};
  const a = isObject(kept.around) ? kept.around : {};
  const di = isObject(kept.display) ? kept.display : {};
  const fo = isObject(kept.forces) ? kept.forces : {};
  return {
    filters: {
      search: typeof f.search === 'string' ? f.search : '',
      orphans: bool(f.orphans, d.filters.orphans),
      attachments: bool(f.attachments, d.filters.attachments),
      existingOnly: bool(f.existingOnly, d.filters.existingOnly),
      codes: bool(f.codes, d.filters.codes),
      documents: bool(f.documents, d.filters.documents),
      tree: bool(f.tree, d.filters.tree),
      together: f.together === 'document' ? 'document' : 'passage',
    },
    around: {
      depth: Math.round(num(a.depth, 1, 5, d.around.depth)),
      incoming: bool(a.incoming, d.around.incoming),
      outgoing: bool(a.outgoing, d.around.outgoing),
      neighbours: bool(a.neighbours, d.around.neighbours),
    },
    groups: Array.isArray(kept.groups)
      ? kept.groups.filter(isObject).map((g) => ({ query: typeof g.query === 'string' ? g.query : '', color: typeof g.color === 'string' && /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#8a7cf6' }))
      : [],
    givenOff: Array.isArray(kept.givenOff) ? kept.givenOff.filter((x): x is string => typeof x === 'string') : [],
    display: {
      arrows: bool(di.arrows, d.display.arrows),
      textFade: num(di.textFade, -3, 3, d.display.textFade),
      nodeSize: num(di.nodeSize, 0.2, 3, d.display.nodeSize),
      linkThickness: num(di.linkThickness, 0.2, 3, d.display.linkThickness),
    },
    forces: {
      center: num(fo.center, 0, 1, d.forces.center),
      repel: num(fo.repel, 0, 20, d.forces.repel),
      link: num(fo.link, 0, 1, d.forces.link),
      distance: num(fo.distance, 10, 300, d.forces.distance),
    },
    open: Array.isArray(kept.open) ? (kept.open.filter((s) => ['filters', 'groups', 'display', 'forces'].includes(s as string)) as Section[]) : d.open,
    shown: bool(kept.shown, d.shown),
  };
}

/** Colour groups a component gives (`graph.groups`), by the component's id. */
export interface Given {
  from: string;
  label: string;
  groups: readonly (ColourGroup & { label: string })[];
}

/** The colour groups components give here (`graph.groups`), each kept only where it says a query and a #rrggbb colour. */
export function givenGroups(page: Pick<PageContext, 'contributions'>): Given[] {
  return page.contributions(GRAPH_GROUPS).map(({ from, value }) => ({
    from,
    label: typeof value.label === 'string' ? value.label : from,
    groups: (Array.isArray(value.groups) ? value.groups : [])
      .filter((g) => isObject(g) && typeof g.query === 'string' && typeof g.color === 'string' && /^#[0-9a-f]{6}$/i.test(g.color))
      .map((g) => ({ query: g.query, color: g.color, label: typeof g.label === 'string' ? g.label : g.query })),
  }));
}

/** The groups a graph is coloured by: the person's own, then those given by components not switched off here. */
export const groupsInForce = (view: Pick<ViewSettings, 'groups' | 'givenOff'>, given: readonly Given[]): ColourGroup[] => [
  ...view.groups,
  ...given.filter((g) => !view.givenOff.includes(g.from)).flatMap((g) => g.groups),
];

/** The key a workspace's settings are kept by: its id, steady on all your devices (0379), else its name. */
export const workspaceKey = (id: string | undefined, name: string) => (id ? `id:${id}` : `name:${name}`);

/** Your settings with one graph's for one workspace replaced. */
export function withView(all: Record<string, Json>, workspace: string, which: Which, view: ViewSettings): Record<string, Json> {
  const ws = isObject(all[workspace]) ? (all[workspace] as Record<string, Json>) : {};
  return { ...all, [workspace]: { ...ws, [which]: view as unknown as Json } };
}

/** One graph's settings for one workspace (or the local graph's, `LOCAL`), as kept in yours. */
export function viewOf(all: Record<string, Json>, workspace: string, which: Which): ViewSettings {
  const ws = all[workspace];
  return readView(isObject(ws) ? ws[which] : undefined, which, workspace === LOCAL);
}

/** Which graph the local graph shows, as last chosen: its links, unless its codes. */
export function localWhich(all: Record<string, Json>): Which {
  const l = all[LOCAL];
  return isObject(l) && l.which === 'codes' ? 'codes' : 'links';
}

/** Your settings with the local graph's choice of graph replaced. */
export function withLocalWhich(all: Record<string, Json>, which: Which): Record<string, Json> {
  const l = isObject(all[LOCAL]) ? (all[LOCAL] as Record<string, Json>) : {};
  return { ...all, [LOCAL]: { ...l, which } };
}

/** A new group's colour: these in turn (as a colour input takes them: #rrggbb). */
export const GROUP_COLOURS = ['#8a7cf6', '#e0796b', '#4fae8b', '#d9a441', '#5b9bd5', '#d66fa7', '#8fa35a', '#b07d5b'];
