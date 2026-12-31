// The editor of text documents, a component (0423 step 4): Kuraa's own surface for documents, its page part made with
// `definePage` as any component's is, started before the host has said how features stand (`navigation: true`, as
// navigation's is: 0423 §2), so a document restored over a reload is drawn at once. It contributes its document surface
// (`shell.document-surface`, 0434 §5), drawn into a pane's element and given the tab's frame, giving the shell back the
// document once it is open, and a past version in its place (`version`); and it offers `editor.embed`, the editor inside
// a component's view (embed.ts). It reaches the app only through its context, and reads its own points itself
// (`ctx.contributions`: `editor.plugins`, the bands over and under the title).
//
// Sealed (0426, 0423 step 5): its look is its own (styles.css, returned as its `styles`), its words a language pack's
// (strings.ts), its settings for you its own (smart punctuation: smartPunctuation.ts; the formatting bar shown, 1000 M5,
// and faded while typing, 0525: barFade.ts). Its commands (Source, the formatting bar) stay the shell's menus' (0423 §5),
// Source read through the open document's frame, the bar's kept by the shell in these settings; a
// format's own (Insert a table, Next conflict) are its editor module's `menu`, listed by the shell (1000 M3).
import { createApp } from 'vue';
import { contribute, definePage, offer, SHELL_DOCUMENT_SURFACE, SHELL_MENUS_2, SHELL_SETTINGS, type PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_EMBED, type EditorEmbed } from '@kuraa-writer/editor/contract';
import Editor from './Editor.vue';
import PastVersion from './PastVersion.vue';
import { editorEmbed } from './embed.js';
import { pickIcon } from './pickIcon.js';
import { mountTypingSettings } from './smartPunctuation.js';
import { mountBarFadeSetting } from './barFade.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';
// KaTeX's look, for math typeset in the page (0495): its fonts are fetched only as a formula is first shown. Kept to
// the math the editor typesets (each in an .editor-typeset), as a sealed component's styles are (0426): every selector
// of it put under .editor-typeset as the page is built (0523: build/katexStyles.mjs, through the repository's
// postcss.config.mjs), so it comes here scoped.
import KATEX_STYLES from 'katex/dist/katex.min.css?inline';

/**
 * Whether a folder is drawn by an icon of its own (1131): not one with text (0147), drawn by its text's, nor one a
 * component draws as one thing or as a section (0149, 0685).
 */
function hasOwnIcon(ctx: PageContext, folder: string): boolean {
  const names = ctx.files.list().flatMap((f) => (f.path.startsWith(`${folder}/`) && !f.path.includes('/', folder.length + 1) ? f.path.slice(folder.length + 1) : []));
  return ctx.files.folderText(folder, names) === null && !ctx.files.marks(`${folder}/`).some((m) => m.whole || m.section);
}

export const editorPage = definePage('editor', (ctx) => ({
  contributes: [
    contribute(SHELL_DOCUMENT_SURFACE, {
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
    // A folder's icon (1131), chosen as a document's is.
    contribute(SHELL_MENUS_2, {
      fileMenu(path, together) {
        const folder = path.replace(/\/+$/, '');
        if (folder === path || !folder || together || !hasOwnIcon(ctx, folder)) return [];
        const set = (icon: string | null) => void ctx.files.setFolderIcon(folder, icon).catch((e: unknown) => ctx.notify(ctx.explain(e).text, 'warn'));
        return [{ id: 'icon', label: S.overTitle.folderIcon, run: () => void pickIcon(ctx.window.dialog, ctx.files.folderIcon(folder) !== null, set) }];
      },
    }),
    // Its settings for you (0423 step 5), kept with your settings (`ctx.you`): smart punctuation, where it was this
    // browser's; the formatting bar faded while you type (0525). Either may be set otherwise in a workspace (a language
    // whose quotes it gets wrong) or on this device (no fading on a phone), drawn for the place chosen (0669).
    contribute(SHELL_SETTINGS, {
      place: 'you',
      label: S.typing.label,
      varies: ['workspace', 'device'],
      mount: (element, frame) => {
        const you = frame.you ?? ctx.you;
        const stops = [mountTypingSettings(you, element), mountBarFadeSetting(you, element)];
        return () => stops.forEach((stop) => stop());
      },
    }),
  ],
  services: [offer(EDITOR_EMBED, editorEmbed(ctx) satisfies EditorEmbed)],
  styles: `${KATEX_STYLES}\n${STYLES}`,
}), { navigation: true });

export default editorPage;
