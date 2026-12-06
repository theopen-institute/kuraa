// The editor of text documents, a component (0423 step 4): Kuraa's own surface for documents, its page part made with
// `definePage` as any component's is, started before the host has said how features stand (`navigation: true`, as
// navigation's is: 0423 §2), so a document restored over a reload is drawn at once. It contributes its document tab
// (`shell.tabs`, `shows: 'document'`), drawn into a pane's element and given the tab's frame, giving the shell back the
// document once it is open, and a past version in its place (`version`); and it offers `editor.embed`, the editor inside
// a component's view (embed.ts). It reaches the app only through its context, and reads its own points itself
// (`ctx.contributions`: `editor.plugins`, the bands over and under the title).
//
// Sealed (0426, 0423 step 5): its look is its own (styles.css, returned as its `styles`), its words a language pack's
// (strings.ts), its settings for you its own (smart punctuation: smartPunctuation.ts). Its commands (Source, the
// formatting bar, Insert table, Next conflict) stay the shell's menus' (0423 §5), each reading or asking the open
// document through its frame.
import { createApp } from 'vue';
import { contribute, definePage, SHELL_SETTINGS, SHELL_TABS } from '@kuraa-writer/feature-kit/client';
import { EDITOR_EMBED, type EditorEmbed } from '@kuraa-writer/editor/contract';
import Editor from './Editor.vue';
import PastVersion from './PastVersion.vue';
import { editorEmbed } from './embed.js';
import { mountTypingSettings } from './smartPunctuation.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

export const editorPage = definePage('editor', (ctx) => ({
  contributes: [
    contribute(SHELL_TABS, {
      shows: 'document',
      id: 'editor',
      label: S.editor.label,
      mount(element, frame) {
        const app = createApp(Editor, { ctx, frame });
        app.mount(element);
        return () => app.unmount();
      },
      version(element, version) {
        const app = createApp(PastVersion, { ctx, version });
        app.mount(element);
        return () => app.unmount();
      },
    }),
    // Its settings for you (0423 step 5): smart punctuation, kept with your settings (`ctx.you`), where it was this browser's.
    contribute(SHELL_SETTINGS, { place: 'you', label: S.typing.label, mount: (element) => mountTypingSettings(ctx.you, element) }),
  ],
  services: { [EDITOR_EMBED]: editorEmbed(ctx) satisfies EditorEmbed },
  styles: STYLES,
}), { navigation: true });

export default editorPage;
