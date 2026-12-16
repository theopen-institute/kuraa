// The page's common classes (0426, H1): a closed list of classes, with their rules, that any component may draw and
// name in its own `styles`, so that components look alike and the theme reaches them in one place. The core puts
// COMMON_STYLES on the page once, before the client's stylesheet and any component's `styles`; the client draws them
// too. Every other class a component draws is its own, prefixed with its id (0426 §3), and styled by its own `styles`.
//
// A class added here is feature-ui's next minor. Nothing is imported, so that a check run in Node (the seal's, 0426
// step 0) can read the list as the page does.
//
// What the rules are written with: the theme's variables (--muted, --accent, --warn, --warn-soft, the scale's --fs-…,
// --sp-…, --r-…), and the page's own look of an element (a button's border and padding, a field's 16px on a touch
// screen, a finger's 44px), which the client's stylesheet gives every element on the page, these included.

/**
 * The classes a component may use besides its own, each as COMMON_STYLES styles it:
 *
 *   - `muted`: quieter text. `pad`: the usual padding. `empty`: a quiet line where there is nothing (centred in a
 *     column). `dot`: a small round light. `sr-only`: text only screen readers read. `file-icon` (`file-icon-dot`
 *     inside it): a file's icon, as feature-ui draws it. (@since feature-ui 0.1, which said a component may rely on
 *     them.)
 *   - `banner` with `warn` or `info`: a line across a pane saying something; its buttons beside the words.
 *     `error-details`: the details of an error, folded. `field`: a label above an input or select. (@since feature-ui
 *     0.1.)
 *   - `primary` on a button: the one to press; with `danger`, one that deletes or undoes. `danger` on a button in
 *     `menu-actions`: in the warning colour. (@since feature-ui 0.2.)
 *   - `error-line`: a line saying what went wrong, in the warning colour, its `error-details` beneath. (@since
 *     feature-ui 0.2.)
 *   - `modal-actions`: a dialog's buttons, at its foot, to the right. `menu-actions`: a row of buttons in a menu or a
 *     settings part, wrapping. `menu-facts` (`warn`): a note in one. (@since feature-ui 0.2.)
 *   - Settings' parts: `pref-group`, a group with its `legend` (and `h4` headings); `pref-check`, a checkbox with its
 *     words, and a `pref-hint` (`warn`, `flag`) under them; `pref-note`, a note; `pref-row`, a field with its buttons
 *     beside it. (@since feature-ui 0.2.)
 *   - `pref-card`: a settings part in a card of its own, as Settings draws its parts, so where one ends and the next
 *     begins is plain; a `pref-group` first in it, or straight after its heading, draws no line above. (@since
 *     feature-ui 0.6.)
 *
 * @since feature-ui 0.2
 */
export const COMMON_CLASSES: readonly string[] = Object.freeze([
  'muted',
  'pad',
  'empty',
  'dot',
  'sr-only',
  'file-icon',
  'file-icon-dot',
  'banner',
  'warn',
  'info',
  'error-details',
  'error-line',
  'field',
  'primary',
  'danger',
  'modal-actions',
  'menu-actions',
  'menu-facts',
  'pref-group',
  'pref-check',
  'pref-hint',
  'flag',
  'pref-note',
  'pref-row',
  'pref-card',
]);

/**
 * The rules of COMMON_CLASSES, as the client's stylesheet had them (0426, H1: moved, not restyled), in its order. On the
 * page once, first: the client's stylesheet and every component's `styles` come after, and win where they say more.
 *
 * @since feature-ui 0.2
 */
export const COMMON_STYLES = `
button.primary { background: var(--accent); border-color: var(--accent); color: var(--bg); }
.muted { color: var(--muted); }
.pad { padding: var(--sp-8) var(--sp-12); }

.banner { padding: var(--sp-7) var(--sp-12); border-bottom: 1px solid var(--border); }
.banner.warn { background: var(--warn-soft); color: var(--warn); }
.banner.info { background: var(--accent-soft); }
.banner button { margin-left: 8px; }
.banner.warn button { color: var(--warn); border-color: currentColor; }
.error-details { display: inline-block; margin-left: 8px; font-size: var(--fs-12); }
.error-details summary { cursor: pointer; }
.error-details pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 12em; overflow: auto; margin: 4px 0 0; font-size: var(--fs-11_5); color: var(--text); }
.error-line { color: var(--warn); font-size: var(--fs-13); overflow-wrap: anywhere; }
.error-line .error-details { display: block; margin: 2px 0 0; }

/* File icons: small, thin and quiet, in the muted colour (3:1 and more, as icons need). */
.file-icon {
  width: 14px; height: 14px; flex: none; align-self: center; margin-left: -1px;
  fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round;
  color: var(--muted);
}
.file-icon-dot { fill: currentColor; stroke: none; }

.empty { margin: auto; color: var(--muted); }

.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

.menu-actions { display: flex; flex-wrap: wrap; gap: var(--sp-6); }
.menu-actions button { font-size: var(--fs-13); }
.menu-facts { margin: 0; font-size: var(--fs-13); color: var(--muted); overflow-wrap: anywhere; }
.menu-facts.warn { color: var(--warn); margin-top: 4px; }

/* One column no wider than the form: a select is as wide as its longest choice, and an auto column took that width,
   drawing the field (and those beside it) past the form's edge on a phone. */
.field { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sp-3); font-size: var(--fs-12); color: var(--muted); }
.field select, .field input { min-width: 0; max-width: 100%; }
.field input { font: 14px var(--font); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-6) var(--sp-8); }
.field select { font: 14px var(--font); color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: var(--r-6); padding: var(--sp-5) var(--sp-6); }
.field input[type='color'] { padding: var(--sp-2); height: 32px; width: 64px; }
button.primary.danger { background: var(--warn); border-color: var(--warn); }
/* Pointed at, it keeps the warning's colour: the page's own button:hover, as specific and now after it, would grey it. */
button.primary.danger:hover:not(:disabled) { background: var(--warn); }
.modal-actions { display: flex; justify-content: flex-end; gap: var(--sp-8); margin-top: 4px; }
.menu-actions button.danger { color: var(--warn); }

.pref-group { border: 0; margin: 0; padding: var(--sp-10) 0 0; border-top: 1px solid var(--border); display: grid; gap: var(--sp-6); min-width: 0; }
.pref-group legend { font-weight: 600; padding: 0; margin-bottom: 4px; float: left; width: 100%; }
/* A hint straight under a group (a flag's, beneath a row), not beside a checkbox: under, in the one column, not a second one. */
.pref-group > .pref-hint { grid-column: auto; }
.pref-check { display: grid; grid-template-columns: auto 1fr; gap: var(--sp-2) var(--sp-8); align-items: start; }
.pref-check > input { margin: 3px 0 0; }
/* The box and its words, one label: a finger's height on a touch screen (0318). */
@media (pointer: coarse) { .pref-check { min-height: 44px; } }
/* Rows of them, and the button after them, apart where nothing else spaces them (a panel's own block, not a group's
   grid): each hint ran into the next row's box (System notifications' kinds, Settings › Host). */
:not(.pref-group, .pref-card) > .pref-check + .pref-check { margin-top: var(--sp-10); }
:not(.pref-group, .pref-card) > .pref-check + :is(button, .pref-row) { margin-top: var(--sp-12); }
.pref-hint { color: var(--muted); grid-column: 2; font-size: var(--fs-12_5); }
.pref-hint.flag, .pref-hint.warn { color: var(--warn); }
.pref-note { color: var(--muted); font-size: var(--fs-12_5); margin: 0; }
.pref-group h4 { margin: 6px 0 0; font-size: var(--fs-12_5); font-weight: 600; color: var(--muted); }
.pref-row { display: flex; gap: var(--sp-6); align-items: center; }
.pref-row input { flex: 1; min-width: 0; }
/* A settings part as a card (0560), as Settings' own are: its first group, or the one under its heading, without the line. */
.pref-card { margin: 0; padding: var(--sp-16) var(--sp-18); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-10); display: grid; gap: var(--sp-10); min-width: 0; }
.pref-card > .pref-group:first-child, .pref-card > :is(h2, h3, h4) + .pref-group { border-top: 0; padding-top: 0; }
`;
