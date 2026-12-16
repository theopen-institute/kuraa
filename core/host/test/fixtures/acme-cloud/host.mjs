// A feature from a package, as someone outside the repository would write one (0196): plain JavaScript, no imports,
// its id its publisher's; its name and what it does its manifest's (0417 §4). Its route as `route(defineRoute(…), …)`
// makes one (0417 §8), its reply's schema a Standard Schema of its own.
const anything = { '~standard': { version: 1, vendor: 'acme', validate: (value) => ({ value }) } };

export default {
  id: 'acme.cloud',
  workspace: () => ({ routes: [{ def: { method: 'GET', path: 'hello', reply: anything }, handle: () => ({ hello: 'from a package' }) }] }),
};
