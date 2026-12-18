// What the host shares with components' host halves (docs/decisions/0196-components-from-elsewhere.md, step 6; the
// table of them, 0403): the contracts and ProseMirror's own, one copy each, the host's. A component built elsewhere imports them by name and
// is given them by Node's resolve hook (shared-hook.mjs), registered once, before the first component is loaded.
//
// The desktop app's and the server's entry register it before their bundle, with the copies they carry beside it
// (their builds: dev/scripts/host-shared.mjs). A host run from source (pnpm dev, the tests run in a process of their own)
// registers it here, with the copies it uses itself, found as it finds them.
import { register } from 'node:module';
import table from '@kuraa-writer/host/shared-modules.json' with { type: 'json' };

/** The modules shared with host halves, by name: the table's (the host's shared-modules.json, 0403) given to the host. */
export const HOST_SHARED: readonly string[] = (table.modules as { name: string; host?: boolean }[]).filter((m) => m.host).map((m) => m.name);

/** Set by whoever registers the hook (the shipped entry, or shareWithComponents), so that it is registered once. */
const REGISTERED = Symbol.for('kuraa.sharedModules');

/** Give components' host halves the host's own copies of the shared modules: once, before the first is loaded. */
export function shareWithComponents(): void {
  const g = globalThis as { [REGISTERED]?: boolean };
  if (g[REGISTERED]) return;
  g[REGISTERED] = true;
  const shared: { [name: string]: string } = {};
  // The host takes each itself (prosemirror-state too, since 0434: feature-kit, which brought it, no longer does); one
  // it does not is looked for through the feature contract.
  const contract = import.meta.resolve('@kuraa-writer/feature-kit');
  for (const name of HOST_SHARED) {
    try {
      shared[name] = import.meta.resolve(name);
    } catch {
      shared[name] = `from:${contract}`;
    }
  }
  register(new URL('./shared-hook.mjs', import.meta.url), { data: { shared } });
}
