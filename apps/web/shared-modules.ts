// What the page shares with components' client halves (docs/decisions/0196-components-from-elsewhere.md, step 6; the
// table of them, core/host/shared-modules.json, 0403, 0434):
// one copy of each module whose copies must be the same (ProseMirror's, whose nodes and plugin keys are compared by
// identity; Yjs, which breaks with two; Vue, whose components and reactivity are one runtime's), the contracts, and
// the look (feature-ui), and the PDF viewer (format-pdf's, 0334). A component built elsewhere leaves them out and imports them by name; the page says where
// each is in an import map, as the app's own code imports them too.
//
// In a build only (the dev server serves modules as it finds them, where components are not loaded):
// - the app's build leaves each out, importing it by name;
// - a second build makes each its own module, in shared/ (each leaving the others out, so each is in one only);
// - each page gets the import map, first in its head, and the hash of the map in its policy's script-src, since
//   only the app's own scripts run (an inline map is a script).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { build, normalizePath, type Plugin } from 'vite';
import { packageDir } from '../../dev/scripts/package-folders.mjs';

/** The table of what is shared (0403): the host's (0434), every list of them made from it. */
const TABLE = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../core/host/shared-modules.json'), 'utf8')) as { modules: { name: string; page?: boolean }[] };

/** The modules shared, by the name a component imports each by; `default` where it has a default export (a Vue component's file). */
export const SHARED: { name: string; default?: true }[] = TABLE.modules.filter((m) => m.page).map((m) => (m.name.endsWith('.vue') ? { name: m.name, default: true } : { name: m.name }));
const NAMES = new Set(SHARED.map((s) => s.name));

/** A shared module's file in shared/: its name made a file's ('@kuraa-writer/page-kit' → kuraa__page-kit.js). */
export const fileOf = (name: string) => `${name.replace(/^@/, '').replace(/[/.]/g, '__')}.js`;

/**
 * The import map: each shared module's file, relative to the page (built with `base: './'`), with `?v=` and its content's
 * hash once built (`versions`). Their names are fixed, which components' builds rely on, so a copy a cache kept of an
 * older release's would be taken with a newer page and its modules, and the page stay empty (a name one of them imports
 * not found, as a server device behind a proxy showed after an update): by the hash, a changed file is asked for anew.
 */
export const importMap = (versions: Record<string, string> = {}) =>
  JSON.stringify({ imports: Object.fromEntries(SHARED.map((s) => [s.name, `./shared/${fileOf(s.name)}${versions[s.name] ? `?v=${versions[s.name]}` : ''}`])) });

/** The shared modules' styles, linked by each page; `?v=` as the modules'. */
const cssHref = (version?: string) => `./shared/shared.css${version ? `?v=${version}` : ''}`;

/** A file's content's hash, short: what changes its URL. */
const versionOf = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12);

const mapHash = (map: string) => `'sha256-${createHash('sha256').update(map).digest('base64')}'`;

/**
 * The source files that are themselves shared modules: imported from within their package, still the shared one. By
 * their paths as the build gives them (with `/`, on Windows too).
 */
function entryFiles(root: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const { name } of SHARED) {
    // Kuraa's own: its package's folder, and the file its `exports` give for the subpath.
    const at = /^@kuraa-writer\/([^/]+)(?:\/(.+))?$/.exec(name);
    if (!at) continue;
    const dir = packageDir(at[1]!, resolve(root, '../..'));
    const exports = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { exports?: Record<string, unknown> }).exports ?? {};
    const file = exports[at[2] ? `./${at[2]}` : '.'];
    if (typeof file !== 'string') throw new Error(`${name} is shared, but its package exports no such module`);
    out.set(normalizePath(resolve(dir, file)), name);
  }
  return out;
}

/** A shared module's entry, by its name: a module of the build's own, no file (`\0`: no other plugin takes it). */
const ENTRY = '\0kuraa-shared:';

/**
 * The shared modules, each built as its own module, every other shared one left out. Each is an entry of its own (a
 * module that exports all of it), its one import found from a package of the app's that depends on it. The entries are
 * named, not files: a file's path, as the build gives it, is not as it was written on Windows (`/` for `\`, and a
 * folder's long name for its short one: RUNNER~1), so an entry looked up by it was not found there, and each shared
 * module was built as only its own import, which the import map gives back to itself: an empty page.
 */
/**
 * A module of a package of this repository's, by its name, from the package's own exports: a component's contract
 * (`@kuraa-writer/coding/contract`), which no package the app depends on names (0841: Kuraa's own components are
 * reached by their manifests' modules, not by name).
 */
function ownExport(repository: string, id: string): string | undefined {
  const named = /^@kuraa-writer\/([^/]+)(?:\/(.+))?$/.exec(id);
  const dir = named && (() => { try { return packageDir(named[1]!, repository); } catch { return null; } })();
  const file = dir && join(dir, 'package.json');
  if (!named || !dir || !file || !existsSync(file)) return undefined;
  const to = (JSON.parse(readFileSync(file, 'utf8')) as { exports?: Record<string, string | { import?: string; default?: string }> }).exports?.[named[2] ? `./${named[2]}` : '.'];
  const path = typeof to === 'string' ? to : (to?.import ?? to?.default);
  return path ? resolve(dir, path) : undefined;
}

async function buildShared(root: string, outDir: string, mode: string): Promise<void> {
  const files = entryFiles(root);
  // The shared libraries (CodeMirror's, Lezer's, ProseMirror's) from the client, whose package.json lists them for
  // this alone (its "//" says so); Kuraa's components' contracts (0426, H3) from each component's own exports (`ownExport`).
  const anchors = ['client/src/index.ts', 'session/src/index.ts', 'session-prosemirror/src/index.ts'].map((p) => resolve(root, '../../core', p));
  const shared = new Map(SHARED.map((s) => [s.name, s]));
  await build({
    configFile: false,
    root,
    // What a shared module loads (pdf.js's worker) found beside it in shared/, wherever the page is: as the app's build.
    base: './',
    mode,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': JSON.stringify(mode === 'development' ? 'development' : 'production') },
    plugins: [
      vue(),
      {
        name: 'kuraa-shared-entries',
        enforce: 'pre',
        async resolveId(id, importer) {
          // An entry, by its name.
          if (id.startsWith(ENTRY)) return id;
          const own = importer?.startsWith(ENTRY) ? importer.slice(ENTRY.length) : undefined;
          // An entry's own module: found as the app's packages find it.
          if (own === id) {
            for (const anchor of anchors) {
              const r = await this.resolve(id, anchor, { skipSelf: true });
              if (r) return r;
            }
            const exported = ownExport(resolve(root, '../..'), id);
            if (exported) return exported;
            throw new Error(`The shared module ${id} is not found from the app's packages`);
          }
          // Any other shared module, imported by its name: the shared one.
          if (NAMES.has(id)) return { id, external: true };
          // One of a shared package's own files that is itself shared, imported from within it: the shared one too.
          if (importer && id.startsWith('.')) {
            const r = await this.resolve(id, importer, { skipSelf: true });
            const name = r && files.get(normalizePath(r.id.split('?')[0]!));
            if (name) return { id: name, external: true };
          }
          return null;
        },
        load(id) {
          if (!id.startsWith(ENTRY)) return null;
          const s = shared.get(id.slice(ENTRY.length))!;
          return `export * from ${JSON.stringify(s.name)};${s.default ? `\nexport { default } from ${JSON.stringify(s.name)};` : ''}\n`;
        },
      },
    ],
    build: {
      outDir: join(outDir, 'shared'),
      emptyOutDir: true,
      copyPublicDir: false,
      // Not a library build, which would put pdf.js's worker (format-pdf's view) into its module as a data: URL,
      // a script the page's policy does not let run: a file of its own, as in the app's build.
      assetsInlineLimit: 0,
      // Their styles one file, which each page links (withImportMap).
      cssCodeSplit: false,
      rollupOptions: {
        input: Object.fromEntries(SHARED.map((s) => [fileOf(s.name).replace(/\.js$/, ''), `${ENTRY}${s.name}`])),
        // Each entry exports all its module does.
        preserveEntrySignatures: 'strict',
        output: {
          format: 'es',
          entryFileNames: '[name].js',
          chunkFileNames: 'chunk-[hash].js',
          assetFileNames: (asset) => (asset.names.some((n) => n.endsWith('.css')) ? 'shared.css' : '[name]-[hash][extname]'),
        },
      },
    },
  });
  // Each its module, not an import of itself (which the import map gives back to it: the page would be empty).
  for (const { name } of SHARED) {
    const text = readFileSync(join(outDir, 'shared', fileOf(name)), 'utf8');
    if (new RegExp(`(?:from|import)\\s*\\(?\\s*["'\`]${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}["'\`]`).test(text)) {
      throw new Error(`shared/${fileOf(name)} was built as an import of ${name} itself, not as its module`);
    }
  }
}

/** The import map first in a page's head, and its hash let in by the page's policy. */
export function withImportMap(html: string): string {
  const map = importMap();
  const policed = html.replace(/(script-src 'self')/, `$1 ${mapHash(map)}`);
  if (policed === html && /Content-Security-Policy/.test(html)) throw new Error("A page's policy has no script-src 'self' to let the import map in");
  return policed
    .replace(/<head>/, `<head>\n    <script type="importmap">${map}</script>`)
    .replace(/<\/head>/, `    <link rel="stylesheet" href="${cssHref()}" />\n  </head>`);
}

/**
 * Once the shared modules are built, each page's map (and the styles' link) given their hashes, and its policy the
 * new map's: the pages are written before the shared modules are built, so `withImportMap` could not know them.
 */
export function versionPages(outDir: string): void {
  const versions = Object.fromEntries(SHARED.map((s) => [s.name, versionOf(join(outDir, 'shared', fileOf(s.name)))]));
  const css = join(outDir, 'shared', 'shared.css');
  const was = importMap();
  const now = importMap(versions);
  const tag = (map: string) => `<script type="importmap">${map}</script>`;
  const link = (href: string) => `<link rel="stylesheet" href="${href}" />`;
  const cssNow = existsSync(css) ? cssHref(versionOf(css)) : cssHref();
  for (const name of readdirSync(outDir, { recursive: true, encoding: 'utf8' })) {
    if (!name.endsWith('.html')) continue;
    const file = join(outDir, name);
    const html = readFileSync(file, 'utf8');
    if (!html.includes(tag(was))) continue;
    writeFileSync(file, html.replace(tag(was), tag(now)).replaceAll(mapHash(was), mapHash(now)).replace(link(cssHref()), link(cssNow)));
  }
}

/** The plugin: the app's build leaves the shared modules out, builds them apart, and gives each page the map. */
export function sharedModules(): Plugin {
  let root = '';
  let outDir = '';
  let mode = 'production';
  return {
    name: 'kuraa-shared-modules',
    apply: 'build',
    config(config, env) {
      mode = env.mode;
      const before = config.build?.rollupOptions?.external;
      return {
        build: {
          rollupOptions: {
            external: (id: string, importer: string | undefined, resolved: boolean) => NAMES.has(id) || (typeof before === 'function' ? !!before(id, importer, resolved) : false),
          },
        },
      };
    },
    configResolved(c) {
      root = c.root;
      outDir = resolve(c.root, c.build.outDir);
    },
    // A shared module imported from within its own package (a contract's own component, 0426 H3): the shared one
    // too, by its name, as in the shared modules' build; else the app would carry a copy of its own (and of pdf.js).
    // Before Vite's own resolver, which would take a relative import first.
    resolveId: {
      order: 'pre',
      async handler(id, importer) {
        if (!importer || !id.startsWith('.')) return null;
        const r = await this.resolve(id, importer, { skipSelf: true });
        const name = r && entryFiles(root).get(normalizePath(r.id.split('?')[0]!));
        return name ? { id: name, external: true } : null;
      },
    },
    // Not the render page (0300), which imports none of them and whose policy lets in no inline script or style.
    transformIndexHtml: { order: 'post', handler: (html, ctx) => (/(^|[\\/])render\.html$/.test(ctx.filename) ? html : withImportMap(html)) },
    async closeBundle() {
      await buildShared(root, outDir, mode);
      versionPages(outDir);
    },
  };
}
