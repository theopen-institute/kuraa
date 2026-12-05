// A feature from a package, as someone outside the repository would write one (0196): plain JavaScript, no imports,
// its id its publisher's; its name and what it does its manifest's (0417 §4).
export default {
  id: 'acme.cloud',
  workspace: () => ({ routes: [{ method: 'GET', path: 'hello', handle: () => ({ body: { hello: 'from a package' } }) }] }),
};
