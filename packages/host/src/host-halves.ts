// How a component's host half is loaded (0196's step 6; 0364): one function, with the runtime's own way behind it.
//
// Under Node, Node's: the module imported by its address, the shared modules (feature-kit's shared-modules.json) given to it by the
// resolve hook (host-shared.ts), at an address of its own when loaded fresh (an author's quick loop, 0196 step 11).
// A runtime without that hook sets its own (Bare's: host-bare's host-halves.ts, a module loader given the host's
// copies by name). Either way a host half is given, by name, the host's copies of the shared modules; under Bare it is
// given nothing else by name but Node's modules, the table it reaches being explicit, which a narrower one could later
// replace (0358 §4: A, shaped for B).
import { pathToFileURL } from 'node:url';
import { shareWithComponents } from './host-shared.js';

/** A host half's module, by its file: its exports (a namespace, whose `default` is what it gives). */
export type HostHalfLoader = (file: string, fresh?: number) => Promise<{ default?: unknown }>;

const nodes: HostHalfLoader = async (file, fresh) => {
  // What it imports of the contracts and ProseMirror by name: the host's own.
  shareWithComponents();
  return (await import(`${pathToFileURL(file).href}${fresh ? `?fresh=${fresh}` : ''}`)) as { default?: unknown };
};

let loader: HostHalfLoader = nodes;
let runtime: 'node' | 'bare' = 'node';

/**
 * The runtime's way of loading host halves, where it is not Node's (host-bare, under Bare), and which runtime it is: a
 * component's manifest says where its host half runs (`runtimes`, 0403), and one not saying this runtime is not loaded.
 */
export function setHostHalfLoader(given: HostHalfLoader, under: 'node' | 'bare'): void {
  loader = given;
  runtime = under;
}

/** The runtime host halves are loaded under: Node's, unless one set its own. */
export const hostHalfRuntime = (): 'node' | 'bare' => runtime;

/** A component's host half, by its file (fresh: loaded again, as a module of its own). */
export function loadHostHalf(file: string, fresh?: number): Promise<{ default?: unknown }> {
  return loader(file, fresh);
}
