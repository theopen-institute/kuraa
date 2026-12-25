<script setup lang="ts">
// Settings › You › Workspaces (decisions 0463, 0532, 0880): each workspace on this computer's list, in the order you
// arranged them, which the workspaces' menu follows, with its key, which follows the order too: the first in the menu
// ⌘1, the second ⌘2, to the ninth. A row is dragged to its place, or moved by its ↑ and ↓; its box at the right,
// ticked, has it in the menu, and unticked leaves it out (0880: greyed here, no key, still on this device). Where
// workspaces have no keys (a browser off a Mac, whose tabs have them), it says so, and they are still arranged here. A setting of yours, kept in step among your
// computers (0205); set differently on this device where it is (0241). One section with your workspaces on your other
// devices and not here (0484), given beneath the order as its slot (YourWorkspacesSetting). Under each name, where else
// the workspace is (1025): your other devices and its servers, or only here.
import { computed, inject, onBeforeUnmount, ref, type Directive } from 'vue';
import type { HubWorkspace } from './api.js';
import DeviceOverride from './DeviceOverride.vue';
import HelpTip from './HelpTip.vue';
import { keyLabel } from './keys.js';
import { pageDrag } from './pageDrags.js';
import { S } from './strings.js';
import { WORKSPACE_KEYS } from './workspaceKeys.js';
import type { DeviceOverrides } from './you.js';

/** `where`: where else each workspace is (1025), by its id on the list; none said where it cannot be told. */
const props = defineProps<{ here?: DeviceOverrides | null; where?: Record<string, string[]> | null }>();
const whereSaid = (w: HubWorkspace) => {
  const at = props.where?.[w.id];
  return at ? (at.length ? S.workspaceKeys.alsoOn(at) : S.workspaceKeys.onlyHere) : null;
};

const wk = inject(WORKSPACE_KEYS, null);
/** Workspaces on this device's list, to arrange. */
const listed = computed(() => !!wk && wk.workspaces.value.length > 0);
/** A workspace's key, as the app spells keys: none after the ninth. */
const keyOf = (w: HubWorkspace) => {
  const k = wk!.keyOf(w);
  return k ? keyLabel(k) : '';
};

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
      {{ S.workspaceKeys.legend }}<HelpTip :text="`${S.workspaceKeys.intro} ${S.workspaceKeys.about}`" :about="S.workspaceKeys.legend" />
      <DeviceOverride v-if="here && listed" setting="workspaceOrder" :also="['workspaceHidden']" :overrides="here" part="offer" offered />
    </legend>
    <template v-if="wk && listed">
    <ul v-rows class="workspace-order" :aria-label="S.workspaceKeys.order">
      <li
        v-for="(w, i) in wk.workspaces.value"
        :key="w.id"
        v-arrange="w.id"
        :class="['workspace-key-row', dropClass(w.id), { 'workspace-dragging': dragging === w.id, 'workspace-hidden': wk.hidden(w) }]"
        :data-testid="`workspace-row:${w.id}`"
      >
        <svg class="workspace-grip" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.4" /><circle cx="15" cy="6" r="1.4" /><circle cx="9" cy="12" r="1.4" /><circle cx="15" cy="12" r="1.4" /><circle cx="9" cy="18" r="1.4" /><circle cx="15" cy="18" r="1.4" /></svg>
        <span class="workspace-key-words">
          <span class="workspace-key-name" :title="S.workspaceKeys.drag">{{ w.name }}</span>
          <span v-if="whereSaid(w)" class="workspace-where" :title="whereSaid(w)!" :data-testid="`workspace-where:${w.id}`">{{ whereSaid(w) }}</span>
        </span>
        <span class="workspace-move">
          <button type="button" :disabled="i === 0" :title="S.workspaceKeys.up(w.name)" :aria-label="S.workspaceKeys.up(w.name)" :data-testid="`workspace-up:${w.id}`" @click="nudge(w, -1)">↑</button>
          <button type="button" :disabled="i === wk.workspaces.value.length - 1" :title="S.workspaceKeys.down(w.name)" :aria-label="S.workspaceKeys.down(w.name)" :data-testid="`workspace-down:${w.id}`" @click="nudge(w, 1)">↓</button>
        </span>
        <span v-if="wk.available" class="workspace-key" :data-testid="`workspace-key:${w.id}`">{{ keyOf(w) }}</span>
        <input
          type="checkbox"
          class="workspace-in-menu"
          :checked="!wk.hidden(w)"
          :title="S.workspaceKeys.inMenu(w.name)"
          :aria-label="S.workspaceKeys.inMenu(w.name)"
          :data-testid="`workspace-in-menu:${w.id}`"
          @change="wk.hide(w, !($event.target as HTMLInputElement).checked)"
        >
      </li>
    </ul>
    <p v-if="!wk.available" class="muted" data-testid="workspace-keys-none">{{ S.workspaceKeys.notHere }}</p>
    <DeviceOverride v-if="here" setting="workspaceOrder" :also="['workspaceHidden']" :overrides="here" part="note" kind="choices" />
    </template>
    <!-- Your workspaces on your other devices and not here (0376), beneath. -->
    <slot />
  </fieldset>
</template>
