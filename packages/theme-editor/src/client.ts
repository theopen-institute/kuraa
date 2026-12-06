// The theme editor's page part (0212; 0417 §3): a theme made or changed, in Settings › You › Theme. The core keeps the
// themes and shows the page in one; this only edits it, through the themes' context (ThemeEditorContext), a provider's
// (`shell.providers`' `themeEditor`). A person's feature (0417 §10): on for you in every workspace and with none open,
// so its part runs wherever you are, and the core reads its editor from the running part.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_PROVIDERS, type PickedFile, type PlatformFile } from '@kuraa-writer/feature-kit/client';
import ThemeEditor from './ThemeEditor.vue';
import { S } from './strings.js';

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
      contribute(SHELL_PROVIDERS, {
        themeEditor: {
          label: S.label,
          mount(element, themes) {
            const app = createApp(ThemeEditor, { ctx: themes, saveFile: save, pickFiles: pick, pickFolder: folderPick() });
            app.mount(element);
            return () => app.unmount();
          },
        },
      }),
    ],
  };
});

export const clients = { 'theme-editor': themeEditorClient };

// Its manifest's page module (0333): the feature's page part.
export default themeEditorClient;
