// What the page shares with components' client halves (docs/decisions/0196-components-from-elsewhere.md, step 6):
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
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vue from '@vitejs/plugin-vue';
import { build, normalizePath, type Plugin } from 'vite';

/** The modules shared, by the name a component imports each by; `default` where it has a default export. */
export const SHARED: { name: string; default?: true }[] = [
  { name: 'vue' },
  { name: 'prosemirror-model' },
  { name: 'prosemirror-state' },
  { name: 'prosemirror-view' },
  { name: 'prosemirror-transform' },
  { name: 'prosemirror-commands' },
  { name: 'prosemirror-keymap' },
  { name: 'prosemirror-history' },
  { name: 'prosemirror-inputrules' },
  { name: 'yjs' },
  { name: 'y-prosemirror' },
  // CodeMirror's core, for a format's Source view (FormatEditor.source, 0298), with the syntax trees its languages are
  // made of: one copy of each for the page, or a tree's node types are not known to what highlights it.
  { name: '@codemirror/state' },
  { name: '@codemirror/view' },
  { name: '@codemirror/language' },
  { name: '@lezer/common' },
  { name: '@lezer/lr' },
  { name: '@lezer/highlight' },
  { name: '@kuraa/feature-kit' },
  { name: '@kuraa/feature-kit/client' },
  { name: '@kuraa/feature-kit/storage' },
  { name: '@kuraa/feature-kit/theme' },
  { name: '@kuraa/feature-kit/language' },
  { name: '@kuraa/feature-kit/platform' },
  { name: '@kuraa/editor-kit' },
  { name: '@kuraa/text-type' },
  { name: '@kuraa/feature-ui' },
  { name: '@kuraa/feature-ui/FileIcon.vue', default: true },
  { name: '@kuraa/feature-ui/FieldInput.vue', default: true },
  { name: '@kuraa/format-pdf/PdfView.vue', default: true },
];
const NAMES = new Set(SHARED.map((s) => s.name));

/** A shared module's file in shared/: its name made a file's ('@kuraa/feature-kit/client' → kuraa__feature-kit__client.js). */
export const fileOf = (name: string) => `${name.replace(/^@/, '').replace(/[/.]/g, '__')}.js`;

/** The import map: each shared module's file, relative to the page (built with `base: './'`). */
export const importMap = () => JSON.stringify({ imports: Object.fromEntries(SHARED.map((s) => [s.name, `./shared/${fileOf(s.name)}`])) });

/**
 * The source files that are themselves shared modules: imported from within their package, still the shared one. By
 * their paths as the build gives them (with `/`, on Windows too).
 */
function entryFiles(root: string): Map<string, string> {
  const pkg = (p: string) => normalizePath(resolve(root, '../../packages', p));
  return new Map([
    [pkg('feature-kit/src/index.ts'), '@kuraa/feature-kit'],
    [pkg('feature-kit/src/client.ts'), '@kuraa/feature-kit/client'],
    [pkg('feature-kit/src/storage.ts'), '@kuraa/feature-kit/storage'],
    [pkg('feature-kit/src/theme.ts'), '@kuraa/feature-kit/theme'],
    [pkg('feature-kit/src/language.ts'), '@kuraa/feature-kit/language'],
    [pkg('feature-ui/src/index.ts'), '@kuraa/feature-ui'],
    [pkg('feature-ui/src/FileIcon.vue'), '@kuraa/feature-ui/FileIcon.vue'],
    [pkg('feature-ui/src/FieldInput.vue'), '@kuraa/feature-ui/FieldInput.vue'],
    [pkg('format-pdf/src/view/PdfView.vue'), '@kuraa/format-pdf/PdfView.vue'],
  ]);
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
async function buildShared(root: string, outDir: string, mode: string): Promise<void> {
  const files = entryFiles(root);
  const anchors = ['client/src/index.ts', 'session/src/index.ts', 'formats/src/index.ts'].map((p) => resolve(root, '../../packages', p));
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
      // Not a library build, which would put pdf.js's worker (format-pdf's PdfView) into its module as a data: URL,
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
  const hash = createHash('sha256').update(map).digest('base64');
  const policed = html.replace(/(script-src 'self')/, `$1 'sha256-${hash}'`);
  if (policed === html && /Content-Security-Policy/.test(html)) throw new Error("A page's policy has no script-src 'self' to let the import map in");
  return policed
    .replace(/<head>/, `<head>\n    <script type="importmap">${map}</script>`)
    .replace(/<\/head>/, '    <link rel="stylesheet" href="./shared/shared.css" />\n  </head>');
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
    // A shared module imported from within its own package (format-pdf's view and its PdfView, 0334): the shared one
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
    },
  };
}
