// Composition mode's page part (0120; 0417 §3): the page alone (the core's: nothing but the open document, full
// screen), with typewriter scrolling and the other paragraphs faded (`editor.plugins`), and the document's words and
// target at the page's foot (`shell.surfaces`, the foot region), as each person's settings say (prefs.ts, Settings ›
// You: `shell.settings`). ⌥⌘P, or the ⋯ menu (`shell.menus`), turns it on and off; Escape leaves it.
import { contribute, definePage, SHELL_MENUS, SHELL_SETTINGS, SHELL_SURFACES, type PageContext, type SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { liveWords, targetOf } from '@kuraa-writer/feature-kit/workspace';
import { fade, refresh, typewriter } from './plugins.js';
import { onPrefs, prefs, setPref, type CompositionPrefs } from './prefs.js';
import { S } from './strings.js';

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

/** The count at the page's foot: its words, and of its target (target-words in its header) how far. */
function mountCount(el: HTMLElement, doc: SurfaceDocument, typeOf: PageContext['files']['typeOf']): () => void {
  el.classList.add('composition-count');
  el.dataset.testid = 'composition-count';
  const draw = () => {
    const view = doc.view();
    if (!view) {
      el.textContent = '';
      return;
    }
    const path = doc.path();
    // Its code and header as its type says (0428 §3).
    const words = liveWords(view.state.doc, path ? typeOf(path) : undefined);
    const target = targetOf(doc.header()?.get('target-words'));
    el.textContent = S.count(words, target);
  };
  draw();
  return doc.onChange(draw);
}

/** Its settings, in Settings › You: three switches, kept in this browser. */
function mountSettings(el: HTMLElement): () => void {
  const rows: [keyof CompositionPrefs, string, string][] = [
    ['typewriter', S.typewriter, S.typewriterAbout],
    ['count', S.showCount, S.showCountAbout],
    ['fade', S.fade, S.fadeAbout],
  ];
  el.classList.add('composition-settings');
  const boxes = rows.map(([key, label, about]) => {
    const row = document.createElement('label');
    row.className = 'pref-check';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.dataset.testid = `composition-${key}`;
    box.addEventListener('change', () => setPref(key, box.checked));
    const hint = document.createElement('span');
    hint.className = 'pref-hint';
    hint.textContent = about;
    row.append(box, ` ${label}`, hint);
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
      contribute(SHELL_MENUS, {
        group: S.label,
        commands: [{ id: 'compose', label: S.label, keys: KEYS, about: 'document', run: () => toggle(ctx), help: S.help }],
        documentMenu: () => [{ label: S.menu, keys: KEYS, testid: 'menu-composition', run: () => toggle(ctx) }],
      }),
      contribute(EDITOR_PLUGINS, {
        open: () => ({ plugins: () => [typewriter(() => composing && prefs().typewriter), fade(() => composing && prefs().fade)] }),
      }),
      contribute(SHELL_SURFACES, {
        id: COUNT,
        label: S.countLabel,
        place: { region: 'foot' },
        about: 'document',
        mount: (element, surface) => mountCount(element, surface.document!, (path) => ctx.files.typeOf(path)),
      }),
      contribute(SHELL_SETTINGS, { place: 'you', label: S.label, inline: true, mount: mountSettings }),
    ],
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
