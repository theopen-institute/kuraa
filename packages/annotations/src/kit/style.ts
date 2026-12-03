// What the types of annotation draw with, the same everywhere (docs/decisions/0299-comments-and-coding-on-one-base.md):
// their panels' and boxes' styles, in the app's colours, and how each component puts its own styles in, once.

/** Put a component's styles in the page, once (by its name), however many of its parts ask. */
export function useStyle(name: string, css: string) {
  if (typeof document === 'undefined' || document.head.querySelector(`style[data-annotations-style="${name}"]`)) return;
  const style = document.createElement('style');
  style.dataset.annotationsStyle = name;
  style.textContent = css;
  document.head.append(style);
}

/** The styles every type's panels, boxes and settings share: put in by each as it draws (`useStyle('annotations', KIT_CSS)`). */
export const KIT_CSS = `
.kuraa-comments { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 24px; overflow: auto; font: 13px/1.45 var(--font, system-ui); }
.kuraa-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
.kuraa-quote { all: unset; cursor: pointer; color: var(--muted, #666); font-style: italic; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.kuraa-quote:hover, .kuraa-quote:focus-visible { color: inherit; text-decoration: underline; }
.kuraa-comments blockquote { margin: 0; padding-left: 8px; border-left: 3px solid var(--border, #ddd); color: var(--muted, #666); font-style: italic; }
.kuraa-meta { color: var(--muted, #666); font-size: 12px; }
.kuraa-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.kuraa-note { color: var(--muted, #666); margin: 0; }
.kuraa-view-link { display: block; border: 0; background: none; padding: 6px 10px 0; color: var(--accent, #2e6b5a); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.kuraa-view-link:hover { text-decoration: underline; }
.kuraa-actions { display: flex; gap: 6px; }
.kuraa-composer { display: flex; flex-direction: column; gap: 6px; }
.kuraa-composer textarea { min-height: 64px; resize: vertical; font: inherit; padding: 6px; border: 1px solid var(--border, #ddd); border-radius: 4px; background: var(--bg, #fff); color: inherit; }
.kuraa-recent { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border: 1px solid var(--border, #ddd); border-radius: 6px; }
.kuraa-recent:hover, .kuraa-recent:focus-visible { border-color: var(--accent, #c08a00); }
.kuraa-now { background: var(--selected, color-mix(in srgb, var(--accent, #c08a00) 22%, transparent)); }
.kuraa-codebox { position: fixed; z-index: 50; min-width: 240px; max-width: 360px; padding: 4px; background: var(--bg, #fff); color: var(--text, inherit); border: 1px solid var(--border, #ddd); border-radius: 8px; box-shadow: 0 6px 24px rgb(0 0 0 / 16%); font: 13px/1.4 var(--font, system-ui); }
.kuraa-switch { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1px 8px; align-items: start; cursor: pointer; }
.kuraa-switch > input { margin: 3px 0 0; }
.kuraa-switch-text { display: grid; gap: 1px; min-width: 0; }
.kuraa-error { color: var(--danger, #b42318); }
.kuraa-settings { display: flex; flex-direction: column; gap: 6px; }
.kuraa-check { display: flex; gap: 6px; align-items: center; }
`;
