// The theme editor's page part (0212; 0417 §3): a theme made or changed, in a window the
// core opens from Settings › You › Theme (1008). The core keeps the
// themes and shows the page in one; this only edits it, through the themes' context (ThemeEditorContext), a provider's
// (`shell.theme-editor`). A person's feature (0417 §10): on for you in every workspace and with none open,
// so its part runs wherever you are, and the core reads its editor from the running part.
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files and dependencies (fflate and
// fontkit); fonts dropped on it come through the page's drags (`ctx.drag`, 0426 H4); its look is its own (`styles`, from styles.css, every class it draws starting "theme-editor-").
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp, defineAsyncComponent } from 'vue';
import { contribute, definePage, SHELL_THEME_EDITOR, type PickedFile, type PlatformFile } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

// Loaded when first shown, not as the app starts (0910).
const ThemeEditor = defineAsyncComponent(() => import('./ThemeEditor.vue'));

export const themeEditorClient = definePage('theme-editor', (ctx) => {
  /** A file saved where the person says (the desktop app asks where, an iPhone's share sheet). */
  const save = (file: PlatformFile): Promise<void> => ctx.platform('save')?.save(file) ?? Promise.resolve();
  /** Files chosen with the system's picker (a font's). */
  const pick = (o: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]> => ctx.platform('pick')?.files(o) ?? Promise.resolve([]);
  /** A folder's files (a folder of fonts, 0407), where the device chooses folders; absent where it cannot. */
  const folderPick = (): (() => Promise<PickedFile[]>) | undefined => {
    const service = ctx.platform('pick');
    return service?.folderFiles ? () => service.folderFiles!() : undefined;
  };
  return {
    contributes: [
      contribute(SHELL_THEME_EDITOR, {
        label: S.label,
        mount(element, themes) {
          const app = createApp(ThemeEditor, { ctx: themes, drag: ctx.drag, saveFile: save, pickFiles: pick, pickFolder: folderPick() });
          app.mount(element);
          return () => app.unmount();
        },
      }),
    ],
    styles: STYLES,
  };
});

export const clients = { 'theme-editor': themeEditorClient };

// Its manifest's page module (0333): the feature's page part.
export default themeEditorClient;
