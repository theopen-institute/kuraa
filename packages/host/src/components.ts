// Run components: engines (languages), environments (places processes run),
// tools (toolchains processes may use, downloaded on request: tools.ts),
// syncs (places the workspace keeps a copy: the online copy, decision 0059) and
// renderers (documents rendered with no environment: decision 0107) and
// reference sources (libraries people cite from: decision 0177) and
// devices (what people send documents to, by their own pairing: decision 0181) and
// format services (what the host does for a shown type beyond serving its bytes: 0219) and
// voice sources (what reads aloud, its words timed: 0254),
// separate components that meet only through @kuraa/run-kit. The host imports
// none: whoever starts it passes them (the command line, the desktop app and
// `pnpm dev` pass @kuraa/run-components, plus any named with --component). A component
// runs inside the host process with the host's rights, so only the operator
// names components, never a workspace or a person using the app.
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { acknowledgmentProblem, type Acknowledgment } from '@kuraa/kernel';
import { RUN_API_MINOR, RUN_API_VERSION, RUN_ID, RUN_KIND_OF, RUN_KINDS, type RunKind, type Engine, type Environment, type Device, type FormatService, type ReferenceSource, type Renderer, type RunComponent, type Sync, type Tool, type VoiceSource } from '@kuraa/run-kit';

export interface RunComponents {
  engines: Map<string, Engine>;
  environments: Map<string, Environment>;
  tools: Map<string, Tool>;
  syncs: Map<string, Sync>;
  renderers: Map<string, Renderer>;
  references: Map<string, ReferenceSource>;
  devices: Map<string, Device>;
  /** By the shown type each serves. */
  formats: Map<string, FormatService>;
  voices: Map<string, VoiceSource>;
  /** The open-source projects they rest on (0267), in the order they were loaded: one said by two, once. */
  acknowledgments: Acknowledgment[];
}

/** Whether a component's credential is declared as one (0298): what it is called, and how it is checked. */
const declares = (c: unknown): c is { label: string; check: unknown } => !!c && typeof (c as { label?: unknown }).label === 'string' && typeof (c as { check?: unknown }).check === 'function';

function check(component: unknown, from: string): RunComponent {
  const p = component as Partial<RunComponent> | null;
  if (!p || typeof p !== 'object' || typeof p.apiVersion !== 'number') throw new Error(`${from} is not a Kuraa run component: it should export one made with defineRunComponent().`);
  const speaks = `${RUN_API_VERSION}.${RUN_API_MINOR}`;
  if (p.apiVersion !== RUN_API_VERSION) throw new Error(`${from} was written for version ${p.apiVersion} of the run component API; this host speaks version ${speaks}.`);
  // A minor newer than this host's: written for what it does not have yet (0196).
  const minor = p.apiMinor ?? 0;
  if (typeof minor !== 'number' || !Number.isInteger(minor) || minor < 0) throw new Error(`${from}: its apiMinor is a whole number from 0.`);
  if (minor > RUN_API_MINOR) throw new Error(`${from} was written for version ${RUN_API_VERSION}.${minor} of the run component API; this host speaks version ${speaks}: it needs a newer Kuraa.`);
  // Each kind it brings, by that kind's own version (0326): a change to one kind refuses only what brings it.
  const brings = new Set<RunKind>();
  for (const [list, kind] of Object.entries(RUN_KIND_OF) as [keyof typeof RUN_KIND_OF, RunKind][]) {
    const items = (p as Record<string, unknown>)[list];
    if (Array.isArray(items) && items.length) brings.add(kind);
  }
  for (const kind of brings) {
    const host = RUN_KINDS[kind];
    const said = typeof p.kinds?.[kind] === 'string' ? /^(\d+)\.(\d+)$/.exec(p.kinds[kind]!) : null;
    if (!said) throw new Error(`${from} brings ${kind} but does not say which version of the run.${kind} API it was written for: build it again with defineRunComponent().`);
    const [major, kminor] = [Number(said[1]), Number(said[2])];
    if (major !== host.major || kminor > host.minor) {
      throw new Error(`${from} was written for version ${major}.${kminor} of the run.${kind} API; this host speaks version ${host.major}.${host.minor}${major === host.major ? ': it needs a newer Kuraa' : ''}.`);
    }
  }
  for (const e of p.engines ?? []) {
    // Its id names folders of its own (its files, what it keeps for every workspace).
    if (typeof e?.id !== 'string' || !RUN_ID.test(e.id)) throw new Error(`${from}: an engine needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (!Array.isArray(e.handles) || typeof e.open !== 'function') throw new Error(`${from}: the engine "${e.id}" needs handles and open().`);
  }
  for (const e of p.environments ?? []) {
    if (typeof e?.id !== 'string' || !RUN_ID.test(e.id)) throw new Error(`${from}: an environment needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof e.check !== 'function' || typeof e.start !== 'function') throw new Error(`${from}: the environment "${e.id}" needs check() and start().`);
    if (typeof e.sandboxed !== 'boolean') throw new Error(`${from}: the environment "${e.id}" must say whether it is sandboxed.`);
  }
  for (const t of p.tools ?? []) {
    // Its id and version name folders in the data folder.
    if (typeof t?.id !== 'string' || !RUN_ID.test(t.id)) throw new Error(`${from}: a tool needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof t.version !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,40}$/.test(t.version)) throw new Error(`${from}: the tool "${t.id}" needs a version of letters, digits, dots and dashes.`);
    if (!t.installer || typeof t.installer.install !== 'function' || typeof t.path !== 'function' || !t.inside?.startsWith('/')) throw new Error(`${from}: the tool "${t.id}" needs an installer, path() and the folder it is seen at inside.`);
    if (t.parts && !/^\.kuraa\/[A-Za-z0-9._-]+\.json$/.test(t.parts.record)) throw new Error(`${from}: the tool "${t.id}" must record its parts in a .json file in .kuraa/.`);
  }
  for (const s of p.syncs ?? []) {
    // Its id names it in the API's paths.
    if (typeof s?.id !== 'string' || !RUN_ID.test(s.id)) throw new Error(`${from}: a sync needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof s.label !== 'string' || typeof s.open !== 'function') throw new Error(`${from}: the sync "${s.id}" needs a label and open().`);
  }
  for (const r of p.renderers ?? []) {
    if (typeof r?.id !== 'string' || !RUN_ID.test(r.id)) throw new Error(`${from}: a renderer needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (!Array.isArray(r.extensions) || !Array.isArray(r.formats) || typeof r.render !== 'function' || typeof r.unavailable !== 'function') throw new Error(`${from}: the renderer "${r.id}" needs extensions, formats, unavailable() and render().`);
  }
  for (const r of p.references ?? []) {
    // Its id names it in the API's paths and its credential's file.
    if (typeof r?.id !== 'string' || !RUN_ID.test(r.id)) throw new Error(`${from}: a reference source needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof r.label !== 'string' || !declares(r.credential) || typeof r.open !== 'function') throw new Error(`${from}: the reference source "${r.id}" needs a label, its credential (a label and check()) and open().`);
  }
  for (const d of p.devices ?? []) {
    // Its id names it in the API's paths and its pairing's file.
    if (typeof d?.id !== 'string' || !RUN_ID.test(d.id)) throw new Error(`${from}: a device needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof d.label !== 'string' || !declares(d.credential) || typeof d.credential.reach !== 'string' || typeof d.open !== 'function') throw new Error(`${from}: the device "${d.id}" needs a label, its pairing (a label, what pairing reaches and check()) and open().`);
  }
  for (const f of p.formats ?? []) {
    // Its type names it in the API's paths.
    if (typeof f?.type !== 'string' || !RUN_ID.test(f.type)) throw new Error(`${from}: a format service needs the id of the shown type it serves, of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof f.label !== 'string' || typeof f.open !== 'function') throw new Error(`${from}: the format service for "${f.type}" needs a label and open().`);
  }
  for (const v of p.voices ?? []) {
    // Its id names it in the API's paths and the passages kept.
    if (typeof v?.id !== 'string' || !RUN_ID.test(v.id)) throw new Error(`${from}: a voice source needs an id of lower-case letters, digits and dashes (from elsewhere: its publisher's, a dot, and its own).`);
    if (typeof v.label !== 'string' || typeof v.version !== 'string' || typeof v.voices !== 'function' || typeof v.say !== 'function') throw new Error(`${from}: the voice source "${v.id}" needs a label, a version, voices() and say().`);
    if (v.credential !== undefined && !declares(v.credential)) throw new Error(`${from}: the voice source "${v.id}" declares a credential without a label and check().`);
  }
  for (const s of p.syncs ?? []) {
    if (s?.credential !== undefined && !declares(s.credential)) throw new Error(`${from}: the sync "${s.id}" declares a credential without a label and check().`);
  }
  if (p.acknowledges !== undefined && !Array.isArray(p.acknowledges)) throw new Error(`${from}: its acknowledges is a list.`);
  for (const a of p.acknowledges ?? []) {
    const why = acknowledgmentProblem(a);
    if (why) throw new Error(`${from}: ${why}.`);
  }
  return p as RunComponent;
}

/** Load a component by path (relative to the working folder) or package name. */
async function importComponent(spec: string): Promise<unknown> {
  let target: string;
  if (spec.startsWith('.') || isAbsolute(spec)) target = pathToFileURL(resolve(spec)).href;
  else {
    // A package installed where the host is run from, else wherever Node finds it.
    try {
      target = pathToFileURL(createRequire(join(process.cwd(), 'noop.js')).resolve(spec)).href;
    } catch {
      target = spec;
    }
  }
  try {
    const mod = (await import(target)) as { default?: unknown };
    return mod.default ?? mod;
  } catch (e) {
    throw new Error(`Could not load the run component ${spec}: ${(e as Error).message}`, { cause: e });
  }
}

/** Components given as modules already loaded, or as a path or package name to load. */
export async function loadRunComponents(components: (RunComponent | string)[] = []): Promise<RunComponents> {
  const out: RunComponents = { engines: new Map(), environments: new Map(), tools: new Map(), syncs: new Map(), renderers: new Map(), references: new Map(), devices: new Map(), formats: new Map(), voices: new Map(), acknowledgments: [] };
  for (const entry of components) {
    const from = typeof entry === 'string' ? entry : (entry as Partial<RunComponent>)?.name ?? 'a run component';
    const component = check(typeof entry === 'string' ? await importComponent(entry) : entry, from);
    for (const e of component.engines ?? []) {
      if (out.engines.has(e.id)) throw new Error(`Two run components define the engine "${e.id}" (the second is ${from}).`);
      out.engines.set(e.id, e);
    }
    for (const e of component.environments ?? []) {
      if (out.environments.has(e.id)) throw new Error(`Two run components define the environment "${e.id}" (the second is ${from}).`);
      out.environments.set(e.id, e);
    }
    for (const t of component.tools ?? []) {
      if (out.tools.has(t.id)) throw new Error(`Two run components define the tool "${t.id}" (the second is ${from}).`);
      out.tools.set(t.id, t);
    }
    for (const s of component.syncs ?? []) {
      if (out.syncs.has(s.id)) throw new Error(`Two run components define the sync "${s.id}" (the second is ${from}).`);
      out.syncs.set(s.id, s);
    }
    for (const r of component.renderers ?? []) {
      if (out.renderers.has(r.id)) throw new Error(`Two run components define the renderer "${r.id}" (the second is ${from}).`);
      out.renderers.set(r.id, r);
    }
    for (const r of component.references ?? []) {
      if (out.references.has(r.id)) throw new Error(`Two run components define the reference source "${r.id}" (the second is ${from}).`);
      out.references.set(r.id, r);
    }
    for (const d of component.devices ?? []) {
      if (out.devices.has(d.id)) throw new Error(`Two run components define the device "${d.id}" (the second is ${from}).`);
      out.devices.set(d.id, d);
    }
    for (const f of component.formats ?? []) {
      if (out.formats.has(f.type)) throw new Error(`Two run components serve the format "${f.type}" (the second is ${from}).`);
      out.formats.set(f.type, f);
    }
    for (const v of component.voices ?? []) {
      if (out.voices.has(v.id)) throw new Error(`Two run components define the voice source "${v.id}" (the second is ${from}).`);
      out.voices.set(v.id, v);
    }
    for (const a of component.acknowledges ?? []) if (!out.acknowledgments.some((b) => b.name === a.name)) out.acknowledgments.push(a);
  }
  return out;
}
