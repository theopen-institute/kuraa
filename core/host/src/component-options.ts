// A component's options (1001 §4, 1000 M1): what its manifest's `options` says each may be (a JSON Schema of an object,
// each option a string, number, integer, boolean or list of strings). A server's own component's are set by whoever runs
// the server (`kuraa server components <id> <option>=<value>`, kept with its settings: core/server's settings.ts); a
// device's (an engine's, an environment's) by the device's owner (Settings › Components, kept with the hub's settings:
// settings.ts's `componentOptions`). Either way they may be given where it starts (`--option <id>.<option>=<value>`, the
// wake relay's --push-key …), which wins; where nothing says, its default. A secret is the path of a file holding it
// (`"secret": "file"`), read by the part: no setting holds the secret itself. A program run with the owner's rights
// (`"program": true`: Podman) is given only where Kuraa starts, never kept from a page (keptOptions).
import { statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { OPTION_LIST_MOST, ofOptionType, type OptionSchema, type OptionsSchema, type OptionValue } from './manifest-schema.js';

export type { OptionValue };

/** What is wrong with a value for an option, in words for whoever sets it, or null. */
export function optionProblem(name: string, p: OptionSchema, v: unknown): string | null {
  const is = p.type === 'array' ? 'a list of words' : p.type === 'integer' ? 'a whole number' : p.type === 'number' ? 'a number' : p.type === 'boolean' ? 'true or false' : p.secret ? 'the path of a file' : p.program ? 'a program, its name or its path' : 'words';
  if (!ofOptionType(p.type, v)) return Array.isArray(v) && p.type === 'array' ? `${name} is at most ${OPTION_LIST_MOST} words` : `${name} is ${is}, not ${JSON.stringify(v)}`;
  if (p.enum && !p.enum.includes(v as string | number)) return `${name} is one of ${p.enum.map((e) => JSON.stringify(e)).join(', ')}, not ${JSON.stringify(v)}`;
  if (typeof v === 'number') {
    if (p.minimum !== undefined && v < p.minimum) return `${name} is at least ${p.minimum}, not ${v}`;
    if (p.maximum !== undefined && v > p.maximum) return `${name} is at most ${p.maximum}, not ${v}`;
  }
  const words = (s: OptionSchema | NonNullable<OptionSchema['items']>, w: string, what: string): string | null => {
    if (s.minLength !== undefined && w.length < s.minLength) return `${what} is at least ${s.minLength} characters`;
    if (s.maxLength !== undefined && w.length > s.maxLength) return `${what} is at most ${s.maxLength} characters`;
    if (s.pattern !== undefined && !new RegExp(s.pattern, 'u').test(w)) return `${what} is not as it should be (${s.pattern})`;
    return null;
  };
  if (typeof v === 'string') {
    const why = words(p, v, name);
    if (why) return why;
    if (p.secret === 'file' && !isAbsolute(v)) return `${name} is the path of a file, from the top (/…), not ${JSON.stringify(v)}`;
  }
  if (Array.isArray(v) && p.items) {
    for (const w of v as string[]) {
      const why = words(p.items, w, `each of ${name}`);
      if (why) return `${why}: not ${JSON.stringify(w)}`;
    }
  }
  return null;
}

/** A component's options as its part is given them, what is missing of those it requires, and what was left out and why. */
export interface OptionsMade {
  options: FeatureSettings;
  /** Those it requires that nothing set. */
  missing: string[];
  /** What was set that is not one of its options, or not as it may be: left out, in words. */
  left: string[];
}

/**
 * A component's options from what is kept (`kept`, its settings') and given (`given`, its command line's, which wins), by
 * its manifest's schema: its defaults where neither says; what it does not take left out.
 */
export function optionsFor(schema: OptionsSchema | undefined, kept: FeatureSettings | undefined, given: FeatureSettings | undefined): OptionsMade {
  const options: FeatureSettings = {};
  const left: string[] = [];
  const props = schema?.properties ?? {};
  for (const [name, p] of Object.entries(props)) if (p.default !== undefined) options[name] = p.default;
  for (const set of [kept ?? {}, given ?? {}]) {
    for (const [name, v] of Object.entries(set)) {
      const p = props[name];
      const why = !p ? `${name} is not one of its options` : optionProblem(name, p, v);
      if (why) left.push(why);
      else options[name] = v;
    }
  }
  const missing = (schema?.required ?? []).filter((n) => options[n] === undefined);
  return { options, missing, left };
}

/**
 * What of a device's component's options kept in its settings it is given (1000 M1): all but a program's path, which is
 * the owner's to give where Kuraa starts alone (a page that may change settings must not choose what runs with their
 * rights), said in `left`.
 */
export function keptOptions(schema: OptionsSchema | undefined, kept: FeatureSettings | undefined): { kept: FeatureSettings; left: string[] } {
  const out: FeatureSettings = {};
  const left: string[] = [];
  for (const [name, v] of Object.entries(kept ?? {})) {
    if (schema?.properties[name]?.program) left.push(`${name} is given only where Kuraa starts (--option), not kept in its settings`);
    else out[name] = v;
  }
  return { kept: out, left };
}

/**
 * A value typed on the command line for an option (`<option>=<value>`), as its type reads it: a number, true or false, a
 * list's words (separated by commas), or the words; a secret's file's path from where the command runs. Thrown, saying
 * why, where it is not one the option takes.
 */
export function optionTyped(name: string, p: OptionSchema | undefined, text: string, cwd = process.cwd()): OptionValue {
  if (!p) throw new Error(`${name} is not one of its options`);
  const v: OptionValue = p.type === 'array' ? text.split(',').map((w) => w.trim()).filter(Boolean)
    : p.type === 'boolean' ? (text === 'true' ? true : text === 'false' ? false : text)
      : p.type === 'string' ? (p.secret === 'file' ? resolve(cwd, text) : text)
        : text.trim() === '' ? text : Number(text);
  const why = optionProblem(name, p, v);
  if (why) throw new Error(why);
  if (p.secret === 'file') {
    const s = (() => {
      try {
        return statSync(v as string);
        // eslint-disable-next-line kuraa/read-not-absent -- only to say there is no file there, as it is set: nothing kept is read
      } catch {
        return null;
      }
    })();
    if (!s?.isFile()) throw new Error(`${name}: there is no file at ${String(v)}`);
  }
  return v;
}

/** One `--option <component>.<option>=<value>` (1000 M1): whose, which, and the value as typed. Thrown where it is not one. */
export function optionAssignment(text: string): { component: string; option: string; value: string } {
  const m = /^([^=\s]+)\.([a-z][A-Za-z0-9]{0,39})=([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`--option takes <component>.<option>=<value> (engine-r.images=docker.io/rocker/r-ver:4.4.2), not "${text}"`);
  return { component: m[1]!, option: m[2]!, value: m[3]! };
}

/**
 * The options given where Kuraa starts (`--option`, repeatable), by component and option, each typed as its manifest
 * says: a list's given more than once gathered. `schemaOf` gives a component's manifest's options (undefined: it has
 * none, or there is no such component). Thrown, saying which, at the first that is not one it takes.
 */
export function givenOptions(assignments: readonly string[], schemaOf: (component: string) => OptionsSchema | undefined, cwd = process.cwd()): Record<string, FeatureSettings> {
  const out: Record<string, FeatureSettings> = {};
  for (const a of assignments) {
    const { component, option, value } = optionAssignment(a);
    const schema = schemaOf(component);
    if (!schema) throw new Error(`--option ${component}.${option}: ${component} is no component with options here`);
    let v: OptionValue;
    try {
      v = optionTyped(option, schema.properties[option], value, cwd);
    } catch (e) {
      throw new Error(`--option ${component}.${option}: ${(e as Error).message}`, { cause: e });
    }
    const set = (out[component] ??= {});
    const was = set[option];
    set[option] = Array.isArray(v) && Array.isArray(was) ? [...new Set([...(was as string[]), ...v])] : v;
  }
  return out;
}

/**
 * What each engine and environment is given (RunOptions.options, by its id: ComponentContext's `options` and
 * `environmentOptions`) of its component's options (1000 M1): those its owner set (`kept`, a program's left out), those
 * given where Kuraa starts (`given`) winning, its defaults where neither says; over what the host was given for it by
 * id (`base`: a test's). `owners` names the component each engine's and environment's id is from.
 */
export function runOptionsOf(o: {
  owners: ReadonlyMap<string, string>;
  schemaOf: (component: string) => OptionsSchema | undefined;
  kept?: Record<string, FeatureSettings>;
  given?: Record<string, FeatureSettings>;
  base?: Record<string, unknown>;
}): Record<string, unknown> {
  const out: Record<string, unknown> = { ...o.base };
  for (const [id, component] of o.owners) {
    const schema = o.schemaOf(component);
    if (!schema) continue;
    const made = optionsFor(schema, keptOptions(schema, o.kept?.[component]).kept, o.given?.[component]).options;
    const was = out[id];
    out[id] = { ...(was && typeof was === 'object' ? was : {}), ...made };
  }
  return out;
}

/**
 * The `--option`s given where Kuraa starts (1000 M1), with the older flags that say the same: --r-image <image> (once
 * for each) and --podman <program>.
 */
export function optionFlags(f: { option?: readonly string[]; rImage?: readonly string[]; podman?: string }): string[] {
  // TRANSITION(1000, until 0.39): --r-image and --podman read as --option engine-r.images=… and env-podman.podman=…
  return [...(f.option ?? []), ...(f.rImage ?? []).map((i) => `engine-r.images=${i}`), ...(f.podman ? [`env-podman.podman=${f.podman}`] : [])];
}
