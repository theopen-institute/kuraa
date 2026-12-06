// A host's style (0212, step 4): CSS the host's owner added, full access, as code is. Each person chooses to show
// one, in Settings › You, or none (the default): a style the owner added does not change anyone's page unasked. The
// choice is kept in this browser with the style's CSS as it was (0173), so the page opens in it at once; brought up to
// date once the host has said what it offers, and let go where it no longer offers it. Drawn after the page's own
// stylesheet, as a <style> of its own (the page's style-src allows those; a host elsewhere is not 'self').
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { STYLE_LIMIT, type NamedStyle } from '@kuraa-writer/feature-kit/theme';
import { COMMON_STYLES } from '@kuraa-writer/feature-ui';

const COMMON_ID = 'kuraa-common-styles';

/**
 * The page's common classes (feature-ui's COMMON_STYLES, 0426 H1) on the page, once: first in its head, before the
 * client's stylesheet and every component's `styles`, which come after it and win where they say more.
 */
export function putCommonStyles(doc: Document = document): void {
  if (doc.getElementById(COMMON_ID)) return;
  const el = doc.createElement('style');
  el.id = COMMON_ID;
  el.textContent = COMMON_STYLES;
  doc.head.prepend(el);
}

/** The style chosen: its id and name, and its CSS as it was when chosen. */
export interface StyleChoice {
  id: string;
  label: string;
  css: string;
}

const CHOSEN_KEY = 'kuraa:style';
const ELEMENT_ID = 'kuraa-host-style';

/** The style chosen in this browser, or null for none. */
export function chosenStyle(): StyleChoice | null {
  try {
    const v = JSON.parse(browserStorage().local.get(CHOSEN_KEY) ?? 'null') as StyleChoice | null;
    return v && typeof v.id === 'string' && typeof v.label === 'string' && typeof v.css === 'string' && v.css.length <= STYLE_LIMIT ? v : null;
  } catch {
    return null;
  }
}

/** Show a style (null: none) on this page, after its own stylesheet. */
export function applyStyle(choice: StyleChoice | null): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(ELEMENT_ID) as HTMLStyleElement | null;
  if (!choice) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('style');
    el.id = ELEMENT_ID;
  }
  el.dataset.style = choice.id;
  el.textContent = choice.css;
  // Last in the head, so it is drawn after the page's own stylesheet (a theme's values, set on the page, still win).
  document.head.append(el);
}

/** Choose a style (null: none), kept in this browser and shown now. */
export function chooseStyle(choice: StyleChoice | null): void {
  if (choice) browserStorage().local.set(CHOSEN_KEY, JSON.stringify(choice));
  else browserStorage().local.remove(CHOSEN_KEY);
  applyStyle(choice);
}

/**
 * As the page opens: the style chosen shown at once, as it was when chosen; then, once the host has said which styles
 * it offers, brought up to date, or let go where the host no longer offers it.
 */
export async function startStyle(hostStyles: () => Promise<NamedStyle[]>, css: (id: string) => Promise<string>): Promise<void> {
  const chosen = chosenStyle();
  applyStyle(chosen);
  if (!chosen) return;
  try {
    const offered = (await hostStyles()).find((s) => s.id === chosen.id);
    if (!offered) {
      chooseStyle(null);
      return;
    }
    const now = await css(chosen.id);
    if (now !== chosen.css || offered.label !== chosen.label) chooseStyle({ id: chosen.id, label: offered.label, css: now });
  } catch {
    // The host not reached: the style kept as it was.
  }
}
