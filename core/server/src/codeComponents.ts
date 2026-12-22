// What runs code on a server (an engine, an environment: a device's components) and the options whoever runs the server
// sets for it (1000 M1, settled by the owner on 2026-12-21): kept with its settings beside its own components'
// (settings.ts's `componentOptions`) by `kuraa server components engine-r images=…`, read by its hub as a device's owner's
// are read from the app's, and handed to each server device as it starts. What `--option` gives wins; a program's path
// (Podman's) is given there alone.
import { codeManifests } from '@kuraa-writer/own-components/node';
import { keptOptions, manifestSchema, type OptionValue } from '@kuraa-writer/host';
import { componentsKept } from './settings.js';

type Manifest = ReturnType<typeof manifestSchema.parse>;

/** Kuraa's components that run code and have options, each with its manifest. */
export function codeComponentsOf(): Manifest[] {
  return codeManifests.map((m) => manifestSchema.parse(m)).filter((m) => m.scope === 'device' && !!m.options);
}

/** The options kept for them, by component, a program's left out: as they are now. */
export function codeOptionsKept(data: string): Record<string, Record<string, OptionValue>> {
  const all = componentsKept(data).options;
  return Object.fromEntries(codeComponentsOf().filter((m) => all[m.id]).map((m) => [m.id, keptOptions(m.options, all[m.id]).kept as Record<string, OptionValue>]));
}
