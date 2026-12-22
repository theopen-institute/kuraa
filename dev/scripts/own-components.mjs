// node dev/scripts/own-components.mjs [--check]: Kuraa's own components as the programs carry them, made from their
// manifests (0841) into core/own-components/made/, which git ignores: every component in components/ with code (a `host` or a
// `page` in its `kuraa` manifest), in its folder's order. `pnpm install` runs it (postinstall); with --check (lint), it
// says whether what is there is as the manifests make it now.
//
//   made/manifests.ts   each component's folder and manifest (its package.json's `kuraa`), as JSON
//   made/host-node.ts   the host halves that run under Node (the manifest's `host` module's default export)
//   made/host-bare.ts   those that run under Bare
//   made/formats.ts     the formats' host halves alone, for what needs Kuraa's formats and no other code (the tests)
//   made/page.ts        the page halves (the manifest's `page` module's default export)
//
// What they are (a format, a provider to a broker, and which) and their order (`after`) are @kuraa-writer/own-components'
// to read from them: no list is kept anywhere. What cannot be read so stops it here: an `after` naming none of them, or
// themselves through others; a `broker` that provides no point (1000 M5).
import console from 'node:console';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'core', 'own-components', 'made');
const HEAD = '// Made by dev/scripts/own-components.mjs from the manifests of Kuraa\'s own components (0841): not kept in git, made by\n// `pnpm install`. Change a manifest, not this.\n';

/** Every component of Kuraa's own with code, in its folder's order. */
function components() {
  return readdirSync(join(ROOT, 'components')).sort().flatMap((folder) => {
    const file = join(ROOT, 'components', folder, 'package.json');
    if (!existsSync(file)) return [];
    const manifest = JSON.parse(readFileSync(file, 'utf8')).kuraa;
    return manifest && (manifest.host || manifest.page) ? [{ folder, manifest }] : [];
  });
}

/** Why their order or their brokers cannot be read from their manifests (own-components' order.ts, manifest.ts), or null. */
function unread(all) {
  const after = new Map(all.map((c) => [c.manifest.id, c.manifest.after]));
  for (const { folder, manifest: m } of all) {
    if (m.broker !== undefined && (m.broker !== true || !Object.keys(m.provides ?? {}).length)) return `components/${folder}: its manifest's "broker" is true, of a component that provides a point`;
    if (m.after === undefined) continue;
    if (!after.has(m.after)) return `components/${folder}: its manifest comes "after" ${m.after}, which is no component of Kuraa's own with code`;
    const seen = new Set([m.id]);
    for (let at = m.after; at !== undefined; at = after.get(at)) {
      if (seen.has(at)) return `components/${folder}: its manifest comes "after" itself, through ${[...seen].join(', ')}`;
      seen.add(at);
    }
  }
  return null;
}

/** A module's path from made/, as TypeScript and every bundler here take it (`.js` for a `.ts`). */
const from = (folder, entry) => `../../../components/${folder}/${entry.replace(/^\.\//, '').replace(/\.ts$/, '.js')}`;
const name = (prefix, i) => `${prefix}${i}`;

function made() {
  const all = components();
  const wrong = unread(all);
  if (wrong) throw new Error(wrong);
  for (const c of all) if (c.manifest.host && !Array.isArray(c.manifest.runtimes)) throw new Error(`components/${c.folder}: its manifest has a host half but no "runtimes": say where it runs`);
  const runsOn = (rt) => all.filter((c) => c.manifest.host && c.manifest.runtimes.includes(rt));
  const hostModule = (list) => [
    HEAD,
    ...list.map((c, i) => `import ${name('h', i)} from '${from(c.folder, c.manifest.host)}';\n`),
    '\n/** Each host half: its component\'s folder, and its manifest\'s `host` module\'s default export. */\n',
    'export const hosts: readonly { readonly folder: string; readonly host: unknown }[] = [\n',
    ...list.map((c, i) => `  { folder: '${c.folder}', host: ${name('h', i)} },\n`),
    '];\n',
  ].join('');
  const pages = all.filter((c) => c.manifest.page);
  return {
    'manifests.ts': [
      HEAD,
      "import type { OwnManifest } from '../src/manifest.js';\n",
      ...all.map((c, i) => `import ${name('p', i)} from '../../../components/${c.folder}/package.json' with { type: 'json' };\n`),
      '\n/** Each component of Kuraa\'s own with code: its folder, and its manifest. */\n',
      'export const manifests: readonly { readonly folder: string; readonly manifest: OwnManifest }[] = [\n',
      // Its package's version beside its manifest (0944 §4): the version the program carries, which a newer one in the
      // catalogue takes the place of.
      ...all.map((c, i) => `  { folder: '${c.folder}', manifest: { ...${name('p', i)}.kuraa, version: ${name('p', i)}.version } },\n`),
      '];\n',
    ].join(''),
    'host-node.ts': hostModule(runsOn('node')),
    'host-bare.ts': hostModule(runsOn('bare')),
    'formats.ts': hostModule(runsOn('node').filter((c) => 'kuraa.format' in (c.manifest.requires ?? {}))),
    'page.ts': [
      HEAD,
      ...pages.map((c, i) => `import ${name('g', i)} from '${from(c.folder, c.manifest.page)}';\n`),
      '\n/** Each page half: its component\'s folder, and its manifest\'s `page` module\'s default export. */\n',
      'export const pages: readonly { readonly folder: string; readonly page: unknown }[] = [\n',
      ...pages.map((c, i) => `  { folder: '${c.folder}', page: ${name('g', i)} },\n`),
      '];\n',
    ].join(''),
  };
}

const files = made();
if (process.argv.includes('--check')) {
  const stale = Object.entries(files).filter(([f, text]) => !existsSync(join(OUT, f)) || readFileSync(join(OUT, f), 'utf8') !== text).map(([f]) => f);
  if (stale.length) {
    console.error(`own-components: ${stale.join(', ')} not as the manifests make them now: run pnpm install (or node dev/scripts/own-components.mjs)`);
    process.exit(1);
  }
} else {
  mkdirSync(OUT, { recursive: true });
  for (const [f, text] of Object.entries(files)) {
    const at = join(OUT, f);
    if (!existsSync(at) || readFileSync(at, 'utf8') !== text) writeFileSync(at, text);
  }
}
