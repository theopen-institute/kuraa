// Lint, including the repository's dependency rules (prototype build spec, "Repository layout").
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';
import { readdirSync, readFileSync } from 'node:fs';
import { URL } from 'node:url';

const yjsFamily = ['yjs', 'y-prosemirror', 'y-protocols', 'y-indexeddb', '@hocuspocus/*'];
const restrict = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: patterns.map((group) => ({ group: [group], message })) }],
});
const merge = (...rules) => {
  const patterns = rules.flatMap((r) => r['no-restricted-imports'][1].patterns);
  return { 'no-restricted-imports': ['error', { patterns }] };
};
const noYjs = restrict(yjsFamily, 'Only @kuraa-writer/session may import Yjs, y-prosemirror or Hocuspocus.');
// The features (decisions 0082, 0091): the standard list's (what @kuraa-writer/features depends on) and the
// example. Every package that depends on the feature contract is one of these or the core: a new feature
// not in the list is said here, so the rules below never miss one.
const pkg = (dir) => JSON.parse(readFileSync(new URL(`./packages/${dir}/package.json`, import.meta.url), 'utf8'));
const FEATURES = [
  ...Object.keys(pkg('features').dependencies).filter((n) => n.startsWith('@kuraa-writer/') && n !== '@kuraa-writer/feature-kit').map((n) => n.slice('@kuraa-writer/'.length)),
  'feature-example',
];
// The editor's contract (0417 §1, 0418 §3: @kuraa-writer/editor, its points' types and tokens) is the core's, as the kits are.
const CORE_USES_CONTRACT = ['client', 'host', 'feature-kit', 'features', 'editor'];
for (const dir of readdirSync(new URL('./packages', import.meta.url))) {
  let deps;
  try { deps = pkg(dir).dependencies ?? {}; } catch { continue; }
  if ('@kuraa-writer/feature-kit' in deps && !FEATURES.includes(dir) && !CORE_USES_CONTRACT.includes(dir)) {
    throw new Error(`packages/${dir} depends on @kuraa-writer/feature-kit but is not a feature the lint rules know: add it to @kuraa-writer/features (or to FEATURES in eslint.config.js).`);
  }
}
// Components import each other only through a /contract entry (0146): types, extension points'
// tokens and pure functions, said to be relied on. Merged into each feature's own blocks below, as a
// later block's no-restricted-imports replaces an earlier one's.
const contractOnly = (f) => ({ 'no-restricted-imports': ['error', { patterns: [{ regex: `^@kuraa-writer/(${FEATURES.filter((x) => x !== f).join('|')})(?!/contract$)(/.*)?$`, message: 'A component imports another only through its contract (@kuraa-writer/<component>/contract, decision 0146).' }] }] });
// A feature's host half may use run-kit's services and their types (0196 §5, step 10: the person's reference libraries
// and devices, as the run contract defines them), reached through ctx.service, never the core's own modules.
const featureCore = restrict(['@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@codemirror/*'], 'Features reach the core only through @kuraa-writer/feature-kit (and the kernel, editor-kit, feature-ui and formats; run-kit for the services it defines).');
const featureClient = restrict(['@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*', 'node:*'], 'A feature’s client half runs in the browser, and reaches the client only through @kuraa-writer/feature-kit/client.');
// Files of a feature's that run in the browser besides its client half (annotations' format, read there too).
const CLIENT_EXTRA = { annotations: ['format.ts'], code: ['behind.ts', 'chunks.ts'] };
// The core imports no feature: whoever starts it passes them, as run components. Their contract
// (@kuraa-writer/feature-kit) and what they draw with (@kuraa-writer/feature-ui) it may. A point the shell gathers (its views, 0424)
// is the shell's, in feature-kit: no component's contract is the core's to read.
const noFeatures = { 'no-restricted-imports': ['error', { patterns: [{ regex: `^@kuraa-writer/(${[...FEATURES, 'features'].join('|')}|feature-(?!(kit|ui)(/|$))[^/]+)(/.*)?$`, message: 'The core imports no feature: whoever starts it passes them (@kuraa-writer/features). Their contract, @kuraa-writer/feature-kit, and @kuraa-writer/feature-ui, it may.' }] }] };
// The sidebar, sealed (0424): of Kuraa's, only what the page shares with every component (feature-kit's table,
// shared-modules.json: the kits, feature-ui, Vue), as one from elsewhere has; its look its own, its drags through
// ctx.files. Its test (packages/component-test/test/sidebar.test.ts) builds it as a third party would and checks the bundle.
const sealed = { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!feature-kit(/(?!host$)[a-z]+)?$|feature-ui(/[A-Za-z]+\\.vue|/icons)?$)', message: 'The sidebar is sealed (0424): of Kuraa, it imports only what the page shares with every component (@kuraa-writer/feature-kit’s page modules, @kuraa-writer/feature-ui), and reaches the rest through its frame and ctx.' }, { group: ['@atlaskit/pragmatic-drag-and-drop*'], message: 'The sidebar drags and takes files through ctx.files.dragFile and ctx.files.dropTarget (0424), the page’s one copy of what drags.' }] }] };

// What the host core may not import (its blocks below).
// What the host asks of a runtime that one has and another may not, each through one module of its own (0221's step 4, 0321).
const noCrypto = restrict(['node:crypto', 'crypto'], "The host's cryptography goes through its one interface, ./crypto.ts (0321): Node's on a computer, Bare's on a phone.");
const noPrograms = restrict(['node:child_process', 'child_process'], 'The host starts programs only through ./programs.ts (0321), which says where none starts (a phone).');
const hostCore = [
  restrict(['@kuraa-writer/client*'], 'host never imports client; they meet over HTTP and WebSocket.'),
  restrict(['@kuraa-writer/engine-*', '@kuraa-writer/env-*', '@kuraa-writer/tool-*', '@kuraa-writer/sync-*', '@kuraa-writer/run-components'], 'The host imports no run component; the program that starts it passes them.'),
  restrict(['@kuraa-writer/format-*'], 'The host reaches a format only through its type (DocumentType, ShownType: decision 0207), never its package; the list it starts with is @kuraa-writer/formats.'),
  noFeatures,
  noYjs,
];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'test-results/**', 'playwright-report/**', 'apps/tauri/vendor/**', 'apps/tauri/build/**', 'apps/tauri/src-tauri/target/**', 'apps/tauri/src-tauri/binaries/**', 'apps/tauri/src-tauri/staged/**', 'apps/tauri/src-tauri/gen/**', 'apps/ios/build/**','.dev-workspaces/**', '.claude/worktrees/**', 'spikes/*/out/**', 'spikes/*/mwe/**', 'packages/git-native/build/work/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // The client's components: Vue single-file components, their scripts in TypeScript.
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'], sourceType: 'module' } },
    rules: { 'vue/multi-word-component-names': 'off', 'no-undef': 'off' }, // TypeScript checks names
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-control-regex': 'off',
      'no-useless-escape': 'off',
    },
  },
  {
    files: ['packages/kernel/src/**'],
    rules: merge(
      restrict(['@kuraa-writer/*', '../*'], 'kernel imports nothing else from this repository.'),
      restrict(['prosemirror-state', 'prosemirror-view', 'node:*', 'fs', 'path'], 'kernel has no DOM or Node APIs.'),
      noYjs,
    ),
  },
  {
    // A format's core (schema, parser, serializer) runs on the host too: headless.
    files: ['packages/format-pandoc/src/**', 'packages/format-rmarkdown/src/**', 'packages/format-text/src/**', 'packages/format-pdf/src/**', 'packages/format-image/src/**', 'packages/formats/src/**'],
    ignores: ['packages/format-*/src/component.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*'], 'Format packages (and the formats list) import kernel and other format packages only.'),
      restrict(['prosemirror-state', 'prosemirror-view', 'prosemirror-transform', '@codemirror/*', 'vue', 'node:*'], 'Format packages use prosemirror-model only and run headless.'),
      restrict(['./editor', './editor/*', '../editor/*', '@kuraa-writer/*/editor', './view', './view/*', '../view/*', '@kuraa-writer/*/view', '@kuraa-writer/editor-kit'], "A format's core must not load its editor or view module: the host loads the core."),
      noYjs,
    ),
  },
  {
    // A format as a component (0333): its host half, the type made with editor-kit's defineFormat, as a format from
    // elsewhere gives it. Still headless: no editor or view module, nothing of the browser's or Node's.
    files: ['packages/format-*/src/component.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*'], 'Format packages import kernel, editor-kit and other format packages only.'),
      restrict(['prosemirror-state', 'prosemirror-view', 'prosemirror-transform', '@codemirror/*', 'vue', 'node:*'], 'A format’s host half runs headless.'),
      restrict(['./editor', './editor/*', '../editor/*', '@kuraa-writer/*/editor', './view', './view/*', '../view/*', '@kuraa-writer/*/view'], "A format's host half must not load its editor or view module."),
      noYjs,
    ),
  },
  {
    // A format's editor module (and the list of them): what the format does in the
    // browser editor. ProseMirror's editing code is allowed; the session, host and
    // client are not, and the module talks to the client only through editor-kit.
    files: ['packages/format-*/src/editor/**', 'packages/formats/src/editor.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*'], 'Editor modules reach the client only through @kuraa-writer/editor-kit.'),
      restrict(['@codemirror/*', 'vue', 'node:*'], 'Editor modules use ProseMirror only.'),
      noYjs,
    ),
  },
  {
    // Two parts of an editor module draw beside the editor (0298): the header form in Document settings, with Vue as a
    // view module draws, and the Source view's look, with the page's CodeMirror.
    files: ['packages/format-*/src/editor/header-form/**', 'packages/format-*/src/editor/source.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*'], 'Editor modules reach the client only through @kuraa-writer/editor-kit.'),
      restrict(['node:*'], 'Editor modules run in the page.'),
      noYjs,
    ),
  },
  {
    // A shown type's view module (0198): how its files are drawn in the browser. It may draw
    // with Vue and @kuraa-writer/feature-ui; it reaches the client only through editor-kit's FormatView.
    files: ['packages/format-*/src/view/**'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/feature-kit*'], 'View modules reach the client only through @kuraa-writer/editor-kit.'),
      restrict(['@codemirror/*', 'prosemirror-*', 'node:*'], 'View modules draw a file; they do not edit one.'),
      noYjs,
    ),
  },
  {
    // Office documents (0219): a shown type (its core and its engine's shapes, loaded by the host and the client:
    // headless), its view module (the browser), and its format service in the host (a run component, Node).
    files: ['packages/office/src/index.ts', 'packages/office/src/engine/protocol.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/run-kit', '@kuraa-writer/editor-kit'], "The office format's core and its engine's shapes import kernel only."),
      restrict(['vue', 'node:*', '@codemirror/*', 'prosemirror-*'], "The office format's core runs on the host and in the page."),
      restrict(['./view', './view/*', '../view/*', './service', './service.js', './download', './download.js'], "The office format's core loads neither its view nor its service."),
      noYjs,
    ),
  },
  {
    files: ['packages/office/src/view/**'],
    rules: merge(
      restrict(['@kuraa-writer/session*', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/feature-kit*', '@kuraa-writer/run-kit'], 'View modules reach the client only through @kuraa-writer/editor-kit.'),
      restrict(['@codemirror/*', 'prosemirror-*', 'node:*'], 'View modules draw a file; they do not edit one as text.'),
      noYjs,
    ),
  },
  {
    files: ['packages/office/src/service.ts', 'packages/office/src/download.ts', 'packages/office/src/png.ts', 'packages/office/src/component.ts', 'packages/office/src/engine/host-engine.ts', 'packages/office/src/engine/worker-script.ts'],
    rules: merge(
      restrict(['@kuraa-writer/client*', '@kuraa-writer/host*', '@kuraa-writer/editor-kit', '@kuraa-writer/format-*', 'vue', '@codemirror/*', 'prosemirror-*'], 'A format service depends on @kuraa-writer/run-kit only.'),
      noYjs,
    ),
  },
  {
    // Run components and their contract: host side (Node), never the client or editor.
    // Engines (languages), environments (places to run), tools (toolchains) and syncs
    // (the online copy) are separate components that meet only through @kuraa-writer/run-kit:
    // none imports another.
    files: ['packages/run-kit/src/**', 'packages/engine-*/src/**', 'packages/env-*/src/**', 'packages/tool-*/src/**', 'packages/sync-*/src/**'],
    rules: merge(
      restrict(['@kuraa-writer/client*', '@kuraa-writer/host*', '@kuraa-writer/editor-kit', '@kuraa-writer/format-*', 'vue', '@codemirror/*', 'prosemirror-*'], 'Run components depend on @kuraa-writer/run-kit only.'),
      restrict(['@kuraa-writer/engine-*', '@kuraa-writer/env-*', '@kuraa-writer/tool-*', '@kuraa-writer/sync-*', '@kuraa-writer/run-components'], 'Engines, environments, tools and syncs meet only through @kuraa-writer/run-kit.'),
      noYjs,
    ),
  },
  {
    // Features (0082, 0091) and their contract: a host half and a client half that meet the core only
    // through @kuraa-writer/feature-kit (and draw with @kuraa-writer/feature-ui). No Yjs (the session gives rooms'
    // state as JSON and anchors), no host, client or session. A feature may use Vue inside its own
    // package (0087); the contract may not.
    files: ['packages/feature-kit/src/**', 'packages/features/src/**'],
    rules: merge(featureCore, noYjs),
  },
  // Each feature's own: the same, and other features only through their contracts (0146).
  ...FEATURES.map((f) => ({ files: [`packages/${f}/src/**`], rules: merge(featureCore, noYjs, contractOnly(f)) })),
  {
    files: ['packages/feature-kit/src/**'],
    rules: merge(restrict(['vue', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], 'The feature contract is free of any framework, and of the core.'), noYjs),
  },
  {
    // A feature's client half (and what it draws, its .vue files) runs in the browser.
    files: ['packages/feature-kit/src/index.ts', 'packages/feature-kit/src/extensions.ts', 'packages/feature-kit/src/client.ts', 'packages/features/src/client.ts'],
    rules: merge(featureClient, noYjs),
  },
  ...FEATURES.map((f) => ({
    files: ['client.ts', 'client/**', '**/*.vue', ...(CLIENT_EXTRA[f] ?? [])].map((g) => `packages/${f}/src/${g}`),
    rules: merge(featureClient, noYjs, contractOnly(f)),
  })),
  {
    files: ['packages/sidebar/src/**'],
    rules: merge(featureClient, noYjs, sealed),
  },
  // A component's contract (0146) is used by other components' halves, in the browser and on the host:
  // plain data and pure functions, no framework, no Node, no core.
  ...FEATURES.map((f) => ({
    files: [`packages/${f}/src/contract.ts`],
    rules: merge(restrict(['vue', 'node:*', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], 'A component’s contract is plain data and pure functions: no framework, no Node, no core (decision 0146).'), noYjs, contractOnly(f)),
  })),
  {
    // The editor's points (0417 §1, 0418 §3): types and tokens, used by components' halves and by the client. The
    // editor's code stays in the client.
    files: ['packages/editor/src/**'],
    rules: merge(restrict(['vue', 'node:*', '@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], "The editor's contract is types and tokens: no framework, no Node, no core (0418 §3)."), noYjs, noFeatures),
  },
  {
    // What components draw with: the kernel's types, the DOM, and Vue for its components.
    files: ['packages/feature-ui/src/**'],
    rules: merge(restrict(['@kuraa-writer/host*', '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/feature-kit*', '@kuraa-writer/run-kit', 'node:*', '@codemirror/*', 'prosemirror-*'], 'feature-ui is what components draw with: it knows no feature and no part of the core.'), noYjs),
  },
  {
    // The format contract (0196, step 7): its types, and the kernel's it gives (built into it). Since 0245 it gives no
    // format's: the type of lines is @kuraa-writer/text-type's.
    files: ['packages/editor-kit/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!kernel$)', message: 'editor-kit is the format contract: it takes from the kernel alone (0245).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*'], 'editor-kit is the format contract: it takes from the kernel alone (0245).'),
      noYjs,
    ),
  },
  {
    // The type of lines (0245): published and shared by name, as the contracts are; built on the kernel alone.
    files: ['packages/text-type/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!kernel$)', message: 'The type of lines takes from the kernel alone (0245).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*', 'prosemirror-state', 'prosemirror-view'], 'The type of lines runs headless, with prosemirror-model alone.'),
      noYjs,
    ),
  },
  {
    // The host core knows no language, no place to run code and no online copy: run components are
    // passed in by whoever starts it (the command line here, the desktop app, tests).
    files: ['packages/host/src/**'],
    ignores: ['packages/host/src/cli.ts', 'packages/host/src/crypto.ts', 'packages/host/src/programs.ts'],
    rules: merge(...hostCore, noCrypto, noPrograms),
  },
  {
    // Its interfaces to what a runtime may have or lack (0321): the one module of the host's that asks a runtime's
    // crypto itself, and the one that starts programs.
    files: ['packages/host/src/crypto.ts'],
    rules: merge(...hostCore, noPrograms),
  },
  {
    files: ['packages/host/src/programs.ts'],
    rules: merge(...hostCore, noCrypto),
  },
  {
    files: ['packages/host/src/cli.ts'],
    rules: merge(restrict(['@kuraa-writer/client*'], 'host never imports client; they meet over HTTP and WebSocket.'), noYjs),
  },
  {
    files: ['packages/client/src/**'],
    rules: merge(
      restrict(['@kuraa-writer/host*', 'node:*'], 'client never imports host; they meet over HTTP and WebSocket.'),
      restrict(['@kuraa-writer/format-*', '@kuraa-writer/formats*', '@kuraa-writer/blocks-*'], 'The client is given its formats and block renderers by its shell (AppProps: types, editors, views, blocks), as it is given features: decision 0242.'),
      noFeatures,
      noYjs,
    ),
  },
  {
    // The web shell: the client with the standard types, editor modules and features.
    files: ['apps/web/src/**'],
    rules: merge(restrict(['@kuraa-writer/host*', 'node:*'], 'client never imports host; they meet over HTTP and WebSocket.'), noYjs),
  },
  {
    files: ['apps/tauri/src/**'],
    rules: noYjs,
  },
  {
    files: ['packages/session/src/client.ts'],
    rules: merge(restrict(['@hocuspocus/server', 'node:*'], 'The session client entry runs in the browser.'), noFeatures),
  },
  {
    // What the app and its components keep in the browser is the person's (0173): through browserStorage(), kept
    // apart for each person signed in to a server and not at all on a shared computer, never the browser's own.
    // Those that keep an IndexedDB database of their own open it by the name browserStorage().database() gives (the
    // rooms' cache; a person's own themes' fonts, 0212).
    files: ['packages/*/src/**'],
    ignores: ['packages/feature-kit/src/storage.ts', 'packages/session/src/client.ts', 'packages/client/src/themeFonts.ts'],
    rules: {
      'no-restricted-globals': ['error', ...['localStorage', 'sessionStorage', 'indexedDB'].map((name) => ({ name, message: 'Keep things in the browser through browserStorage() (@kuraa-writer/feature-kit/client: decision 0173), so each person’s are their own.' }))],
      'no-restricted-properties': ['error', ...['globalThis', 'window', 'self'].flatMap((object) => ['localStorage', 'sessionStorage', 'indexedDB'].map((property) => ({ object, property, message: 'Keep things in the browser through browserStorage() (@kuraa-writer/feature-kit/client: decision 0173).' })))],
    },
  },
  {
    // Spikes: scripts run by hand to answer a question (in Node, a page, a probe), kept as its evidence, not code
    // the app runs; last, so that the rules above for everything give way here.
    files: ['spikes/**'],
    rules: { 'no-undef': 'off', '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-unused-expressions': 'off', '@typescript-eslint/no-unused-vars': 'off', '@typescript-eslint/no-non-null-asserted-optional-chain': 'off' },
  },
);
