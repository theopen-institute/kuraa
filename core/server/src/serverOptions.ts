// A server component's options (1001 §4): what its manifest's `options` says each may be (a JSON Schema of an object,
// each option a string, number, integer or boolean), set by whoever runs the server (`kuraa server components <id>
// <option>=<value>`, kept with its settings, settings.ts) or given on its command line for one of Kuraa's own (the wake
// relay's --push-key …), which wins; where neither says, its default. A secret is the path of a file holding it
// (`"secret": "file"`), read by the part: no setting holds the secret itself.
import { statSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import { ofOptionType, type OptionSchema, type OptionsSchema } from '@kuraa-writer/host';

/** What a value set for an option may be: a string, a number or true or false. */
export type OptionValue = string | number | boolean;

/** What is wrong with a value for an option, in words for whoever runs the server, or null. */
export function optionProblem(name: string, p: OptionSchema, v: unknown): string | null {
  const is = p.type === 'integer' ? 'a whole number' : p.type === 'number' ? 'a number' : p.type === 'boolean' ? 'true or false' : p.secret ? 'the path of a file' : 'words';
  if (!ofOptionType(p.type, v)) return `${name} is ${is}, not ${JSON.stringify(v)}`;
  if (p.enum && !p.enum.includes(v as string | number)) return `${name} is one of ${p.enum.map((e) => JSON.stringify(e)).join(', ')}, not ${JSON.stringify(v)}`;
  if (typeof v === 'number') {
    if (p.minimum !== undefined && v < p.minimum) return `${name} is at least ${p.minimum}, not ${v}`;
    if (p.maximum !== undefined && v > p.maximum) return `${name} is at most ${p.maximum}, not ${v}`;
  }
  if (typeof v === 'string') {
    if (p.minLength !== undefined && v.length < p.minLength) return `${name} is at least ${p.minLength} characters`;
    if (p.maxLength !== undefined && v.length > p.maxLength) return `${name} is at most ${p.maxLength} characters`;
    if (p.pattern !== undefined && !new RegExp(p.pattern, 'u').test(v)) return `${name} is not as it should be (${p.pattern})`;
    if (p.secret === 'file' && !isAbsolute(v)) return `${name} is the path of a file, from the top (/…), not ${JSON.stringify(v)}`;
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
 * A value typed on the command line for an option (`<option>=<value>`), as its type reads it: a number, true or false, or
 * the words; a secret's file's path from where the command runs. Thrown, saying why, where it is not one the option takes.
 */
export function optionTyped(name: string, p: OptionSchema | undefined, text: string, cwd = process.cwd()): OptionValue {
  if (!p) throw new Error(`${name} is not one of its options`);
  const v: OptionValue = p.type === 'boolean' ? (text === 'true' ? true : text === 'false' ? false : text) : p.type === 'string' ? (p.secret === 'file' ? resolve(cwd, text) : text) : text.trim() === '' ? text : Number(text);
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
