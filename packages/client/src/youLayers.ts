// A component's settings for you, set otherwise in a workspace or on this device (decision 0667): your default, and
// over it what differs in a place. A place keeps only the settings that differ from your default there; one taken
// away there (absent, where the component reads absent as its default) is kept as null, and read as absent. Which
// wins, setting by setting: this device's, then the open workspace's, then your default (as 0657 has it for on and
// off). Plain functions over plain values: you.ts keeps them.
import type { FeatureSettings, Json } from '@kuraa-writer/feature-kit';

/** What a place keeps of a component's settings: each that differs from your default there, null where taken away. */
export type Differences = { [key: string]: Json | null };

/** Where a component's settings for you are set: your default, one workspace (by its key, as 0657's), or this device. */
export type YouPlace = { kind: 'yours' } | { kind: 'in'; workspace: string } | { kind: 'here' };

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Your default with each place's differences over it, in turn (the later winning): null taking a setting away. */
export function layered(dflt: FeatureSettings, ...over: (Differences | undefined)[]): FeatureSettings {
  const out: FeatureSettings = { ...dflt };
  for (const d of over) {
    if (!d) continue;
    for (const [k, v] of Object.entries(d)) {
      if (v === null) delete out[k];
      else out[k] = v;
    }
  }
  return out;
}

/** What `values` set for a place differs from your default in: null for one your default has and it does not. None: null. */
export function differences(dflt: FeatureSettings, values: FeatureSettings | null): Differences | null {
  const v = values ?? {};
  const out: Differences = {};
  for (const k of new Set([...Object.keys(dflt), ...Object.keys(v)])) if (!same(v[k], dflt[k])) out[k] = v[k] ?? null;
  return Object.keys(out).length ? out : null;
}

/** A component's settings for you as kept: your default, the open workspace's differences, this device's. */
export interface Layers {
  dflt: FeatureSettings;
  workspace?: Differences | null;
  here?: Differences | null;
}

/**
 * A change a component made itself (`ctx.you.set`), given whole, kept where each setting it changes comes from: this
 * device's where it is set otherwise here, else the workspace's where it is there, else your default; so the change is
 * seen. A difference that comes to be your default is given up. Only what changes is returned.
 */
export function routed(l: Layers, next: FeatureSettings | null): { dflt?: FeatureSettings; workspace?: Differences | null; here?: Differences | null } {
  const now = layered(l.dflt, l.workspace ?? undefined, l.here ?? undefined);
  const n = next ?? {};
  const dflt: FeatureSettings = { ...l.dflt };
  const workspace: Differences = { ...l.workspace };
  const here: Differences = { ...l.here };
  const touched = { dflt: false, workspace: false, here: false };
  for (const k of new Set([...Object.keys(now), ...Object.keys(n)])) {
    if (same(n[k], now[k])) continue;
    const v = n[k] ?? null;
    const where = k in here ? 'here' : k in workspace ? 'workspace' : 'dflt';
    touched[where] = true;
    if (where === 'dflt') {
      if (v === null) delete dflt[k];
      else dflt[k] = v;
    } else {
      const d = where === 'here' ? here : workspace;
      if (same(v, dflt[k])) delete d[k];
      else d[k] = v;
    }
  }
  const out: ReturnType<typeof routed> = {};
  if (touched.dflt) out.dflt = dflt;
  if (touched.workspace) out.workspace = Object.keys(workspace).length ? workspace : null;
  if (touched.here) out.here = Object.keys(here).length ? here : null;
  return out;
}
