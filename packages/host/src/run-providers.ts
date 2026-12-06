// What runs code here (0427 §6): the engines (languages), environments (places processes run), tools (toolchains
// processes may use, downloaded on request: tools.ts) and renderers (documents rendered with no environment: 0107) that
// the features loaded contribute to the core's points for running code (`kuraa.run.engines`, `.environments`, `.tools`,
// `.renderers`). The core is their broker: it reads them here, checked, and calls them with the contexts it makes. Each
// is a device's feature (engine-r, env-podman, tool-tinytex, render-pandoc), on where it is loaded and on for the
// device: what may run code is the operator's, who says which features the host has (the programs that start it pass
// them, with --component for more) and turns running on.
import type { HostFeature } from '@kuraa-writer/host-kit';
import { CODE_POINTS, POINTS as RUN_POINTS, RUN_ID, type Engine, type Environment, type Renderer, type Tool } from '@kuraa-writer/run-kit';
import { contributionsAsNewest, servedBy } from '@kuraa-writer/feature-kit';
import { CORE_POINTS, manifestSchema } from './manifest-schema.js';

export interface RunProviders {
  engines: Map<string, Engine>;
  environments: Map<string, Environment>;
  tools: Map<string, Tool>;
  renderers: Map<string, Renderer>;
  /** The feature each engine, environment, tool and renderer is from, by `<what>:<id>` (`engine:r`), for Settings. */
  featureOf: Map<string, string>;
}

/** What each code point's contributions are kept in, by what one is called. */
const LIST = { engine: 'engines', environment: 'environments', tool: 'tools', renderer: 'renderers' } as const;

/** What is wrong with a contribution to one of the code points, by what it is called, or null. */
function shapeProblem(what: keyof typeof LIST, x: unknown): string | null {
  const v = x as Partial<Engine & Environment & Tool & Renderer> | null;
  // Its id names folders of its own (its files, what it keeps for every workspace) and the API's paths.
  if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !RUN_ID.test(v.id)) return `${/^[ae]/.test(what) ? 'an' : 'a'} ${what} needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own)`;
  switch (what) {
    case 'engine':
      return Array.isArray(v.handles) && typeof v.open === 'function' ? null : `the engine "${v.id}" needs handles and open()`;
    case 'environment':
      if (typeof v.check !== 'function' || typeof v.start !== 'function') return `the environment "${v.id}" needs check() and start()`;
      return typeof v.sandboxed === 'boolean' ? null : `the environment "${v.id}" must say whether it is sandboxed`;
    case 'tool': {
      // Its id and version name folders in the data folder.
      const t = v as Partial<Tool>;
      if (typeof t.version !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,40}$/.test(t.version)) return `the tool "${t.id}" needs a version of letters, digits, dots and dashes`;
      if (!t.installer || typeof t.installer.install !== 'function' || typeof t.path !== 'function' || !t.inside?.startsWith('/')) return `the tool "${t.id}" needs an installer, path() and the folder it is seen at inside`;
      return t.parts && !/^\.kuraa\/[A-Za-z0-9._-]+\.json$/.test(t.parts.record) ? `the tool "${t.id}" must record its parts in a .json file in .kuraa/` : null;
    }
    case 'renderer': {
      const r = v as Partial<Renderer>;
      return Array.isArray(r.extensions) && Array.isArray(r.formats) && typeof r.render === 'function' && typeof r.unavailable === 'function' ? null : `the renderer "${r.id}" needs extensions, formats, unavailable() and render()`;
    }
  }
}

/**
 * The engines, environments, tools and renderers the features given contribute (0427 §6), in the order the features
 * are listed: from each that `on` says is on for the device (all where it is not given), and only to a point its
 * manifest names (`requires` or `uses`) at a version this host serves, as a feature's contributions to any of the core's
 * points are taken (0403). A contribution of the wrong shape, or an id two contribute, stops the host, saying which.
 */
export function runProviders(features: readonly HostFeature[] = [], manifests: readonly unknown[] = [], o: { on?: (id: string) => boolean; log?: (m: string) => void } = {}): RunProviders {
  const out: RunProviders = { engines: new Map(), environments: new Map(), tools: new Map(), renderers: new Map(), featureOf: new Map() };
  // What each feature's manifest names, of the points it may contribute to.
  const named = new Map<string, Record<string, string>>();
  for (const m of manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (!parsed.success) continue;
    for (const id of parsed.data.brings?.features ?? []) named.set(id, { ...parsed.data.uses, ...parsed.data.requires });
  }
  for (const f of features) {
    if (o.on && !o.on(f.id)) continue;
    // One written for an older major still served, wrapped into the newest's contract (0434 §4).
    for (const c of contributionsAsNewest(CORE_POINTS, f.contributes)) {
      const code = CODE_POINTS.find((p) => p.point.id === c.point.id);
      if (!code || c.opened) continue;
      const offered = RUN_POINTS[code.point.id as keyof typeof RUN_POINTS];
      const asked = named.get(f.id)?.[code.point.id];
      if (c.point.version !== code.point.version || !asked || !servedBy(offered, CORE_POINTS.served[code.point.id], asked)) {
        o.log?.(`the feature ${f.id} contributes to ${code.point.id}, ${asked ? `at ${asked}, which this host does not serve (${offered})` : 'which its manifest does not name'}: passed over`);
        continue;
      }
      const why = shapeProblem(code.what, c.contribution);
      if (why) throw new Error(`The feature ${f.id}: ${why}.`);
      const value = c.contribution as Engine & Environment & Tool & Renderer;
      const list = out[LIST[code.what]] as Map<string, unknown>;
      const key = `${code.what}:${value.id}`;
      if (list.has(value.id)) throw new Error(`Two features contribute the ${code.what} "${value.id}" (the second is ${f.id}).`);
      list.set(value.id, value);
      out.featureOf.set(key, f.id);
    }
  }
  return out;
}
