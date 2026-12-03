// rmapi-js's core, loaded once (decision 0277): its calls run a Rust core compiled
// to WebAssembly, which nothing of it does without. The component takes the library
// as `rmapi-js/lazy` and loads the core itself, from a file it knows where to find:
// beside the host's bundle (`assets/rmapi/`, which the desktop app's and the
// server's builds copy there, as the comments' font is), else the package's own
// (`rmapi-js/wasm`), where the component runs from its source. The package's own
// loader looks for the file by a path relative to itself, which a bundle does not
// keep.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { init } from 'rmapi-js/lazy';

/** The core's file, as the builds copy it beside the bundle (`assets/rmapi/`). */
export const CORE_FILE = 'rmapi_wasm_bg.wasm';

let loaded: Promise<void> | null = null;

/** Where the core's file is: beside the bundle, or the package's own. */
export function corePath(): string {
  for (const rel of [`../assets/rmapi/${CORE_FILE}`, `./assets/rmapi/${CORE_FILE}`]) {
    const path = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(path)) return path;
  }
  return createRequire(import.meta.url).resolve('rmapi-js/wasm');
}

/** The core, loaded (once; a load that failed is tried again next time). */
export function loadCore(): Promise<void> {
  loaded ??= readFile(corePath()).then((bytes) => init(bytes)).catch((e: unknown) => {
    loaded = null;
    throw new Error(`The reMarkable component could not load its library’s core: ${(e as Error).message}`, { cause: e });
  });
  return loaded;
}
