<script setup lang="ts">
// Settings › You › Workspaces (decisions 0394, 0463): each workspace on this computer's list, in the order you arranged
// them, which the workspaces' menu follows, with the number its key has, or none (as each is at first). A row is
// dragged to its place, or moved by its ↑ and ↓. Giving a number that is taken moves it. Numbers given to workspaces
// not on this computer are listed apart, each to be freed. Where workspaces have no keys (a browser off a Mac, whose
// tabs have them), it says so, and they are still arranged here. Settings of yours, kept in step among your computers
// (0205); set differently on this device, the order and the keys together, where they are (0241). One section with your
// workspaces on your other devices and not here (0484), given beneath the order as its slot (YourWorkspacesSetting).
import { computed, inject, onBeforeUnmount, ref, type Directive } from 'vue';
import type { HubWorkspace } from './api.js';
import DeviceOverride from './DeviceOverride.vue';
import HelpTip from './HelpTip.vue';
import { keyLabel, WORKSPACE_NUMBERS } from './keys.js';
import { pageDrag } from './pageDrags.js';
import { S } from './strings.js';
import { WORKSPACE_KEYS } from './workspaceKeys.js';
import type { DeviceOverrides } from './you.js';

defineProps<{ here?: DeviceOverrides | null }>();

const wk = inject(WORKSPACE_KEYS, null);
/** Workspaces on this device's list, to arrange. */
const listed = computed(() => !!wk && wk.workspaces.value.length > 0);
const label = (n: number) => keyLabel(wk!.spec(n)!);
const numberOf = (w: HubWorkspace) => wk!.numberOf(w) ?? 0;
function choose(w: HubWorkspace, value: string) {
  const n = Number(value);
  wk!.set(w, n ? n : null);
}

/** Where a workspace is among them now. */
const placeOf = (id: string) => wk!.workspaces.value.findIndex((w) => w.id === id);
/** Move a workspace by one place (−1 up, 1 down). */
function nudge(w: HubWorkspace, by: -1 | 1) {
  const at = placeOf(w.id);
  if (at + by >= 0 && at + by < wk!.workspaces.value.length) wk!.move(w, at + by);
}

// Dragged to its place: each row an item to drag and a place to drop one, by its top or bottom edge (as a set's
// columns are arranged, 0161).
const drag = pageDrag('core:workspace-order');
const ROWS = Symbol('workspace order');
type Moved = { rows: symbol; id: string };
const ours = (data: unknown): data is Moved => typeof data === 'object' && data !== null && (data as Moved).rows === ROWS && typeof (data as Moved).id === 'string';
const dragging = ref<string | null>(null);
const dropAt = ref<{ id: string; side: 'before' | 'after' } | null>(null);
const idAt = new WeakMap<HTMLElement, string>();
const stops = new WeakMap<HTMLElement, () => void>();
function dropped(id: string, onto: string, side: 'before' | 'after') {
  const w = wk!.workspaces.value.find((x) => x.id === id);
  const from = placeOf(id);
  let to = placeOf(onto) + (side === 'after' ? 1 : 0);
  if (!w || from < 0 || to < 0) return;
  if (from < to) to -= 1;
  if (to !== from) wk!.move(w, to);
}
const vArrange: Directive<HTMLElement, string> = {
  mounted(el, { value }) {
    idAt.set(el, value);
    const stopItem = drag.item(el, { data: () => ({ rows: ROWS, id: idAt.get(el)! }) });
    const stopTarget = drag.target(el, {
      accepts: (d) => ours(d.data) && d.data.id !== idAt.get(el),
      sticky: true,
      hitbox: 'vertical',
      over: (where) => {
        const id = idAt.get(el)!;
        if (where?.edge) dropAt.value = { id, side: where.edge === 'top' ? 'before' : 'after' };
        else if (dropAt.value?.id === id) dropAt.value = null;
      },
      drop: (d, where) => {
        if (ours(d.data) && where.edge) dropped(d.data.id, idAt.get(el)!, where.edge === 'top' ? 'before' : 'after');
      },
    });
    stops.set(el, () => {
      stopItem();
      stopTarget();
    });
  },
  updated(el, { value }) {
    idAt.set(el, value);
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
/** The rows together: a drop between two lands by the one last pointed at. */
const vRows: Directive<HTMLElement> = {
  mounted(el) {
    stops.set(el, drag.target(el, { accepts: (d) => ours(d.data), drop: () => {} }));
  },
  beforeUnmount(el) {
    stops.get(el)?.();
  },
};
const stopDrag = drag.onDrag(({ phase, dragged }) => {
  if (!ours(dragged.data)) return;
  if (phase === 'start') dragging.value = dragged.data.id;
  else if (phase === 'end') {
    dragging.value = null;
    dropAt.value = null;
  }
});
onBeforeUnmount(stopDrag);
const dropClass = (id: string) => (dropAt.value?.id === id ? `workspace-drop-${dropAt.value.side}` : '');
</script>

<template>
  <fieldset v-if="listed || $slots.default" class="pref-group you-setting" data-testid="settings-workspace-keys">
    <legend>
      {{ S.workspaceKeys.legend }}<HelpTip :text="S.workspaceKeys.about" :about="S.workspaceKeys.legend" />
      <DeviceOverride v-if="here && listed" setting="workspaceKeys" :also="['workspaceOrder']" :overrides="here" part="offer" offered />
    </legend>
    <template v-if="wk && listed">
    <p class="muted">{{ S.workspaceKeys.intro }}</p>
    <ul v-rows class="workspace-order" :aria-label="S.workspaceKeys.order">
      <li
        v-for="(w, i) in wk.workspaces.value"
        :key="w.id"
        v-arrange="w.id"
        :class="['workspace-key-row', dropClass(w.id), { 'workspace-dragging': dragging === w.id }]"
        :data-testid="`workspace-row:${w.id}`"
      >
        <svg class="workspace-grip" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" /></svg>
        <span class="workspace-key-name" :title="S.workspaceKeys.drag">{{ w.name }}</span>
        <span class="workspace-move">
          <button type="button" :disabled="i === 0" :title="S.workspaceKeys.up(w.name)" :aria-label="S.workspaceKeys.up(w.name)" :data-testid="`workspace-up:${w.id}`" @click="nudge(w, -1)">↑</button>
          <button type="button" :disabled="i === wk.workspaces.value.length - 1" :title="S.workspaceKeys.down(w.name)" :aria-label="S.workspaceKeys.down(w.name)" :data-testid="`workspace-down:${w.id}`" @click="nudge(w, 1)">↓</button>
        </span>
        <select v-if="wk.available" :id="`workspace-key:${w.id}`" :aria-label="S.workspaceKeys.keyOf(w.name)" :value="String(numberOf(w))" :data-testid="`workspace-key:${w.id}`" @change="choose(w, ($event.target as HTMLSelectElement).value)">
          <option value="0">{{ S.workspaceKeys.none }}</option>
          <option v-for="n in WORKSPACE_NUMBERS" :key="n" :value="String(n)">{{ label(n) }}</option>
        </select>
      </li>
      <template v-if="wk.available">
        <li v-for="n in wk.elsewhere.value" :key="`elsewhere:${n}`" class="workspace-key-row workspace-key-elsewhere">
          <span class="muted workspace-key-name">{{ S.workspaceKeys.elsewhere(label(n)) }}</span>
          <button type="button" class="link" :data-testid="`workspace-key-free:${n}`" @click="wk.clear(n)">{{ S.workspaceKeys.free }}</button>
        </li>
      </template>
    </ul>
    <p v-if="!wk.available" class="muted" data-testid="workspace-keys-none">{{ S.workspaceKeys.notHere }}</p>
    <DeviceOverride v-if="here" setting="workspaceKeys" :also="['workspaceOrder']" :overrides="here" part="note" kind="choices" />
    </template>
    <!-- Your workspaces on your other devices and not here (0376), beneath. -->
    <slot />
  </fieldset>
</template>
