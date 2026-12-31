// Composition mode's page part (0120; 0417 §3): the page alone (the core's: nothing but the open document, full
// screen), with typewriter scrolling and the other paragraphs faded (`editor.plugins`), and the document's words and
// target at the page's foot (`shell.surfaces`, the foot region), as each person's settings say (prefs.ts, Settings ›
// You: `shell.settings`). ⌥⌘P, or the ⋯ menu (`shell.menus`), turns it on and off; Escape leaves it. In a folder's Text
// view too (1131), whose editors' it is as the open document's: no count there, as it is of no one document.
//
// Sealed (0426): it imports only what the page shares (the kit, `/workspace`, the editor's contract, ProseMirror) and
// its own files; its look is its own (`styles`, from styles.css, every class it draws starting "composition-", beside
// feature-ui's common ones). dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from
// elsewhere. It reads the open document's common reads (`OpenDocument`: its header, its type and text); ProseMirror's
// view only where it is ProseMirror's (its plugins, and the words counted from the view's document as it is typed,
// without writing the text out at every change).
import { contribute, definePage, SHELL_MENUS_2, SHELL_SETTINGS, SHELL_SURFACES_2, type OpenDocument, type PageContext, type SurfaceFrame } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { liveWords, proseWords, targetOf } from '@kuraa-writer/feature-kit/workspace';
import { fade, refresh, typewriter } from './plugins.js';
import { onPrefs, prefs, setPref, type CompositionPrefs } from './prefs.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

const KEYS = 'Mod-Alt-p';
/** The count's surface id. */
const COUNT = 'composition.count';
/** The open document, as a surface beside it has it. */
type SurfaceDocument = NonNullable<SurfaceFrame['document']>;

/** Whether composition mode is on: the page alone, asked by this component. */
let composing = false;

function toggle(ctx: PageContext): void {
  ctx.window.setPageAlone(!ctx.window.pageAlone());
}

/**
 * A document's words as it is open: counted from ProseMirror's document where its surface has one (as it is typed),
 * else from its text as its type reads it (another engine's surface); null while it is not ready, or for a type
 * without prose.
 */
function wordsOf(open: OpenDocument): number | null {
  const view = open.view();
  // Its code and header as its type says (0428 §3).
  if (view) return liveWords(view.state.doc, open.type);
  const text = open.text();
  return text === null ? null : proseWords(open.type, text);
}

/** The count at the page's foot: its words, and of its target (target-words in its header) how far. */
function mountCount(el: HTMLElement, doc: SurfaceDocument): () => void {
  el.classList.add('composition-count');
  el.dataset.testid = 'composition-count';
  const draw = () => {
    const open = doc.opened();
    const words = open ? wordsOf(open) : null;
    if (!open || words === null) {
      el.textContent = '';
      return;
    }
    const target = targetOf(open.header()?.get('target-words'));
    el.textContent = S.count(words, target);
  };
  draw();
  return doc.onChange(draw);
}

/** Its settings, in Settings › Editor (1009): three switches, kept in this browser. */
function mountSettings(el: HTMLElement): () => void {
  const rows: [keyof CompositionPrefs, string][] = [
    ['typewriter', S.typewriter],
    ['count', S.showCount],
    ['fade', S.fade],
  ];
  el.classList.add('composition-settings');
  const boxes = rows.map(([key, label]) => {
    const row = document.createElement('label');
    row.className = 'pref-check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.dataset.testid = `composition-${key}`;
    box.addEventListener('change', () => setPref(key, box.checked));
    row.append(box, ` ${label}`);
    el.append(row);
    return [key, box] as const;
  });
  const show = (p: CompositionPrefs) => boxes.forEach(([key, box]) => (box.checked = p[key]));
  show(prefs());
  return onPrefs(show);
}

export const compositionPage = definePage('composition', (ctx) => {
  const show = () => {
    if (composing && prefs().count) ctx.window.open(COUNT);
    else ctx.window.close(COUNT);
    refresh();
  };
  const stopAlone = ctx.window.onPageAlone((on) => {
    composing = on;
    show();
  });
  const stopPrefs = onPrefs(() => composing && show());
  return {
    contributes: [
      contribute(SHELL_MENUS_2, {
        group: S.label,
        commands: [{ id: 'compose', label: S.label, keys: KEYS, about: 'editor', help: S.help }],
        documentMenu: () => [{ label: S.menu, keys: KEYS, testid: 'menu-composition', run: () => toggle(ctx) }],
      }),
      contribute(EDITOR_PLUGINS, {
        open: (document) => ({
          plugins: () => [typewriter(() => composing && prefs().typewriter, !document.together), fade(() => composing && prefs().fade)],
          commands: {
            compose: (view) => {
              toggle(ctx);
              // Writing is what it is for: the text has the focus, wherever it was asked from.
              if (ctx.window.pageAlone() && !view.hasFocus()) view.focus();
              return true;
            },
          },
        }),
      }),
      contribute(SHELL_SURFACES_2, {
        id: COUNT,
        label: S.countLabel,
        place: { region: 'foot' },
        about: 'document',
        mount: (element, surface) => mountCount(element, surface.document!),
      }),
      contribute(SHELL_SETTINGS, { place: 'you', label: S.label, inline: true, mount: mountSettings }),
    ],
    styles: STYLES,
    close() {
      stopAlone();
      stopPrefs();
      composing = false;
      refresh();
    },
  };
});

// Its manifest's page module (0333): the feature's page part.
export default compositionPage;
