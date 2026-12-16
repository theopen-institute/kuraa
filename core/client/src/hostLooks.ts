// How the page looks as the open workspace's host has it, out of App.vue (0792 R8): the theme chosen in this browser
// shown at once, then one of the host's brought up to date (0196 step 4), its fonts from the host, one's own's kept in
// this browser (0212 step 3); the chosen language's packs brought up to date for the next time the page opens (0269);
// a host's style, where this person chose one (0212 step 4). Each again as another host is shown. Takes the window's
// shared state (0635) for the host.
// Browser specs: themes.spec.ts, export-styles.spec.ts, languages.spec.ts
import { watch } from 'vue';
import { refreshLanguage } from './language.js';
import { useShellState } from './shellState.js';
import { startStyle } from './style.js';
import { startTheme } from './theme.js';

export function useHostLooks(): void {
  const { api } = useShellState();
  watch(api, (a) => void startTheme(() => a.themes(), (id, n) => a.themeFont(id, n)), { immediate: true });
  watch(api, (a) => void refreshLanguage(a), { immediate: true });
  watch(api, (a) => void startStyle(() => a.styles(), (id) => a.styleCss(id)), { immediate: true });
}
