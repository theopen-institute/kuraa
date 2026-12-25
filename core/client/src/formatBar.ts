// The formatting bar over the text (0396), shown or hidden by this person: a setting of the text editor's, whose bar it
// is (1000 M5), among its settings for you (`you.featureSettings('editor')`: on each of your devices, or as set otherwise
// in a workspace or here, 0669), as whether it fades is. The editor reads it itself (its barFade.ts). The command and the
// ⋯ menu's line are the shell's still (0423 §5): a component's command has no way to say View in the menu bar, nor a
// tick in the ⋯ menu, and the keys you gave it are kept by its name (`core:format-bar`). So it is read here for them,
// and for `DocumentTabFrame.formatBar()`, which answers any surface.
import { onScopeDispose, ref, type Ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { featureKey, type useYou } from './you.js';

/** The text editor's component, and the setting in its settings for you: false where hidden; absent, shown. */
const EDITOR = 'editor';
const KEY = 'formatBar';

type You = Pick<ReturnType<typeof useYou>, 'featureSettings' | 'setFeatureSettings' | 'onFeatureSettings'>;

export function useFormatBar(you: You): { shown: Readonly<Ref<boolean>>; set: (shown: boolean) => void } {
  keptBefore();
  const now = () => you.featureSettings(EDITOR)[KEY] !== false;
  const shown = ref(now());
  onScopeDispose(you.onFeatureSettings((id) => {
    if (id === EDITOR) shown.value = now();
  }));
  return {
    shown,
    set: (on) => {
      const { [KEY]: _, ...rest } = you.featureSettings(EDITOR);
      const next = on ? rest : { ...rest, [KEY]: false };
      you.setFeatureSettings(EDITOR, Object.keys(next).length ? next : null);
    },
  };
}

/** The bar hidden in this browser before 0.37, where the hub does not keep your settings (where it does, its carry moves it). */
function keptBefore(): void {
  // TRANSITION(1000, until 0.39): the bar shown or hidden as this browser kept it by itself, moved into the editor's settings
  const local = browserStorage().local;
  const was = local.get('kuraa:format-bar');
  if (was === null) return;
  if (was === 'hidden') {
    let editor: Record<string, unknown> = {};
    try {
      const v = JSON.parse(local.get(featureKey(EDITOR)) ?? '{}') as unknown;
      if (v && typeof v === 'object' && !Array.isArray(v)) editor = v as Record<string, unknown>;
    } catch { /* none of use */ }
    if (!(KEY in editor)) local.set(featureKey(EDITOR), JSON.stringify({ ...editor, [KEY]: false }));
  }
  local.remove('kuraa:format-bar');
}
