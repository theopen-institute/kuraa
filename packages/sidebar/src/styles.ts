// The sidebar's look (0424): every class it draws styled here, and nowhere else, with the theme's values (its CSS
// variables: --panel, --border, --accent, --sp-…, --fs-…) and feature-ui's (`.file-icon`, `.sr-only`). Put on the page
// as the sidebar's page part starts (`styles`, 0417 §3), taken away as it stops. The column it is drawn in, its width,
// put away, a drawer at a phone's width, is the core's, styled by the core under its own classes (`.panes`,
// `.layout-area`, `.nav-…`).

export const STYLES = `
/* The sidebar: a column down the left, its header, the view shown below it with a quiet bar above, its foot. Its root
   is not \`.sidebar\`: the page's class names are one namespace, and pdf.js's viewer styles \`.sidebar\` (its comments'
   panel), loaded with the page. */
.sidebar-surface { display: flex; flex-direction: column; min-height: 0; overflow: hidden; background: var(--panel); border-right: 1px solid var(--border); }
/* The connection's light, before the workspace's name. */
.connection-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--muted); }
.connection-dot.conn-connected { background: #30a46c; }
.connection-dot.conn-connecting { background: #f5a524; }
.connection-dot.conn-unauthorized, .connection-dot.conn-disconnected { background: #e5484d; }
.connection-dot.conn-none { background: var(--border); }
/* Below the header, the view shown, the bar above it. */
.sidebar-main { flex: 1; min-height: 0; display: flex; flex-direction: column; }
/* The bar (0190): quiet, the view's name small and muted, its buttons as quiet as the header's icons. */
.sidebar-bar { flex: none; display: flex; align-items: center; gap: var(--sp-4); min-height: 30px; padding: var(--sp-6) var(--sp-8) var(--sp-2) var(--sp-12); }
.sidebar-bar:has(.sidebar-back) { padding-left: var(--sp-6); }
.sidebar-bar-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--fs-12); font-weight: 500; color: var(--muted); }
/* The view's name as a menu of the views (0232): as quiet as the name alone, a small ▾ after it; only as wide as it is,
   so its menu opens under it. */
.sidebar-bar .sidebar-bar-views { display: flex; align-items: center; gap: var(--sp-4); flex: 0 1 auto; min-width: 0; height: 24px; margin-left: calc(-1 * var(--sp-6)); padding: 0 var(--sp-6); border: 0; border-radius: var(--r-6); background: none; color: var(--muted); font: inherit; cursor: pointer; }
.sidebar-bar .sidebar-bar-views:hover:not(:disabled) { background: var(--selected); color: var(--text); }
.sidebar-bar-views .sidebar-bar-title { flex: 0 1 auto; color: inherit; }
.sidebar-bar-views .sidebar-caret { flex: none; font-size: var(--fs-10_5); color: var(--muted); }
.sidebar-bar-gap { flex: 1; }
.sidebar-bar .sidebar-bar-button, .sidebar-foot .sidebar-foot-button { display: grid; place-items: center; flex: none; width: 26px; height: 26px; padding: 0; border: 0; border-radius: var(--r-6); background: none; color: var(--muted); }
.sidebar-bar .sidebar-bar-button:hover:not(:disabled), .sidebar-foot .sidebar-foot-button:hover:not(:disabled) { background: var(--selected); color: var(--text); }
.sidebar-bar .file-icon { width: 15px; height: 15px; margin: 0; color: inherit; }
/* Its foot (0190): the sidebar put away at its left, where the core's button brings it back (bottom 6px, left 8px);
   Settings at its right. */
.sidebar-foot { flex: none; display: flex; align-items: center; justify-content: space-between; padding: var(--sp-6) var(--sp-8); }
.sidebar-foot .sidebar-foot-button { width: 28px; height: 28px; }
.sidebar-foot .file-icon { width: 16px; height: 16px; margin: 0; color: inherit; }
/* The header (0156): the workspace's name as the sidebar's heading, the light before it and ＋ at the row's end, the one
   solid control in the sidebar, with ▾ for its menu. */
.sidebar-header { flex: none; display: flex; flex-direction: column; align-items: stretch; gap: var(--sp-10); padding: var(--sp-12) var(--sp-12) var(--sp-10); font-size: var(--fs-13); color: var(--text); background: var(--panel); border-bottom: 1px solid var(--border); }
/* A file dragged over it, to go to the top level. */
.sidebar-header.drop-target { background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel)); }
.sidebar-title { display: flex; align-items: center; gap: var(--sp-6); min-width: 0; min-height: 28px; }
.workspace-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.sidebar-title > .workspace-name, .sidebar-title > .workspace-switcher { flex: 1; font-size: var(--fs-17); letter-spacing: -0.01em; line-height: 1.3; }
.connection-light { display: inline-flex; align-items: center; flex: none; cursor: default; }
/* What keeps the workspace from syncing (0377): a warning in the light's place, pressed to see to it. */
.connection-light.trouble { display: grid; place-items: center; width: 20px; height: 20px; margin: -4px -4px -4px -6px; padding: 0; border: 0; border-radius: var(--r-6); background: none; color: var(--warn); cursor: pointer; }
.connection-light.trouble:hover { background: var(--selected); }
.connection-light.trouble svg { display: block; }
.sidebar-header .workspace-switcher { display: flex; align-items: center; gap: var(--sp-5); min-width: 0; border: 0; background: none; padding: var(--sp-2) var(--sp-6); margin-left: -6px; font: inherit; font-size: var(--fs-17); font-weight: 600; letter-spacing: -0.01em; color: inherit; border-radius: var(--r-6); cursor: pointer; }
.sidebar-header .workspace-switcher:hover:not(:disabled) { background: var(--selected); }
/* The name only as wide as it is (so its menu opens under it), ＋ still at the row's end. */
.sidebar-title > .workspace-switcher { flex: 0 1 auto; margin-right: auto; }
.workspace-switcher .workspace-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workspace-switcher .sidebar-caret { color: var(--muted); font-size: var(--fs-11); }
.sidebar-header .sidebar-icon-button { display: grid; place-items: center; flex: none; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--r-6); background: none; color: var(--muted); }
.sidebar-header .sidebar-icon-button:hover:not(:disabled) { background: var(--selected); color: var(--text); }
.sidebar-icon-button svg { display: block; }
.new-split { display: flex; flex: none; height: 28px; border-radius: var(--r-7); background: var(--accent); color: var(--bg); overflow: hidden; }
.sidebar-header .new-split button { display: grid; place-items: center; height: 100%; padding: 0; border: 0; border-radius: 0; background: none; color: inherit; }
.sidebar-header .new-split button:hover:not(:disabled), .sidebar-header .new-split button[aria-expanded="true"] { background: color-mix(in srgb, var(--text) 16%, transparent); }
.sidebar-header .new-split .new-main { width: 30px; }
.sidebar-header .new-split .new-more { width: 19px; border-left: 1px solid color-mix(in srgb, var(--bg) 35%, transparent); }
.new-split svg { display: block; }
.sidebar-search { flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--sp-7); height: 28px; padding: 0 var(--sp-6) 0 var(--sp-8); border: 1px solid var(--border); border-radius: var(--r-7); background: var(--surface); color: var(--muted); cursor: text; }
.sidebar-search:hover { border-color: color-mix(in srgb, var(--muted) 45%, var(--border)); }
.sidebar-search:focus-within { border-color: var(--accent); }
.sidebar-search svg { display: block; flex: none; }
.sidebar-bar .sidebar-search input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: none; color: var(--text); font: inherit; font-size: var(--fs-13); -webkit-appearance: none; appearance: none; }
.sidebar-search input::-webkit-search-cancel-button { display: none; }
.sidebar-search input::placeholder { color: var(--muted); }
.sidebar-search kbd { flex: none; font: 11px var(--font); color: var(--muted); }
.sidebar-bar .sidebar-search-clear { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: var(--selected); color: var(--muted); }
.sidebar-bar .sidebar-search-clear:hover:not(:disabled) { background: var(--border); color: var(--text); }
.sidebar-files, .sidebar-search-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.sidebar-search-view { padding-top: var(--sp-4); }
.sidebar-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
/* A touch screen (0318): the header's and foot's controls a finger's size, 44px, the search field as tall. */
@media (pointer: coarse) {
  .sidebar-bar .sidebar-bar-button, .sidebar-foot .sidebar-foot-button, .sidebar-header .sidebar-icon-button { width: 44px; height: 44px; }
  .sidebar-bar .sidebar-bar-views { height: 44px; }
  .new-split { height: 44px; }
  .sidebar-header .new-split .new-main { width: 44px; }
  .sidebar-header .new-split .new-more { width: 32px; }
  .sidebar-search { height: 44px; }
  .sidebar-search input { min-height: 0; }
  .sidebar-title { min-height: 44px; }
}
`;
