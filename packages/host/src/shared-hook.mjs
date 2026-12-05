// Node's resolve hook for what the host shares with components' host halves (docs/decisions/0196-components-from-
// elsewhere.md, step 6): each shared module (feature-kit's shared-modules.json), imported by its name from anywhere, is the host's
// own copy, at the address it was registered with. So a component built elsewhere, which leaves the contracts and
// ProseMirror out, is given the host's, as the page gives a client half the page's (its import map).
//
// Registered with module.register(): by host-shared.ts as the host from source first loads a component, or by the
// desktop app's and the server's entry before their bundle, which import them by name too. Plain JavaScript: it runs
// in Node's loader thread, as shipped.

/**
 * Each shared module's name, and its address; or `from:<address>`, a module it is found from (a host run from source
 * finds some through the contracts it takes them from).
 */
let shared = {};

export function initialize(data) {
  shared = data?.shared ?? {};
}

export async function resolve(specifier, context, next) {
  const url = shared[specifier];
  if (!url) return next(specifier, context);
  if (url.startsWith('from:')) return next(specifier, { ...context, parentURL: url.slice('from:'.length) });
  return { url, shortCircuit: true };
}
