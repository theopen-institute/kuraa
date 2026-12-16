// Where the repository's packages of code are, for the tools that go through all of them (0839): Kuraa's own in
// packages/, and in fixtures/ a component as from elsewhere, the example authors copy (feature-example), held to every
// rule Kuraa's own are. A folder in fixtures/ without a package.json is a fixture of another kind (the corpus, a
// platform's ids), not a package. The apps (apps/) and the templates (templates/) are not among them.
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const PACKAGE_FOLDERS = ['packages', 'fixtures'];

const ROOT = resolve(import.meta.dirname, '..');

/** Each package: its folder's name, where it is from the repository's root (`packages/host`), and its whole path. */
export function workspacePackages(root = ROOT) {
  return PACKAGE_FOLDERS.flatMap((top) => {
    if (!existsSync(join(root, top))) return [];
    return readdirSync(join(root, top), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(root, top, d.name, 'package.json')))
      .map((d) => ({ name: d.name, at: `${top}/${d.name}`, dir: join(root, top, d.name) }));
  });
}
