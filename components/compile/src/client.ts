// Compile's page part (0093; 0417 §3): Export… on every folder's menu (`shell.menus`), opening its dialog over the page
// (`shell.surfaces`, the dialog layer: not a panel kept open while writing, 0816) for that folder, where what goes in the
// book and which folders' names are headings are chosen. Its marks in the file tree (`kuraa.file-marks`): what is left out, faded; a folder with a title or format kept
// for it, a book; a folder with no heading, a struck H. What it knows of the workspace is asked as it comes into use,
// and again whenever its host half says it changed.
//
// Sealed (0426): it imports only what the page shares (the kit, Devices' contract, Vue) and its own files; its look is its
// own (`styles`, from styles.css, every class it draws starting "compile-", beside feature-ui's common ones). A book's
// documents are those whose type gives Pandoc's Markdown (its `interchange`), each joined through it, never read by its nodes.
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, KURAA_FILE_MARKS, SHELL_MENUS_2, SHELL_SURFACES_2, type FeatureMenuItem, type FileMark } from '@kuraa-writer/page-kit';
import { excludedBy, isBookDocument } from './settings.js';
import { forget, known, load, settingsOf, target } from './store.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const CompilePanel = defineAsyncComponent(() => import('./CompilePanel.vue'));

/** An H, struck through: a folder whose name is no heading in Compile. */
const NO_HEADING = { paths: ['M4.5 3.5v9', 'M11.5 3.5v9', 'M4.5 8h7', 'M2.5 13.5l11-11'] };
/** A book, open: a folder compiled as one. */
const BOOK = { paths: ['M8 4.5c-1.6-1.2-3.6-1.5-6-1.2v9c2.4-.3 4.4 0 6 1.2 1.6-1.2 3.6-1.5 6-1.2v-9c-2.4-.3-4.4 0-6 1.2z', 'M8 4.5v9'] };

/** Its surface's id: the feature's own. */
const SURFACE = 'compile';

export const compilePage = definePage('compile', (ctx) => {
  forget();
  void load(ctx);
  ctx.onMessage(() => void load(ctx));
  return {
    contributes: [
      // A dialog over the page, about the workspace; opened by Export… on a folder's menu, or by its command.
      contribute(SHELL_SURFACES_2, {
        id: SURFACE,
        label: S.label,
        place: { layer: 'dialog' },
        narrow: 'full',
        opens: {},
        mount(element, surface) {
          const app = createApp(CompilePanel, { ctx, surface });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_MENUS_2, {
        fileMenu(path): FeatureMenuItem[] {
          if (!path.endsWith('/')) return [];
          return [{
            label: S.compileMenu,
            testid: 'context:compile',
            run: () => {
              target.value = path.replace(/\/+$/, '');
              ctx.window.open(SURFACE);
            },
          }];
        },
      }),
      contribute(KURAA_FILE_MARKS, {
        mark(path): FileMark | null {
          const bare = path.replace(/\/+$/, '');
          const isFolder = path.endsWith('/');
          if ((isFolder || isBookDocument(ctx.files.typeOf(path))) && excludedBy(known.value, bare)) return { label: S.leftOut, muted: true, testid: `mark:left-out:${bare}` };
          const s = isFolder ? settingsOf(bare) : undefined;
          if (s && (s.title || s.format)) return { label: S.compiledAs(s.title || bare.split('/').pop()!), icon: BOOK, testid: `mark:compiled:${bare}` };
          if (s && !s.heading) return { label: S.noHeadingMark, icon: NO_HEADING, testid: `mark:no-heading:${bare}` };
          return null;
        },
      }),
    ],
    styles: STYLES,
    close: forget,
  };
});

// Its manifest's page module (0333): the feature's page part.
export default compilePage;
