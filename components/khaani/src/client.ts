// Kuraa Khaani's page part (0570): a project's folder marked in the file tree and shown, when clicked, as its dashboard
// (a folder view offered for projects, and the only one for them: no corkboard, outline or text); a folder made a project, or an
// ordinary folder again, from its menu, or a new one made from the top level's (＋'s: Create Kuraa Khaani…, 0571); a project's documents coded with its codes alone (step 2: `coding.scopes`, the
// codes under its code); links to its concept maps made codes when asked (0589: `coding.links`); under a document's title, its
// star (1033), and an observation's field memos and a new one copied from it (0604: `editor.underTitle`). Each a contribution to its point (0417 §3).
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, feature-ui, Coding's and Graph's contracts, Vue) and its own files (yaml
// built in); its look is its own (`styles`, from styles.css, every class it draws starting "khaani-").
import { createApp, defineAsyncComponent, type Component } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, SHELL_MENUS_2, SHELL_SETTINGS, SHELL_TABS_2, type FeatureMenuItem, type FileMark } from '@kuraa-writer/page-kit';
import { CODE_LINKS, CODE_SCOPES } from '@kuraa-writer/coding/contract';
import { EDITOR_UNDER_TITLE } from '@kuraa-writer/editor/contract';
import { GRAPH_GROUPS } from '@kuraa-writer/graph/contract';
import { KIND, KIND_COLOUR, KIND_FIELD, KINDS } from './method.js';
import { CODES_PAGE, forgetNames, KIND_PAGE, LINE_PAGE } from './project.js';
import { UNMAKE_PROJECT } from './routes.js';
import { forget, linkedCode, load, makeProject, mapsChanged, onMapsChange, projectCodes, projectKnown, projectOf, projects } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';
import UnderTitle from './UnderTitle.vue';

// Loaded when first shown, not as the app starts (0910).
const Dashboard = defineAsyncComponent(() => import('./Dashboard.vue'));
const KhaaniSettings = defineAsyncComponent(() => import('./KhaaniSettings.vue'));
const KindPage = defineAsyncComponent(() => import('./KindPage.vue'));
const LinePage = defineAsyncComponent(() => import('./LinePage.vue'));
const CodesPage = defineAsyncComponent(() => import('./CodesPage.vue'));

/** Three nodes joined: the method's lines of work. */
const ICON = { paths: ['M2 4.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0', 'M11 4.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0', 'M6.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0', 'M5 4.5h6', 'M4.3 5.8l2.9 4.9', 'M11.7 5.8l-2.9 4.9'] };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

/** A view drawn in an element, with its props; how to take it away. */
function drawn(view: Component, props: Record<string, unknown>, element: HTMLElement): () => void {
  const app = createApp(view, props);
  app.mount(element);
  return () => app.unmount();
}

export const khaaniPage = definePage('khaani', (ctx) => {
  forget();
  forgetNames();
  void load(ctx);
  ctx.onMessage(() => {
    void load(ctx);
    mapsChanged();
  });
  return {
    contributes: [
      // A project seen whole: its next steps, its three lines of work.
      contribute(SHELL_TABS_2, {
        shows: 'folder',
        id: 'dashboard',
        label: S.dashboard,
        offers: (folder) => projects.value.has(folder),
        first: (folder) => projects.value.has(folder),
        // A project is its dashboard (as a set is its list, 0164): not a corkboard, an outline or one text too.
        only: (folder) => projects.value.has(folder),
        mount: (element, tab) => drawn(Dashboard, { ctx, tab }, element),
      }),
      // Each kind its own colour in the graph (0572 §1d), as the person's Groups would give it, after theirs.
      contribute(GRAPH_GROUPS, {
        label: S.graphGroups,
        groups: KINDS.map((k) => ({ query: `[${KIND_FIELD}:${k}]`, color: KIND_COLOUR[k], label: KIND[k].many })),
      }),
      // Under a document's title: its star (1033), and an observation's field memos, with a new one begun as its copy
      // (0604). Whether it is of a kind is known once drawn (its header); any other document's line takes no room.
      contribute(EDITOR_UNDER_TITLE, {
        id: 'under-title',
        shows: (path) => !!ctx.files.typeOf(path)?.header,
        mount: (element, document) => drawn(UnderTitle, { ctx, document }, element),
      }),
      // A line of work's own page, and a kind's (the dashboard's headings and its "N more…"): `showPage(id, { folder, line | kind, title })`.
      contribute(SHELL_TABS_2, { shows: 'page', id: LINE_PAGE, label: S.linePage, mount: (element, tab) => drawn(LinePage, { ctx, tab }, element) }),
      contribute(SHELL_TABS_2, { shows: 'page', id: KIND_PAGE, label: S.kindPage, mount: (element, tab) => drawn(KindPage, { ctx, tab }, element) }),
      // A project's codes managed (0609): renamed, arranged, merged as synonyms, split; each beside its concept map.
      contribute(SHELL_TABS_2, { shows: 'page', id: CODES_PAGE, label: S.codesPage, mount: (element, tab) => drawn(CodesPage, { ctx, tab }, element) }),
      // A project's documents coded with its codes: the code box offers those under the project's code, and makes new ones there.
      contribute(CODE_SCOPES, {
        within(path) {
          const folder = projectOf(path);
          return folder === null ? null : (projectCodes[folder] ?? null);
        },
      }),
      // Links to the project's concept maps, in its documents (0589): each stands for the code its map explains, to be made
      // one where it is, as a #tag can (Coding marks it); the map, naming no code yet, told the one given.
      contribute(CODE_LINKS, {
        linked: (path, href) => linkedCode(ctx, path, href),
        onChange: onMapsChange,
      }),
      contribute(SHELL_MENUS_2, {
        fileMenu(path): FeatureMenuItem[] {
          // The top level's (＋'s, 0571): a new project, made as a folder of its own, its name asked.
          if (path === '/') {
            return [{
              label: S.create,
              testid: 'context:create-khaani',
              makes: true,
              run: () => void (async () => {
                let asked = S.createAsk;
                let folder: string | undefined = '';
                while ((folder = (await ctx.window.ask(asked, folder, S.createOk))?.trim().replace(/^\/+|\/+$/g, ''))) {
                  if (await makeProject(ctx, folder, true)) return;
                  asked = S.createTaken(folder);
                }
              })(),
            }];
          }
          const folder = path.replace(/\/+$/, '');
          if (!path.endsWith('/') || !folder) return [];
          if (projects.value.has(folder)) {
            return [{
              label: S.unmake,
              testid: 'context:unmake-khaani',
              folderKind: 'unmake',
              run: () => void (async () => {
                if (!(await ctx.window.confirm(S.unmakeAsk(nameOf(folder)), S.unmakeOk))) return;
                try {
                  await ctx.route(UNMAKE_PROJECT, { query: { folder } });
                  projectKnown(ctx, folder, false);
                  ctx.files.changed();
                } catch (e) {
                  ctx.notify(ctx.explain(e).text, 'warn');
                }
              })(),
            }];
          }
          return [{ label: S.make, testid: 'context:make-khaani', folderKind: 'make', run: () => void makeProject(ctx, folder) }];
        },
      }),
      // Each project's library (0600), in Settings › Components › Kuraa Khaani: for everyone in the workspace, as its file is.
      contribute(SHELL_SETTINGS, { place: 'workspace', label: S.settings, mount: (element) => drawn(KhaaniSettings, { ctx }, element) }),
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          if (!path.endsWith('/')) return null;
          const folder = path.replace(/\/+$/, '');
          return projects.value.has(folder) ? { label: S.mark, icon: ICON, whole: true, testid: `mark:khaani:${folder}` } : null;
        },
      }),
    ],
    styles: STYLES,
    close() {
      forget();
      forgetNames();
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default khaaniPage;
