// What the host shares with components' host halves (docs/decisions/0196-components-from-elsewhere.md, step 6): the
// contracts and ProseMirror's own, one copy each, the host's. A component built elsewhere imports them by name and
// is given them by Node's resolve hook (shared-hook.mjs), registered once, before the first component is loaded.
//
// The desktop app's and the server's entry register it before their bundle, with the copies they carry beside it
// (their builds: scripts/host-shared.mjs). A host run from source (pnpm dev, the tests run in a process of their own)
// registers it here, with the copies it uses itself, found as it finds them.
import { register } from 'node:module';
import list from './shared-modules.json' with { type: 'json' };

/** The modules shared, by name. */
export const HOST_SHARED: readonly string[] = list.modules;

/** Set by whoever registers the hook (the shipped entry, or shareWithComponents), so that it is registered once. */
const REGISTERED = Symbol.for('kuraa.sharedModules');

/** Give components' host halves the host's own copies of the shared modules: once, before the first is loaded. */
export function shareWithComponents(): void {
  const g = globalThis as { [REGISTERED]?: boolean };
  if (g[REGISTERED]) return;
  g[REGISTERED] = true;
  const shared: { [name: string]: string } = {};
  // What the host does not take itself (editor-kit, prosemirror-state) it has through the feature contract: found from there.
  const contract = import.meta.resolve('@kuraa/feature-kit');
  for (const name of HOST_SHARED) {
    try {
      shared[name] = import.meta.resolve(name);
    } catch {
      shared[name] = `from:${contract}`;
    }
  }
  register(new URL('./shared-hook.mjs', import.meta.url), { data: { shared } });
}
