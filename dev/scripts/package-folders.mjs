// Where the repository's packages of code are, for the tools that go through all of them (0839, 0844): Kuraa's own by
// what each is, in core/ (what runs Kuraa: the kernel, the host, the page, the sessions, the server), contracts/ (what a
// component is written against: the kits, the shared lines and look), components/ (every one with a manifest: the
// features, the formats, the providers, the language pack) and tools/ (what a component's author starts from, builds
// and tests with: the template, the test kit); the signer in core/, a Rust program, is no package of these (no
// package.json); and in dev/tests/fixtures/ (0884) a component as from elsewhere, the example authors copy (feature-example), held to every rule
// Kuraa's own are. A folder in dev/tests/fixtures/ without a package.json is a fixture of another kind (the corpus, a platform's
// ids), not a package. The apps (apps/) are not among them; Kuraa's own components as the programs carry them (own-components, 0841) are in core/.
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Kuraa's own, by what each is (0844). */
export const OWN_FOLDERS = ['core', 'contracts', 'components', 'dev/tools'];

export const PACKAGE_FOLDERS = [...OWN_FOLDERS, 'dev/tests/fixtures'];

const ROOT = resolve(import.meta.dirname, '../..');

/** Each package: its folder's name, where it is from the repository's root (`core/host`), and its whole path. */
export function workspacePackages(root = ROOT) {
  return PACKAGE_FOLDERS.flatMap((top) => {
    if (!existsSync(join(root, top))) return [];
    return readdirSync(join(root, top), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(root, top, d.name, 'package.json')))
      .map((d) => ({ name: d.name, at: `${top}/${d.name}`, dir: join(root, top, d.name) }));
  });
}

/** A package's folder by its name (`host`, `@kuraa-writer/host`): in whichever of the folders it is. */
export function packageDir(name, root = ROOT) {
  const folder = name.replace(/^@kuraa-writer\//, '');
  const top = PACKAGE_FOLDERS.find((t) => existsSync(join(root, t, folder, 'package.json')));
  if (!top) throw new Error(`no package ${folder} in ${PACKAGE_FOLDERS.join(', ')}`);
  return join(root, top, folder);
}
