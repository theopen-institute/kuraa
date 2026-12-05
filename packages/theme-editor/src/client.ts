// The theme editor's page half (0212): a theme made or changed, in Settings › You › Theme. The core keeps the themes
// and shows the page in one; this only edits it, through the themes' context (ThemeEditorContext).
import { createApp } from 'vue';
import { defineClientFeature, type FeatureClientContext, type PickedFile, type PlatformFile } from '@kuraa/feature-kit/client';
import ThemeEditor from './ThemeEditor.vue';
import { S } from './strings.js';

/** Its own context while in use: what the device offers, for saving a theme to a file (0369). */
let own: FeatureClientContext | null = null;
/** A file saved where the person says (the desktop app asks where, an iPhone's share sheet). */
const save = (file: PlatformFile): Promise<void> => own?.platform('save')?.save(file) ?? Promise.resolve();
/** Files chosen with the system's picker (a font's). */
const pick = (o: { accept?: string[]; multiple?: boolean }): Promise<PickedFile[]> => own?.platform('pick')?.files(o) ?? Promise.resolve([]);
/** A folder's files (a folder of fonts, 0404), where the device chooses folders; absent where it cannot. */
const folderPick = (): (() => Promise<PickedFile[]>) | undefined => {
  const service = own?.platform('pick');
  return service?.folderFiles ? () => service.folderFiles!() : undefined;
};

export const themeEditorClient = defineClientFeature({
  id: 'theme-editor',
  uses: ['platform.save', 'platform.pick'],
  activate(ctx) {
    own = ctx;
    return () => {
      if (own === ctx) own = null;
    };
  },
  themeEditor: {
    label: S.label,
    mount(element, ctx) {
      const app = createApp(ThemeEditor, { ctx, saveFile: save, pickFiles: pick, pickFolder: folderPick() });
      app.mount(element);
      return () => app.unmount();
    },
  },
});

// Its manifest's client module (0333): the feature's client half.
export default themeEditorClient;
