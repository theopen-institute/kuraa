// Code from a folder on this computer, loaded under Bare by Bare's own module loader (bare-module), given by name only
// what it is handed (`builtins`): everything else it imports read from its own folder, through a protocol that reads
// files. For components' host halves (host-halves.ts, 0364) and espeak's runner (espeak-runner.ts, 0367): code that is
// not in the bundle, asking for modules by Node's names.
import * as Module from 'node:module';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** What of bare-module this uses (node:module, as Bare maps it). */
interface BareModule {
  Protocol: new (methods: {
    resolve(url: URL): URL;
    exists(url: URL): boolean;
    read(url: URL): Buffer | null;
  }) => object;
  Loader: new (options: { protocol: object; builtins: object }) => FolderLoader;
}

/** A loader of files from a folder: a module and what it imports, once each. */
export interface FolderLoader {
  import(entry: URL): Promise<{ default?: unknown }>;
}

/** Whether this runs under Bare, where Node's module is bare-module. */
export const underBare = (): boolean => typeof (globalThis as { Bare?: unknown }).Bare !== 'undefined';

const isFile = (url: URL): boolean => {
  try {
    return url.protocol === 'file:' && statSync(fileURLToPath(url)).isFile();
  } catch {
    return false;
  }
};

let shared: object | null = null;

/** Files read as they are; where `esm` (a folder) has no package.json, one saying its .js files are modules. */
function protocol(esm?: string): object {
  const M = Module as unknown as BareModule;
  const marked = esm ? pathToFileURL(join(esm, 'package.json')).href : null;
  const made = () => new M.Protocol({
    // By its real path: a package reached through a link (pnpm's) is one module, wherever it is reached from.
    resolve: (url) => {
      if (url.protocol !== 'file:' || url.href === marked) return url;
      try {
        return pathToFileURL(realpathSync(fileURLToPath(url)));
      } catch {
        return url;
      }
    },
    exists: (url) => isFile(url) || url.href === marked,
    read: (url) => (isFile(url) ? readFileSync(fileURLToPath(url)) : url.href === marked ? Buffer.from('{"type":"module"}') : null),
  });
  return esm ? made() : (shared ??= made());
}

/**
 * A loader of files, under Bare, each module asking for one of `builtins` (by name) given it. `esm`: a folder whose .js
 * files are modules though it says not (no package.json: Node tells them by their syntax, Bare does not).
 */
export function bareLoader(builtins: object, esm?: string): FolderLoader {
  const M = Module as unknown as BareModule;
  return new M.Loader({ protocol: protocol(esm), builtins });
}
