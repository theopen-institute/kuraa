// How a type of annotation not yet sealed puts its own styles in, once (docs/decisions/0299-comments-and-coding-on-one-base.md).
// What the types draw with is styled by the base (its styles.css, on the page while it is in use, 0426 §3); a type
// sealed returns its own look as its page part's `styles`.

/** Put a component's styles in the page, once (by its name), however many of its parts ask. */
export function useStyle(name: string, css: string) {
  if (typeof document === 'undefined' || document.head.querySelector(`style[data-annotations-style="${name}"]`)) return;
  const style = document.createElement('style');
  style.dataset.annotationsStyle = name;
  style.textContent = css;
  document.head.append(style);
}
