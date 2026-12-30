// The width of a column of the window's, dragged by its edge (WidthDivider.vue) and kept for you in this browser:
// navigation's (0186), the inspector's, a side peek's (1112). On each device apart, as screens differ.
import { computed, ref, type ComputedRef } from 'vue';
import { browserStorage } from '@kuraa-writer/page-kit';

export interface KeptWidth {
  /** The width chosen; null, none: its first. */
  chosen: ComputedRef<number | null>;
  /** As drawn now: the width chosen, or its first, and never more than there is room for. */
  drawn: ComputedRef<number>;
  min: number;
  max: ComputedRef<number>;
  /** As it is dragged, or moved by the keys: within its bounds. */
  to(width: number): void;
  /** Let go: kept. */
  done(): void;
  /** Its first width again. */
  reset(): void;
}

/** `first`: its width while none is chosen; `most`: the widest it may be now (never less than `min`). */
export function useKeptWidth(key: string, o: { min: number; first: () => number; most: () => number }): KeptWidth {
  const { local } = browserStorage();
  const kept = Number(local.get(key) ?? NaN);
  const chosen = ref<number | null>(Number.isFinite(kept) && kept >= o.min ? kept : null);
  const max = computed(() => Math.max(o.min, o.most()));
  const done = () => (chosen.value === null ? local.remove(key) : local.set(key, String(chosen.value)));
  return {
    chosen: computed(() => chosen.value),
    drawn: computed(() => Math.min(chosen.value ?? o.first(), max.value)),
    min: o.min,
    max,
    to: (width) => (chosen.value = Math.round(Math.min(Math.max(width, o.min), max.value))),
    done,
    reset() {
      chosen.value = null;
      done();
    },
  };
}
