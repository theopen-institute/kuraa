// Whether you may make a file in a folder (0508): by the rules there, as the host says. Someone who only reads the
// workspace (not among those chosen to change it), or a folder whose permission names others, is not offered ＋, and
// what would make a file there (New file, New folder, files dropped or added) says so rather than making what no one
// else would keep. Until the host has said, and where the workspace is not shared (no rules), you may.
import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import type { HostApi } from './api.js';

export interface MayMakeContext {
  api: Readonly<Ref<HostApi>>;
  /** Where ＋ makes a new document now ('' the top): asked as it changes. */
  folder: Readonly<Ref<string>>;
  /** Whether the workspace may sync with other devices (not known yet, or does): with none, it has no rules. */
  shared: Readonly<Ref<boolean>>;
  /** Goes up as the history moves: asked again. */
  historyKey: Readonly<Ref<number>>;
  /** The device saves its battery (0389): asked again less often. */
  savingBattery: () => boolean;
}

export function useMayMake(ctx: MayMakeContext) {
  /** Whether you may make a file where ＋ makes one. */
  const here = ref(true);
  /** What the host said of each folder, for the host asked: let go of as the rules may have changed. */
  let known = new Map<string, boolean>();
  let of: HostApi | null = null;

  /** Whether you may make a file in a folder: asked of the host, what it said kept a while; yes where it cannot say. */
  async function mayMakeIn(folder: string): Promise<boolean> {
    const asked = ctx.api.value;
    if (!ctx.shared.value) return true;
    if (of !== asked) {
      of = asked;
      known = new Map();
    }
    const said = known.get(folder);
    if (said !== undefined) return said;
    try {
      const may = await asked.mayMake(folder);
      if (asked === ctx.api.value) known.set(folder, may);
      return may;
    } catch {
      // Not answered (offline, say): offered; the host keeps only what you may change, whatever is made here.
      return true;
    }
  }
  async function ask() {
    const folder = ctx.folder.value;
    const may = await mayMakeIn(folder);
    if (folder === ctx.folder.value) here.value = may;
  }
  /** What was said let go of, and asked again where ＋ is. */
  function again() {
    known = new Map();
    void ask();
  }
  watch([ctx.folder, ctx.api, ctx.shared], () => void ask(), { immediate: true });
  watch(ctx.historyKey, again);
  // Rules come from other devices too: asked again now and then, as who may change a file is (paneAccess.ts).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    timer = setTimeout(() => {
      again();
      later();
    }, ctx.savingBattery() ? 60_000 : 10_000);
  };
  later();
  onBeforeUnmount(() => clearTimeout(timer));

  return { here, mayMakeIn };
}
