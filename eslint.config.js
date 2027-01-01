// Lint, including the repository's dependency rules (prototype build spec, "Repository layout").
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { reachedFrom } from './dev/scripts/sealed-reach.mjs';
import { workspacePackages } from './dev/scripts/package-folders.mjs';

const yjsFamily = ['yjs', 'y-prosemirror', 'y-protocols', 'y-indexeddb', '@hocuspocus/*'];
const restrict = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: patterns.map((group) => ({ group: [group], message })) }],
});
const merge = (...rules) => {
  const patterns = rules.flatMap((r) => r['no-restricted-imports'][1].patterns);
  return { 'no-restricted-imports': ['error', { patterns }] };
};
// The browser's own storage, reached as a property (0173).
const BROWSER_STORAGE = ['globalThis', 'window', 'self'].flatMap((object) => ['localStorage', 'sessionStorage', 'indexedDB'].map((property) => ({ object, property, message: 'Keep things in the browser through browserStorage() (@kuraa-writer/feature-kit/storage: decision 0173).' })));
// A secret key used to sign or to open a sealed box, by the names the host and the server give those libraries (0742).
const SECRET_KEY_USE = [
  ...['crypto', 'hcrypto', 'hypercoreCrypto', 'p256', 'ed25519'].map((object) => ({ object, property: 'sign' })),
  ...['crypto_sign', 'crypto_sign_detached', 'crypto_box_seal_open', 'crypto_box_open', 'crypto_box_open_easy', ...['', '_detached'].flatMap((d) => [`crypto_aead_xchacha20poly1305_ietf_encrypt${d}`, `crypto_aead_xchacha20poly1305_ietf_decrypt${d}`])].map((property) => ({ object: 'sodium', property })),
].map((r) => ({ ...r, message: 'A secret key signs, or opens what was sealed to it, only in the signer (signer.ts asks it: sign, openSealed, sealBlock …; decision 0743), which reads what it signs.' }));
// The sync core's boundary (0792 R2): of the host, the peer layer takes what it is given (SyncHost, RoomsHost, its
// leaf src/base) and, until each is given through SyncHost or moved into peers, these modules alone; no other.
const PEERS_TAKE_STILL = [
  // The signer, the host's (0743): signing, opening, and the keys it holds.
  'signer', 'signerCore', 'signerActs', 'signing', 'xeddsa', 'boxKey', 'storedKeys',
  // The command line's (cli.ts), which opens a workspace itself: its state sorted as it does (1066; goes with it).
  'stateDir',
  // The rest, each to be given or moved.
  'repository', 'selfWrites', 'merging', 'repositoryAt', 'syncGit', 'json-store', 'slowSteps', 'pack-index', 'run-messages', 'cli-help', 'cli-topics', 'recovery',
  // The meeting point's (0806 step 2): whether a workspace is yours.
  'yourWorkspaces',
];
// The host's modules the peer layer takes the types of alone: its ports' (SyncHost's runner, budget and spaces), and
// those the rules below name.
const PEERS_TYPES_OF = ['runner', 'budget', 'spaces', 'integrate', 'deviceData', 'settings', 'index', 'hub', 'youStore'];
const PEERS_BOUNDARY = [
  {
    regex: `^\\.\\./(?!base/|(${[...PEERS_TAKE_STILL, ...PEERS_TYPES_OF].join('|')})\\.js$)`,
    message: 'The sync core takes of the host what it is given (SyncHost, RoomsHost) and its own leaf (src/base), not another of the host’s modules (0792 R2): ask it of SyncHost, or move what it needs into peers.',
  },
  { regex: `^\\.\\./(${PEERS_TYPES_OF.join('|')})\\.js$`, allowTypeImports: true, message: 'Of this module of the host the sync core takes the types alone (0601 §5, 0792 R2): what it does is asked of SyncHost.' },
  { regex: '^\\./index\\.js$', message: 'peers/index.ts is the way in for the rest of the host (1000 S2): the peer layer’s modules import each other by name, or the whole would go round.' },
];
// The way into the peer layer (1000 S2): the rest of the host takes of it what peers/index.ts gives. But those the layer
// is itself built on, by value, which the way in would bring back round: the sync core's leaf (src/base, of shapes.ts
// alone: its own rule), and these. libgit2's thread (libgitWorker.ts) loads the second alone, without the peers.
const PEERS_PAST_THE_FACE = ['core/host/src/repositoryAt.ts', 'core/host/src/repositoryLibgit.ts', 'core/host/src/recovery.ts'];
const FACE_MESSAGE = 'The peer layer is taken through its way in, peers/index.js (1000 S2): name there what is needed of it (a module loaded late by a function of its own, as loadPeers), or ask it of Peers.';
const PEERS_BY_THE_FACE = { regex: '^\\.{1,2}/(\\.\\./)*peers/(?!index\\.js$)', message: FACE_MESSAGE };
// A format's package (0428: format-kit, the format contract, is no format: `@kuraa-writer/format-*` but format-kit).
const restrictRegex = (regex, message) => ({ 'no-restricted-imports': ['error', { patterns: [{ regex, message }] }] });
const FORMAT_PACKAGE = '^@kuraa-writer/format-(?!kit(/|$))';
const noYjs = restrict(yjsFamily, 'Only the session (@kuraa-writer/session, and ProseMirror’s binding to it, @kuraa-writer/session-prosemirror) may import Yjs, y-prosemirror or Hocuspocus.');
// The session names no text engine and no broker (0627): ProseMirror's binding is @kuraa-writer/session-prosemirror,
// the runs' words the run broker's (the host's run-messages.ts), carried on the generic feature channel.
const sessionNeutral = restrict(['prosemirror-*', 'y-prosemirror', 'y-prosemirror/*', '@kuraa-writer/*'], 'The session is engine-neutral (0627): ProseMirror’s binding is @kuraa-writer/session-prosemirror, and it names no component’s or broker’s records.');
const pkg = (at) => JSON.parse(readFileSync(new URL(`./${at}/package.json`, import.meta.url), 'utf8'));
// The kits a component is written against (0434): feature-kit, what every one shares, and each part's.
const COMPONENT_KITS = ['@kuraa-writer/feature-kit', '@kuraa-writer/host-kit', '@kuraa-writer/page-kit'];
// The core itself, by name: the host and the host for Bare (never the host's kit, host-kit, 0434).
const HOST = ['@kuraa-writer/host', '@kuraa-writer/host/*', '@kuraa-writer/host-bare', '@kuraa-writer/host-bare/*'];
// A file written whole by the host and the server (0338, 0818): through writeAtomic (or writePrivate), never node's
// writeFile, which a stop mid-write leaves cut short, or empty where a disk writes late. Where nothing is lost by that
// (a file made afresh in a folder of its own, a lock, a mark), the line says why, in an eslint-disable comment.
const WRITES = ['writeFile', 'writeFileSync'];
const FS = ['node:fs', 'node:fs/promises', 'fs', 'fs/promises'];
// A file read whose failure is taken for nothing there (0832): a disk's error, a permission, read as a file gone, a list
// empty, a key never made, and what is written next goes over it, or deletes on every device. Only "no such file" is
// none: readIfThere, or a catch that looks at the error (absent). Where nothing is lost (a cache, what is only shown), the
// line says why, in an eslint-disable comment.
const READS = ['readFile', 'readFileSync', 'readdir', 'readdirSync', 'lstat', 'lstatSync', 'stat', 'statSync'];
const kuraaRules = {
  rules: {
    'read-not-absent': {
      meta: { type: 'problem', schema: [], messages: {
        absent: 'A read whose failure is taken for nothing there (0832): only "no such file" is none. Read with readIfThere, or catch with absent(e, none) (src/base/files.ts); where nothing is lost by it (a cache, what is only shown), say why: // eslint-disable-next-line kuraa/read-not-absent -- why.',
        exists: 'existsSync takes any failure to look for nothing there (0832): only "no such file" is none. Ask isThereFollowing (or isThere, a link itself) from src/base/files.ts; where nothing is lost by it (a log, a program looked for, what is only shown), say why: // eslint-disable-next-line kuraa/read-not-absent -- why.',
      } },
      create(context) {
        const named = new Set();
        const spaces = new Set();
        const looks = new Set();
        const isRead = (node) => {
          if (node?.type !== 'CallExpression') return false;
          const c = node.callee;
          if (c.type === 'Identifier') return named.has(c.name);
          return c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && spaces.has(c.object.name) && READS.includes(c.property.name);
        };
        // A read at the head of a chain (`readFile(f).then(…)`), awaited or not.
        const readChain = (node) => {
          let n = node;
          while (n) {
            if (n.type === 'AwaitExpression') n = n.argument;
            else if (isRead(n)) return true;
            else if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression') n = n.callee.object;
            else return false;
          }
          return false;
        };
        // Whether a read is in a block, not counting functions made in it (they run elsewhere).
        const readIn = (node) => {
          let found = false;
          const visit = (n) => {
            if (found || !n || typeof n.type !== 'string') return;
            if (n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression' || n.type === 'FunctionDeclaration') return;
            if (isRead(n)) return void (found = true);
            for (const k of Object.keys(n)) {
              if (k === 'parent') continue;
              const v = n[k];
              if (Array.isArray(v)) v.forEach(visit);
              else if (v && typeof v === 'object' && typeof v.type === 'string') visit(v);
            }
          };
          visit(node);
          return found;
        };
        return {
          ImportDeclaration(node) {
            if (!FS.includes(node.source.value) || node.importKind === 'type') return;
            for (const s of node.specifiers) {
              if (s.type === 'ImportSpecifier') {
                if (READS.includes(s.imported.name) && s.importKind !== 'type') named.add(s.local.name);
                if (s.imported.name === 'existsSync') looks.add(s.local.name);
              } else spaces.add(s.local.name);
            }
          },
          CallExpression(node) {
            const c = node.callee;
            // existsSync (0832, Later): a failure to look taken for nothing there.
            if ((c.type === 'Identifier' && looks.has(c.name)) || (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && spaces.has(c.object.name) && c.property.name === 'existsSync')) {
              return void context.report({ node, messageId: 'exists' });
            }
            if (c.type !== 'MemberExpression' || c.computed || !readChain(c.object)) return;
            // `.catch(() => …)`, or `.then(…, () => …)`.
            const f = c.property.name === 'catch' ? node.arguments[0] : c.property.name === 'then' ? node.arguments[1] : undefined;
            if (f && (f.type === 'ArrowFunctionExpression' || f.type === 'FunctionExpression') && !f.params.length) context.report({ node, messageId: 'absent' });
          },
          TryStatement(node) {
            if (node.handler && !node.handler.param && readIn(node.block)) context.report({ node: node.handler, messageId: 'absent' });
          },
        };
      },
    },
    'write-whole': {
      meta: { type: 'problem', schema: [], messages: { whole: 'Write a file whole with writeAtomic (src/base/files.ts, 0338, 0818): node’s {{name}} leaves it cut short where a stop comes mid-write. A file made afresh in a folder of its own may say so: // eslint-disable-next-line kuraa/write-whole -- why.' } },
      create(context) {
        const named = new Map();
        const spaces = new Set();
        return {
          ImportDeclaration(node) {
            if (!FS.includes(node.source.value) || node.importKind === 'type') return;
            for (const s of node.specifiers) {
              if (s.type === 'ImportSpecifier') {
                if (WRITES.includes(s.imported.name) && s.importKind !== 'type') named.set(s.local.name, s.imported.name);
              } else spaces.add(s.local.name);
            }
          },
          CallExpression(node) {
            const c = node.callee;
            if (c.type === 'Identifier' && named.has(c.name)) context.report({ node, messageId: 'whole', data: { name: named.get(c.name) } });
            else if (c.type === 'MemberExpression' && !c.computed && c.object.type === 'Identifier' && spaces.has(c.object.name) && WRITES.includes(c.property.name)) context.report({ node, messageId: 'whole', data: { name: c.property.name } });
          },
        };
      },
    },
  },
};
// Every package of code, Kuraa's own (core/, contracts/, components/, tools/: 0844) and the example component as from elsewhere (dev/tests/fixtures/, 0839, 0884): `dir`
// its folder's name, `at` where it is.
const PACKAGES = workspacePackages().flatMap(({ name: dir, at }) => {
  try { return [{ dir, at, p: pkg(at) }]; } catch { return []; }
});
// The core (0418): what may read the component kits without being a component. The editor's contract (0417 §1, 0418
// §3: @kuraa-writer/editor, its points' types and tokens) is the core's, as the kits are; so are the core's routes (0831 R10e),
// and the server, which makes a server's components' parts (1001).
const CORE_USES_CONTRACT = ['client', 'host', 'feature-kit', 'host-kit', 'page-kit', 'platform-kit', 'editor', 'core-routes', 'server'];
// Components (0426, every one sealed): every package with a component's manifest that has code (a host or a page half),
// read from the packages themselves, so that a new one is kept to the rules below from its first commit and no list is
// edited for it.
const COMPONENTS = PACKAGES.filter(({ p }) => p.kuraa && (p.kuraa.host || p.kuraa.page));
// What depends on a component kit and is neither a component nor the core (references-file, a host test's provider of
// References from a file, 0426 Q11): held to a feature's rules, and never imported by the core.
const FEATURE_CODE = PACKAGES.filter(({ dir, p }) => COMPONENT_KITS.some((k) => k in (p.dependencies ?? {})) && !COMPONENTS.some((c) => c.dir === dir) && !CORE_USES_CONTRACT.includes(dir));
// The features (0082, 0091): the components whose manifest brings some, and that code.
const FEATURES = [...COMPONENTS.filter(({ p }) => p.kuraa.brings?.features?.length), ...FEATURE_CODE].map(({ dir }) => dir);
// A feature's host half may use run-kit's services and their types (0196 §5, step 10: the person's reference libraries
// and devices, as the run contract defines them), reached through ctx.service, never the core's own modules.
const featureCore = restrict([...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@codemirror/*'], 'Features reach the core only through the kits, @kuraa-writer/feature-kit, host-kit and page-kit (and the kernel, format-kit, feature-ui and formats; run-kit for the services it defines).');
const featureClient = merge(
  restrict([...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*', 'node:*'], 'A feature’s client half runs in the browser, and reaches the client only through @kuraa-writer/page-kit.'),
  restrict(['@kuraa-writer/host-kit'], 'A feature’s page half is written against @kuraa-writer/page-kit (and feature-kit, which both halves share), never the host half’s kit (0434).'),
);
// The core imports no feature: whoever starts it passes them. Their contract
// (the kits) and what they draw with (@kuraa-writer/feature-ui) it may. A point the shell gathers (its views, 0424)
// is the shell's, in page-kit: no component's contract is the core's to read.
const noFeatures = { 'no-restricted-imports': ['error', { patterns: [{ regex: `^@kuraa-writer/(${[...FEATURES, 'own-components'].join('|')}|feature-(?!(kit|ui)(/|$))[^/]+)(/.*)?$`, message: 'The core imports no feature: whoever starts it passes them (Kuraa\'s programs, @kuraa-writer/own-components: 0841). Their contract, @kuraa-writer/feature-kit, and @kuraa-writer/feature-ui, it may.' }] }] };
// Every component is sealed (0424, 0426 §3). Of Kuraa's, it imports only what is shared with every component
// (the host's table, shared-modules.json, the modules not `published: false`): a page half the page's, a host half
// the host's, as one from elsewhere has; another component only through what the table shares of it (its contract), the
// rest through its frame and ctx, its drags through ctx.drag and ctx.files. Its test
// (dev/tools/component-test/test/sealed.test.ts) builds it as a third party would and checks the bundle.
const SHARED = JSON.parse(readFileSync(new URL('./core/host/shared-modules.json', import.meta.url), 'utf8')).modules.filter((m) => m.published !== false);
const sealedTo = (side) => {
  const allowed = SHARED.filter((m) => m[side] && m.name.startsWith('@kuraa-writer/')).map((m) => m.name.slice('@kuraa-writer/'.length).replace(/\./g, '\\.'));
  const where = side === 'page' ? 'a page half imports only what the page shares with every component (@kuraa-writer/page-kit, feature-kit, the other kits the page shares, @kuraa-writer/feature-ui, the editor’s and the components’ contracts the page shares)' : 'a host half imports only what the host shares with every component (@kuraa-writer/host-kit, feature-kit, run-kit, format-kit, text-type, the components’ contracts the host shares)';
  return { 'no-restricted-imports': ['error', { patterns: [
    { regex: `^@kuraa-writer/(?!(${allowed.join('|')})$)`, message: `Every component is sealed (0426): of Kuraa, ${where}, and reaches the rest through its frame and ctx.` },
  ] }] };
};
const noPragmatic = restrict(['@atlaskit/pragmatic-drag-and-drop*'], 'A sealed component drags and drops through ctx.drag (0426 H4), and files through ctx.files.dragFile and ctx.files.dropTarget (0424): the page’s one copy of what drags.');
// Each half's files are those it reaches from its entry by relative imports (dev/scripts/sealed-reach.mjs), a type's import
// (`import type`) not among them.
const SEALED = COMPONENTS.map(({ dir, at, p }) => {
  const root = fileURLToPath(new URL(`./${at}/`, import.meta.url));
  const rel = (files) => [...files].map((f) => `${at}/${relative(root, f)}`);
  // A manifest that names what its build makes (the template's `./dist/host.js`, as one from elsewhere publishes it) is
  // read from what the build starts from, `src/host.ts`, `src/client.ts` (dev/tools/component-template/build.mjs).
  const source = (entry) => entry.replace(/^(\.\/)?dist\/(.*)\.js$/, './src/$2.ts');
  const page = p.kuraa.page ? reachedFrom(root, source(p.kuraa.page)) : new Set();
  const host = p.kuraa.host ? reachedFrom(root, source(p.kuraa.host)) : new Set();
  // Its contract held to the sides the table shares it on (0426 H3: a contract of the page's points the page's alone);
  // one not in the table, to both.
  const shared = SHARED.find((m) => m.name === `@kuraa-writer/${dir}/contract`);
  const contract = shared ? ['page', 'host'].filter((s) => shared[s]) : ['page', 'host'];
  return { at, page: rel([...page].filter((f) => !host.has(f))), host: rel([...host].filter((f) => !page.has(f))), contract };
});

// What the host core may not import (its blocks below).
// What the host asks of a runtime that one has and another may not, each through one module of its own (0221's step 4, 0321).
const noCrypto = restrict(['node:crypto', 'crypto'], "The host's cryptography goes through its one interface, src/base/crypto.ts (0321): Node's on a computer, Bare's on a phone.");
const noPrograms = restrict(['node:child_process', 'child_process'], 'The host starts programs only through ./programs.ts (0321), which says where none starts (a phone).');
// The kernel's one entry brings all of it, file names with date-fns among it: the sync core takes it by
// part (0601 §5 step 3).
const KERNEL_BY_PART = { name: '@kuraa-writer/kernel', allowTypeImports: true, message: 'The sync core takes the kernel by part (@kuraa-writer/kernel/signed, /references, /semantics, /merge: 0601 §5 step 3), not its entry, which brings all of it; its types are free.' };
const hostCore = [
  restrict(['@kuraa-writer/client*'], 'host never imports client; they meet over HTTP and WebSocket.'),
  restrict(['@kuraa-writer/engine-*', '@kuraa-writer/env-*', '@kuraa-writer/tool-*', '@kuraa-writer/render-*', '@kuraa-writer/sync-*'], 'The host imports no feature that runs code (a renderer gives its render page\'s programs as its `page`, 0426 H7); the program that starts it passes them.'),
  restrictRegex(FORMAT_PACKAGE, 'The host reaches a format only through its type (DocumentType, ShownType: decision 0207), never its package; whoever starts it gives the list.'),
  noFeatures,
  noYjs,
];

// Points of two kinds (0468): the old forms refused in Kuraa's own code (below), for every package and the peer layer.
const POINTS_SYNTAX = [
  { selector: "CallExpression[callee.property.name='service'][arguments.0.type='Literal']", message: 'Ask for a service by its service point’s token (ctx.service(KURAA_DOCUMENTS)), not by its name (0468).' },
  { selector: "Property[key.name='services'] > ObjectExpression", message: 'Offer services as offers (services: [offer(POINT, service)]), not as a map of names (0468).' },
  ...['extensionPoint', 'ExtensionPoint'].map((name) => ({ selector: `Identifier[name='${name}']`, message: 'contributionPoint / ContributionPoint: the old names are kept only for components made before 0468.' })),
];

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'test-results/**', 'playwright-report/**', 'apps/tauri/vendor/**', 'apps/tauri/build/**', 'apps/tauri/src-tauri/target/**', 'apps/tauri/src-tauri/binaries/**', 'apps/tauri/src-tauri/staged/**', 'apps/tauri/src-tauri/gen/**', 'apps/ios/build/**', 'apps/notes-ios/build/**', 'apps/notes-mac/.build/**', 'apps/notes-mac/.build-jsc/**', 'apps/notes-mac/probe/.build*/**', '.dev-workspaces/**', 'dev/tests/e2e-released-*/**', '.claude/worktrees/**', 'docs/spikes/*/out/**', 'docs/spikes/*/mwe/**', 'core/git-native/build/work/**', 'contracts/compat/declarations/**', 'dev/tools/component-test/frozen/*/built/**', 'core/own-components/made/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // The client's components: Vue single-file components, their scripts in TypeScript.
  ...pluginVue.configs['flat/essential'],
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'], sourceType: 'module' } },
    rules: {
      'vue/multi-word-component-names': 'off',
      'no-undef': 'off', // TypeScript checks names
      // A colour bound as `backgroundColor`, never the `background` shorthand (L5, 0613): a string that came from someone
      // else and is not a colour (`url(…)`) is then dropped, not fetched by everyone who sees it.
      'vue/no-restricted-syntax': ['error', {
        selector: "VAttribute[directive=true][key.name.name='bind'][key.argument.name='style'] Property[key.name='background']:not([value.type='Literal'])",
        message: 'Bind a colour as backgroundColor, not background: a string not a colour (url(…)) is then dropped, not fetched (0613, L5).',
      }],
    },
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
    files: ['core/kernel/src/**'],
    ignores: ['core/kernel/src/node/**'],
    rules: merge(
      restrict(['@kuraa-writer/*', '../*', './node/*'], 'kernel imports nothing else from this repository, nor its own Node half (src/node).'),
      restrict(['prosemirror-state', 'prosemirror-view', 'node:*', 'fs', 'path'], 'kernel has no DOM or Node APIs, but in its Node half (src/node).'),
      noYjs,
    ),
  },
  {
    // The kernel's Node half (1000 R3): what the host and the kits that run on Node share of the disk, the one
    // confinement of a workspace path and the one way to write a file whole. Node's APIs, and nothing else of the
    // repository nor of the kernel's other half (a page takes the kernel, and never this).
    files: ['core/kernel/src/node/**'],
    rules: merge(restrict(['@kuraa-writer/*', '../*', 'prosemirror-state', 'prosemirror-view'], 'the kernel’s Node half imports nothing else from this repository.'), noYjs),
  },
  {
    // A format's core (schema, parser, serializer) runs on the host too: headless.
    files: ['components/format-pandoc/src/**', 'components/format-rmarkdown/src/**', 'components/format-text/src/**', 'components/format-pdf/src/**', 'components/format-image/src/**', 'components/format-epub/src/**', 'components/format-webpage/src/**'],
    ignores: ['components/format-*/src/component.ts', 'components/format-pandoc/src/editor-contract.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*'], 'Format packages (and the formats list) import kernel and other format packages only.'),
      restrict(['prosemirror-state', 'prosemirror-view', 'prosemirror-transform', '@codemirror/*', 'vue', 'node:*'], 'Format packages use prosemirror-model only and run headless.'),
      restrict(['./editor', './editor/*', '../editor/*', '@kuraa-writer/*/editor', './view', './view/*', '../view/*', '@kuraa-writer/*/view', '@kuraa-writer/format-kit'], "A format's core must not load its editor or view module: the host loads the core."),
      noYjs,
    ),
  },
  {
    // Kuraa's own components as the programs pass them (0841): their halves sorted by what their manifests say, read
    // through the kits as the host's loader reads a component's; never the core.
    files: ['core/own-components/src/**'],
    rules: merge(restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*', 'vue', 'node:*'], 'Kuraa\'s own components are sorted through the kits alone: the programs pass them to the core.'), noYjs),
  },
  {
    // A format as a component (0333): its host half, the type made with format-kit's defineFormat, as a format from
    // elsewhere gives it. Still headless: no editor or view module, nothing of the browser's or Node's.
    files: ['components/format-*/src/component.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*'], 'Format packages import kernel, format-kit and other format packages only.'),
      restrict(['prosemirror-state', 'prosemirror-view', 'prosemirror-transform', '@codemirror/*', 'vue', 'node:*'], 'A format’s host half runs headless.'),
      restrict(['./editor', './editor/*', '../editor/*', '@kuraa-writer/*/editor', './view', './view/*', '../view/*', '@kuraa-writer/*/view'], "A format's host half must not load its editor or view module."),
      noYjs,
    ),
  },
  {
    // A format's editor module (and the list of them): what the format does in the
    // browser editor. ProseMirror's editing code is allowed; the session, host and
    // client are not, and the module talks to the client only through format-kit.
    // format-pandoc's editor contract (0428 §7) is its editor module's extension point.
    files: ['components/format-*/src/editor/**', 'components/format-pandoc/src/editor-contract.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*'], 'Editor modules reach the client only through @kuraa-writer/format-kit.'),
      restrict(['@codemirror/*', 'vue', 'node:*'], 'Editor modules use ProseMirror only.'),
      noYjs,
    ),
  },
  {
    // Two parts of an editor module draw beside the editor (0298): the header form in Document settings, with Vue as a
    // view module draws, and the Source view's look, with the page's CodeMirror.
    files: ['components/format-*/src/editor/header-form/**', 'components/format-*/src/editor/source.ts', 'components/format-*/src/editor/source-language.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*'], 'Editor modules reach the client only through @kuraa-writer/format-kit.'),
      restrict(['node:*'], 'Editor modules run in the page.'),
      noYjs,
    ),
  },
  {
    // A shown type's view module (0198): how its files are drawn in the browser. It may draw
    // with Vue and @kuraa-writer/feature-ui; it reaches the client only through format-kit's FormatView.
    files: ['components/format-*/src/view/**'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/feature-kit*'], 'View modules reach the client only through @kuraa-writer/format-kit.'),
      restrict(['@codemirror/*', 'prosemirror-*', 'node:*'], 'View modules draw a file; they do not edit one.'),
      noYjs,
    ),
  },
  {
    // Office documents (0219): a shown type (its core and its engine's shapes, loaded by the host and the client:
    // headless), its view module (the browser), and its format service in the host (its host half's, 0428 §6, Node).
    files: ['components/format-office/src/index.ts', 'components/format-office/src/engine/protocol.ts'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/run-kit', '@kuraa-writer/kernel'], "The office format's core and its engine's shapes import format-kit's types only (sealed, 0426)."),
      restrict(['vue', 'node:*', '@codemirror/*', 'prosemirror-*'], "The office format's core runs on the host and in the page."),
      restrict(['./view', './view/*', '../view/*', './service', './service.js', './download', './download.js'], "The office format's core loads neither its view nor its service."),
      noYjs,
    ),
  },
  {
    files: ['components/format-office/src/view/**'],
    rules: merge(
      restrict(['@kuraa-writer/session*', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/feature-kit*', '@kuraa-writer/run-kit'], 'View modules reach the client only through @kuraa-writer/format-kit.'),
      restrict(['@codemirror/*', 'prosemirror-*', 'node:*'], 'View modules draw a file; they do not edit one as text.'),
      noYjs,
    ),
  },
  {
    files: ['components/format-office/src/service.ts', 'components/format-office/src/download.ts', 'components/format-office/src/png.ts', 'components/format-office/src/format-component.ts', 'components/format-office/src/engine/host-engine.ts', 'components/format-office/src/engine/worker-script.ts'],
    rules: merge(
      restrict(['@kuraa-writer/client*', ...HOST, '@kuraa-writer/run-kit*', 'vue', '@codemirror/*', 'prosemirror-*'], "A format's service depends on @kuraa-writer/format-kit only (its /host, 0428 §6)."),
      restrictRegex('^@kuraa-writer/format-(?!kit(/host)?$)', "A format's service depends on @kuraa-writer/format-kit only (its /host, 0428 §6)."),
      noYjs,
    ),
  },
  {
    // What runs code and its kit: host side (Node), never the client or editor. Engines (languages), environments
    // (places to run) and tools (toolchains) are separate features (0427 §6) that meet only through
    // @kuraa-writer/run-kit: none imports another.
    files: ['contracts/run-kit/src/**', 'components/engine-*/src/**', 'components/env-*/src/**', 'components/tool-*/src/**', 'components/sync-*/src/**'],
    rules: merge(
      restrict(['@kuraa-writer/client*', ...HOST, '@kuraa-writer/format-kit', '@kuraa-writer/format-*', 'vue', '@codemirror/*', 'prosemirror-*'], 'What runs code depends on @kuraa-writer/run-kit and feature-kit only.'),
      restrict(['@kuraa-writer/engine-*', '@kuraa-writer/env-*', '@kuraa-writer/tool-*', '@kuraa-writer/sync-*'], 'Engines, environments, tools and syncs meet only through @kuraa-writer/run-kit.'),
      noYjs,
    ),
  },
  {
    // Features (0082, 0091) and their contract: a host half and a client half that meet the core only
    // through the kits (and draw with @kuraa-writer/feature-ui). No Yjs (the session gives rooms'
    // state as JSON and anchors), no host, client or session. A feature may use Vue inside its own
    // package (0087); the contract may not.
    files: ['contracts/{feature,host,page,platform}-kit/src/**'],
    rules: merge(featureCore, noYjs),
  },
  // What reads the feature contract and is no component (references-file, a host test's): a feature's rules.
  ...FEATURE_CODE.map(({ at }) => ({ files: [`${at}/src/**`], rules: merge(featureCore, noYjs) })),
  {
    // The kits (0434): free of any framework, and of the core. feature-kit, what every component shares, names no other
    // kit; host-kit names neither the page's kit nor the platform's (a host-only component depends on feature-kit and
    // host-kit alone); a theme's and a language pack's kits name no kit at all (their authors depend on them alone).
    files: ['contracts/{feature,host,page,platform,theme,language}-kit/src/**'],
    rules: merge(restrict(['vue', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], 'The kits are free of any framework, and of the core.'), noYjs),
  },
  {
    files: ['contracts/feature-kit/src/**'],
    rules: merge(restrict(['vue', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], 'The kits are free of any framework, and of the core.'), restrictRegex('^@kuraa-writer/(?!kernel(/|$))', 'feature-kit, what every component shares, takes from the kernel alone: no other kit (0434).'), noYjs),
  },
  {
    files: ['contracts/host-kit/src/**'],
    rules: merge(restrict(['vue', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*', 'prosemirror-state', 'prosemirror-view'], 'The kits are free of any framework, and of the core.'), restrictRegex('^@kuraa-writer/(?!(kernel|feature-kit)(/|$))', 'host-kit takes from feature-kit and the kernel alone, so that no change to the page, the shell or the platform reaches a host-only component (0434).'), noYjs),
  },
  {
    // The core's routes (0831 R10e): what a workspace's host answers and its page asks, imported by both, so free of
    // either; their shapes said by types (the host checks what it is sent by schemas of its own), the kits' types among them.
    files: ['core/core-routes/src/**'],
    rules: merge(restrict(['vue', 'node:*', 'zod', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@codemirror/*', 'prosemirror-*'], 'The core’s routes are what the host and the page share: plain definitions, free of either.'), noYjs),
  },
  {
    files: ['contracts/{theme,language}-kit/src/**'],
    rules: merge(restrict(['vue', 'node:*', '@codemirror/*', 'prosemirror-*'], 'A pack’s kit is plain data and its checks.'), restrictRegex('^@kuraa-writer/(?!kernel/points$)', 'A theme’s or a language pack’s kit depends on no other kit (0434): its author installs it alone. Of the kernel, built in, it takes a point’s version alone (0792 R7).'), noYjs),
  },
  {
    // A feature's client half (and what it draws, its .vue files) runs in the browser.
    files: ['contracts/feature-kit/src/index.ts', 'contracts/feature-kit/src/extensions.ts'],
    rules: merge(featureClient, noYjs),
  },
  {
    // The page part's kit (0434): what a page half is written against, in the browser, free of any framework; ProseMirror's
    // types only through prosemirror-kit (0434 §6), so that a ProseMirror major is that kit's alone.
    files: ['contracts/page-kit/src/**'],
    rules: merge(featureClient, restrict(['vue'], 'The kits are free of any framework, and of the core.'), restrictRegex('^prosemirror-', 'page-kit names ProseMirror’s types only through @kuraa-writer/prosemirror-kit (0434 §6): its `EditorView`, `ProseMirrorRoom`, `FormatEditor`.'), noYjs),
  },
  // Each component's (every one sealed, 0426 §3), after the blocks above, so that its rules are these: a file that only its page half
  // reaches the page's, one only its host half reaches the host's, and any other (both reach it, or neither) both; its
  // contract (others' halves read it) the sides the table shares it on, and plain data and pure functions.
  ...SEALED.flatMap(({ at, page, host, contract }) => [
    { files: [`${at}/src/**`], rules: merge(featureClient, featureCore, noYjs, noPragmatic, sealedTo('page'), sealedTo('host')) },
    ...(page.length ? [{ files: page, rules: merge(featureClient, noYjs, noPragmatic, sealedTo('page')) }] : []),
    ...(host.length ? [{ files: host, rules: merge(featureCore, noYjs, noPragmatic, sealedTo('host')) }] : []),
    { files: [`${at}/src/contract.ts`], rules: merge(restrict(['vue', 'node:*', '@codemirror/*'], 'A component’s contract is plain data and pure functions: no framework, no Node, no core (decision 0146).'), noYjs, noPragmatic, ...contract.map(sealedTo)) },
  ]),
  // format-pandoc's Source view look (0428 §1, FormatPage.source), sealed (0426 step 6): CodeMirror's language, tags and
  // decorations, which the page shares (@codemirror/* in feature-kit's table), as the editor's Source view takes them;
  // its language a module of its own, loaded when first shown (0910).
  {
    files: ['components/format-pandoc/src/editor/source.ts', 'components/format-pandoc/src/editor/source-language.ts'],
    rules: merge(restrict(['node:*'], 'The Source view’s look runs in the browser.'), noYjs, noPragmatic, sealedTo('page')),
  },
  // The editor of text documents (0423 steps 4 and 5, §7, §8), sealed: its page part is all of it, with a sealed page
  // half's rules, after its blocks above, and CodeMirror its own (its Source view, code blocks, past versions' source)
  // as no other component's (the page shares it, @codemirror/* in the host's table).
  {
    files: ['components/text-editor/src/**'],
    rules: merge(restrict(['node:*'], 'The editor’s page part runs in the browser.'), noYjs, noPragmatic, sealedTo('page')),
  },
  {
    // The editor's points (0417 §1, 0418 §3): types and tokens, used by components' halves and by the client; the
    // editor itself is @kuraa-writer/text-editor (0423 step 5).
    files: ['core/editor/src/**'],
    rules: merge(restrict(['vue', 'node:*', ...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/run-kit', '@codemirror/*'], "The editor's contract is types and tokens: no framework, no Node, no core (0418 §3)."), noYjs, noFeatures),
  },
  {
    // What components draw with: the kernel's types, the DOM, and Vue for its components.
    files: ['contracts/feature-ui/src/**'],
    rules: merge(restrict([...HOST, '@kuraa-writer/client*', '@kuraa-writer/session*', '@kuraa-writer/feature-kit*', '@kuraa-writer/host-kit', '@kuraa-writer/page-kit', '@kuraa-writer/run-kit', 'node:*', '@codemirror/*', 'prosemirror-*'], 'feature-ui is what components draw with: it knows no feature and no part of the core.'), noYjs),
  },
  {
    // The format contract (0196, step 7): its types, and the kernel's it gives (built into it). Since 0245 it gives no
    // format's: the type of lines is @kuraa-writer/text-type's.
    files: ['contracts/format-kit/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!kernel(/|$))', message: 'format-kit is the format contract: it takes from the kernel alone, its entry and its parts (0245, 0630).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*'], 'format-kit is the format contract: it takes from the kernel alone (0245).'),
      noYjs,
    ),
  },
  {
    // It imports no ProseMirror editor package (0428 §7): a host half on Bare and a feature reading a type's `semantics`
    // load nothing of an editor. ProseMirror's editor module is @kuraa-writer/prosemirror-kit's (0434 §6).
    files: ['contracts/format-kit/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!kernel(/|$))', message: 'format-kit is the format contract: it takes from the kernel alone, its entry and its parts (0245, 0630).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*'], 'format-kit is the format contract: it takes from the kernel alone (0245).'),
      restrict(['prosemirror-state', 'prosemirror-view'], "format-kit imports no ProseMirror editor package (0428 §7): the editor module is @kuraa-writer/prosemirror-kit's (0434 §6)."),
      noYjs,
    ),
  },
  {
    // ProseMirror's editor module (0434 §6): ProseMirror's types, on format-kit's and the kernel's alone.
    files: ['contracts/prosemirror-kit/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!(kernel|format-kit)$)', message: 'prosemirror-kit takes from format-kit and the kernel alone (0434 §6).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*'], 'prosemirror-kit is ProseMirror’s editor module: no framework, no Node.'),
      noYjs,
    ),
  },
  {
    // The type of lines (0245): published and shared by name, as the contracts are; built on the kernel alone.
    files: ['contracts/text-type/src/**'],
    rules: merge(
      { 'no-restricted-imports': ['error', { patterns: [{ regex: '^@kuraa-writer/(?!kernel$)', message: 'The type of lines takes from the kernel alone (0245).' }] }] },
      restrict(['vue', 'node:*', '@codemirror/*', 'prosemirror-state', 'prosemirror-view'], 'The type of lines runs headless, with prosemirror-model alone.'),
      noYjs,
    ),
  },
  {
    // The host core knows no language, no format, no place to run code and no online copy: the features and formats that
    // give them are passed in by whoever starts it (the command line, apps/kuraa's host-cli.ts since 0633 and 0838; the
    // desktop app, the phone, the server and its server devices; tests, through core/host/test/kuraa-host.ts: 0634).
    files: ['core/host/src/**'],
    ignores: ['core/host/src/base/crypto.ts', 'core/host/src/programs.ts'],
    rules: merge(...hostCore, noCrypto, noPrograms),
  },
  {
    // Its interfaces to what a runtime may have or lack (0321): the one module of the host's that asks a runtime's
    // crypto itself, and the one that starts programs.
    files: ['core/host/src/base/crypto.ts'],
    rules: merge(...hostCore, noPrograms),
  },
  {
    files: ['core/host/src/programs.ts'],
    rules: merge(...hostCore, noCrypto),
  },
  {
    // The peer layer, the sync core (0601 §5): it is given a host as SyncHost, what it asks of one, and takes nothing
    // of host.ts, nor anything it would bring with it (the formats, the session server, the HTTP server, the hub).
    // Live editing across devices (rooms.ts) is the host's, given to the peer layer (PeerRooms), which takes of it, and
    // of the session server, types alone.
    files: ['core/host/src/peers/**'],
    ignores: ['core/host/src/peers/rooms.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { paths: [
        { name: '../host.js', message: 'The peer layer is given a host as SyncHost (sync-host.ts, 0601 §5 step 6), what it asks of one, and takes nothing of host.ts, not even its type: a value where it is made (merging.ts), what it asks of the host in SyncHost.' },
        { name: '../budget.js', allowTypeImports: true, message: 'The budget brings the feature kit’s budgets and the platform kit’s device facts: the peer layer reads the core’s paces in paces.ts, and the budget through SyncHost (0601 §5 step 6).' },
        { name: '../integrate.js', allowTypeImports: true, message: 'Bringing work into the working tree is the host’s (Host.bringBranch, with its rooms): the peer layer takes its types alone (0601 §5 step 2); describeOutcome is merging.ts’s.' },
        { name: './rooms.js', allowTypeImports: true, message: 'Live editing across devices is the host’s (Host.peerRooms), given to the peer layer as PeerRooms (0601 §5 step 2): the peer layer takes its types alone.' },
        { name: '@kuraa-writer/session/server', allowTypeImports: true, message: 'The session server is live editing’s, the host’s (0601 §5 step 2): the peer layer takes its types alone.' },
        KERNEL_BY_PART,
        { name: '../deviceData.js', allowTypeImports: true, message: 'The data each device keeps for components is the host’s (deviceData.ts), given to the peer layer as PeerData and carried on the channel it gives (data.ts, 0601 §5 step 5): the peer layer takes its types alone.' },
        { name: '@kuraa-writer/host-kit', allowTypeImports: true, message: 'The host kit is the components’ (their host parts), and brings its credentials and the kernel’s entry: the peer layer takes its types alone (0601 §5 step 5).' },
        { name: '../settings.js', allowTypeImports: true, message: 'The settings are the host’s, and bring its runner and the run kit with them (0601 §5 step 4): the peer layer takes their types alone; what it keeps of a device (DEVICE_NAME_MAX) is its own (config.ts).' },
        { name: '@kuraa-writer/feature-kit', allowTypeImports: true, message: 'The feature kit is the components’; the peer layer takes its types alone (0601 §5 step 3): ownerOf is the kernel’s (@kuraa-writer/kernel/references).' },
        { name: '@kuraa-writer/feature-kit/workspace', allowTypeImports: true, message: 'A workspace’s components are the host’s: the peer layer takes their types alone (0601 §5 step 3).' },
        { name: '../index.js', allowTypeImports: true, message: 'The host’s entry brings all of it: the peer layer takes what it needs from the module that has it (0601 §5).' },
      ], patterns: [
        { group: ['@kuraa-writer/host-kit/*'], allowTypeImports: true, message: 'The host kit is the components’ (their host parts): the peer layer takes its types alone (0601 §5 step 5).' },
        ...PEERS_BOUNDARY,
      ] }],
    },
  },
  {
    // The sync core's leaf (0792 R2): what the host and the peer layer share (crypto, keys, files, one step at a time,
    // a space's refs), taking nothing of either but the shapes of what is read (shapes.ts), so both may take it.
    files: ['core/host/src/base/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { patterns: [
        { regex: '^\\.\\./(?!peers/shapes\\.js$)', message: 'src/base is the sync core’s leaf (0792 R2, 0831 R10a): it takes nothing of the rest of the host or of the peer layer (peers/shapes.ts aside), so that both may take it.' },
      ] }],
    },
  },
  {
    // The peer layer's way in (1000 S2). The notes host's, and what the sync core merges by, with their own rules below.
    files: ['core/host/src/**'],
    ignores: ['core/host/src/peers/**', 'core/host/src/base/**', ...PEERS_PAST_THE_FACE],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns: [PEERS_BY_THE_FACE] }] },
  },
  {
    // What the sync core merges by (0601 §2), taken from the kernel by part, as the peer layer takes it, and the
    // workspace's own files' names from the feature kit, where they are made, not the host kit, which brings its
    // credentials and the kernel's entry (0601 §5 step 4).
    files: ['core/host/src/merging.ts', 'core/host/src/featureFiles.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { paths: [
      KERNEL_BY_PART,
      { name: '@kuraa-writer/host-kit', allowTypeImports: true, message: 'Merging takes the workspace’s names from the feature kit, where they are made (0601 §5 step 4): the host kit brings its credentials and the kernel’s entry.' },
    ], patterns: [PEERS_BY_THE_FACE] }] },
  },
  {
    // The notes app's host (0601): the sync core and its own few parts, none of Kuraa's host but what it shares.
    files: ['core/host/src/notes-host.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { paths: [
      { name: './host.js', message: 'The notes host is a host of its own on the sync core (0601): nothing of Kuraa’s host.ts, which brings the formats, the sessions and the server.' },
      { name: './index.js', message: 'The notes host is a host of its own on the sync core (0601): not the host package’s entry, which brings all of Kuraa’s host.' },
      { name: './integrate.js', allowTypeImports: true, message: 'The notes host brings work in by itself, merged by mergeJudged (merging.ts), with no rooms (0601).' },
      { name: './deviceData.js', allowTypeImports: true, message: 'The notes host keeps no device data for components: it has none (0601).' },
      { name: './settings.js', allowTypeImports: true, message: 'The notes host has no settings of Kuraa’s, which bring the runner (0601).' },
      { name: './budget.js', allowTypeImports: true, message: 'The notes host spends what it likes: no budget, which brings the platform kit (0601).' },
      { name: '@kuraa-writer/session/server', allowTypeImports: true, message: 'The notes host has no live editing (0601).' },
      { name: '@kuraa-writer/host-kit', allowTypeImports: true, message: 'The notes host loads no components (0601).' },
      { name: '@kuraa-writer/run-kit', allowTypeImports: true, message: 'The notes host runs nothing (0601).' },
      { name: '@kuraa-writer/feature-kit', allowTypeImports: true, message: 'The notes host loads no components (0601): their kit’s types alone.' },
      KERNEL_BY_PART,
    ], patterns: [PEERS_BY_THE_FACE] }] },
  },
  {
    files: ['core/host/src/peers/rooms.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', { paths: [{ name: '../host.js', message: 'Live editing across devices is given what it asks of the host as RoomsHost (0792 R2), and takes nothing of host.ts, not even its type.' }], patterns: PEERS_BOUNDARY }],
    },
  },
  {
    files: ['apps/kuraa/src/host-cli.ts'],
    rules: merge(restrict(['@kuraa-writer/client*'], 'host never imports client; they meet over HTTP and WebSocket.'), noYjs),
  },
  {
    files: ['core/client/src/**'],
    rules: merge(
      restrict([...HOST, 'node:*'], 'client never imports host; they meet over HTTP and WebSocket.'),
      restrict(['@kuraa-writer/own-components*', '@kuraa-writer/blocks-*'], 'The client is given its formats and block renderers by its shell (AppProps: types, formats, blocks), as it is given features: decision 0242.'),
      restrictRegex(FORMAT_PACKAGE, 'The client is given its formats and block renderers by its shell (AppProps: types, formats, blocks), as it is given features: decision 0242.'),
      noFeatures,
      noYjs,
    ),
  },
  {
    // The web shell: the client with the standard types, editor modules and features.
    files: ['apps/web/src/**'],
    rules: merge(restrict([...HOST, 'node:*'], 'client never imports host; they meet over HTTP and WebSocket.'), noYjs),
  },
  {
    files: ['apps/tauri/src/**'],
    rules: noYjs,
  },
  {
    // The session is engine-neutral (0627): Yjs rooms, presence, acknowledgements, room messages and the generic feature
    // channel. ProseMirror's binding is @kuraa-writer/session-prosemirror; the runs' records are the run broker's words.
    files: ['core/session/src/**'],
    rules: sessionNeutral,
  },
  {
    files: ['core/session/src/client.ts'],
    rules: merge(restrict(['@hocuspocus/server', 'node:*'], 'The session client entry runs in the browser.'), noFeatures, sessionNeutral),
  },
  {
    // ProseMirror's binding (0627): what the page and the host share of it (index.ts), and the page's half, run in the
    // browser; the host's half is ./server.
    files: ['core/session-prosemirror/src/index.ts', 'core/session-prosemirror/src/client.ts', 'core/session-prosemirror/src/presence.ts', 'core/session-prosemirror/src/undoSteps.ts'],
    rules: merge(restrict(['@hocuspocus/server', 'node:*', '@kuraa-writer/session/server'], 'ProseMirror’s binding on the page runs in the browser: its host half is ./server.'), noFeatures),
  },
  {
    // What the app and its components keep in the browser is the person's (0173): through browserStorage(), kept
    // apart for each person signed in to a server and not at all on a shared computer, never the browser's own.
    // Those that keep an IndexedDB database of their own open it by the name browserStorage().database() gives (the
    // rooms' cache; a person's own themes' fonts, 0212).
    files: ['{core,contracts,components}/*/src/**', 'dev/tools/*/src/**', 'dev/tests/fixtures/*/src/**'],
    ignores: ['contracts/feature-kit/src/storage.ts', 'core/session/src/client.ts', 'core/client/src/themeFonts.ts'],
    rules: {
      'no-restricted-globals': ['error', ...['localStorage', 'sessionStorage', 'indexedDB'].map((name) => ({ name, message: 'Keep things in the browser through browserStorage() (@kuraa-writer/feature-kit/storage: decision 0173), so each person’s are their own.' }))],
      'no-restricted-properties': ['error', ...BROWSER_STORAGE],
    },
  },
  {
    // The one place a secret key signs, opens what was sealed to it or seals with a space's key (0743, step 1): the
    // signer (signerCore.ts in the host; signer.ts asks it), which reads each ask before it answers, and which the
    // later steps move out of the host's process. With the rule above.
    files: ['core/host/src/**', 'core/server/src/**', 'apps/kuraa/src/**'],
    ignores: ['core/host/src/signerCore.ts'],
    rules: { 'no-restricted-properties': ['error', ...BROWSER_STORAGE, ...SECRET_KEY_USE] },
  },
  {
    // Files written whole (0818): the host's, the server's and the program's, all but their tests.
    files: ['core/host/src/**/*.ts', 'core/server/src/**/*.ts', 'apps/kuraa/src/**/*.ts', 'core/kernel/src/node/**/*.ts'],
    ignores: ['**/*.test.ts'],
    plugins: { kuraa: kuraaRules },
    rules: { 'kuraa/write-whole': 'error', 'kuraa/read-not-absent': 'error' },
  },
  {
    // Points of two kinds (0468): Kuraa's own code asks for a service by its service point's token and offers one with
    // offer(), and names a contribution point by its name since 0468; the old forms stay for components made before it,
    // until each kit's next planned major (0434 §2). Tests may still try them.
    files: ['{core,contracts,components}/*/src/**', 'dev/tools/*/src/**', 'dev/tests/fixtures/*/src/**', 'apps/*/src/**'],
    ignores: ['contracts/feature-kit/src/extensions.ts'],
    rules: { 'no-restricted-syntax': ['error', ...POINTS_SYNTAX] },
  },
  {
    // The peer layer's way in (1000 S2) for what is imported as it is asked for, too, and for a type named in place. With
    // the rules above for everything.
    files: ['core/host/src/**'],
    ignores: ['core/host/src/peers/**', ...PEERS_PAST_THE_FACE],
    rules: { 'no-restricted-syntax': ['error', ...POINTS_SYNTAX,
      { selector: ':matches(ImportExpression, TSImportType) Literal[value=/^[.].*[^a-zA-Z]peers[^a-zA-Z](?!index[.]js$)/]', message: FACE_MESSAGE },
    ] },
  },
  {
    // The peer layer, the sync core (0601 §4): of a library whose entry holds the whole of it in one object, only what
    // it uses, so that a bundle of it (the notes host's) can leave out the rest. With the rules above for everything.
    files: ['core/host/src/peers/**'],
    rules: { 'no-restricted-syntax': ['error', ...POINTS_SYNTAX,
      { selector: "ImportDeclaration[source.value='zod'] > :matches(ImportSpecifier[imported.name='z'], ImportDefaultSpecifier)", message: 'import * as z from \'zod\': zod\'s `z` holds the whole of it (every locale, JSON Schema both ways), which no bundle can then leave out; a namespace import lets it keep only what is used (817 → 217 kB in the notes host, 0601 §4).' },
      { selector: "ImportDeclaration[source.value='semver'] > :matches(ImportDefaultSpecifier, ImportNamespaceSpecifier)", message: 'The functions used, by their files (semver/functions/compare.js): semver’s entry brings all of it, ranges too (73 → 19 kB in the notes host, 0601 §4).' },
    ] },
  },
  {
    // A type import that says so in full (`import type { X }`), not one inside braces (`import { type X }`): under
    // verbatimModuleSyntax the second leaves `import 'x'` behind, which loads the module, and with it what the rules
    // above keep out of the sync core and the notes host (0601 §5).
    files: ['core/host/src/peers/**', 'core/host/src/merging.ts', 'core/host/src/featureFiles.ts', 'core/host/src/notes-host.ts', 'core/host/src/outside-files.ts'],
    rules: { '@typescript-eslint/no-import-type-side-effects': 'error' },
  },
  {
    // Spikes: scripts run by hand to answer a question (in Node, a page, a probe), kept as its evidence, not code
    // the app runs; last, so that the rules above for everything give way here.
    files: ['docs/spikes/**'],
    rules: { 'no-undef': 'off', '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-unused-expressions': 'off', '@typescript-eslint/no-unused-vars': 'off', '@typescript-eslint/no-non-null-asserted-optional-chain': 'off' },
  },
);
