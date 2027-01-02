<script setup lang="ts">
// Markdown and shortcuts (⌘/, the menu, the desktop app's Help menu): what can
// be typed and pressed, from the editor modules' own help and the client's keys
// (help.ts), shown for this system (⌘ or Ctrl). One row for each thing: what it
// is, what to type for it, the keys for it. Writing in one column, the app in
// the other, each one table so its columns line up; a filter narrows them
// (decision 0085).
//
// Your shortcuts (0526): Change shortcuts makes each key that may be changed a
// button. Click it and press the keys you want; Backspace leaves it with none,
// Esc as it was. Keys something else has are offered to take from it; keys the
// browser or the app keep, and those that cannot be a shortcut, are refused,
// saying why.
import { computed, nextTick, ref } from 'vue';
import { CODE_RUN_KEYS } from '@kuraa-writer/page-kit';
import type { FormatEditor, HelpItem } from '@kuraa-writer/prosemirror-kit';
import { normalKeys } from './commands.js';
import { helpMatches, helpSheet, keyOwners, listed, type HelpGroup, type KeyOwnerLine, type KeySlot, type SheetItem, type WorkspaceKeyLine } from './help.js';
import { isMac, keyLabel, RESERVED_KEYS, tabNumberSpec, WORKSPACE_NUMBERS } from './keys.js';
import { acceptable, keysOfPress, type Shortcuts } from './shortcuts.js';
import { S } from './strings.js';
import { vFocus } from './vue.js';
import ModalDialog from './ModalDialog.vue';

const props = defineProps<{
  editors: Record<string, FormatEditor>;
  workspaceKeys?: WorkspaceKeyLine[];
  /** Your shortcuts: where given, they may be changed here (0526). */
  shortcuts?: Shortcuts;
  /** The app's commands without keys at first, as you gave them keys. */
  coreKeys?: (id: string) => string;
  /** Opened to change shortcuts (Go to file's Change shortcuts…). */
  changing?: boolean;
  /** Whether the tabs and the panes have keys (0993): in the app, not in a browser. */
  tabKeys?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const query = ref('');
const changing = ref(!!props.changing && !!props.shortcuts);

/** Every line, as the keys are now. */
const all = computed<HelpGroup[]>(() =>
  helpSheet(props.editors, { workspaces: props.workspaceKeys, editorKeys: props.shortcuts?.editorKeys, coreKeys: props.coreKeys, tabKeys: props.tabKeys }),
);
/** The lines shown: those with keys or a cue; while changing, those with keys that may be given too. */
const groups = computed<HelpGroup[]>(() =>
  all.value
    .map((g) => ({ ...g, items: g.items.filter((i) => (listed(i) || (changing.value && i.slots?.some((s) => s.id))) && helpMatches(i, query.value, keyLabel)) }))
    .filter((g) => g.items.length),
);

/** Two columns, each kept in its place as the filter empties one: writing (the editor modules' and features' groups), then the app's keys. */
const columns = computed<HelpGroup[][]>(() => [groups.value.filter((g) => !g.app), groups.value.filter((g) => g.app)]);

/**
 * The keys as shown: Heading's ⌥⌘1, ⌥⌘2, ⌥⌘3 as one, ⌥⌘1–3 (the same
 * modifiers, numbers one after another); otherwise each as it is.
 */
function keyLabels(keys: string[] = []): string[] {
  const parts = keys.map((k) => /^(.*-)(\d)$/.exec(k));
  const run = keys.length > 2 && parts.every((p, i) => p && p[1] === parts[0]![1] && Number(p[2]) === Number(parts[0]![2]) + i);
  if (run) return [`${keyLabel(keys[0]!)}–${parts.at(-1)![2]}`];
  return keys.map((k) => keyLabel(k));
}

/** A key's label in the parts it may wrap between, where the sheet is narrow: after each + (Ctrl+Alt+Shift+C), but for a + that is the key itself. */
const wraps = (label: string): string[] => label.match(/[^+]*\+(?=.)|.+$/g) ?? [label];
/** A note with the keys it names in braces ({Mod-Click}) shown for this system; other braces ({r label}) as they are. */
const noteText = (item: HelpItem) => item.note?.replace(/\{((?:Mod|Ctrl|Alt|Shift)-[^}]+)\}/g, (_, k: string) => keyLabel(k));

// Changing shortcuts (0526).
const h = S.help;
/** The key being given: its line and slot. */
const recording = ref<{ item: SheetItem; slot: KeySlot } | null>(null);
/** Keys something else has, offered to take from it. */
const asking = ref<{ item: SheetItem; slot: KeySlot; keys: string; from: KeyOwnerLine } | null>(null);
/** Why the keys pressed were not given. */
const said = ref('');
/** Reset all asked once: asked again, done. */
const resetAsked = ref(false);

/** Whether you changed a slot's keys. */
const changed = (s: KeySlot) => !!props.shortcuts && Object.hasOwn(props.shortcuts.changes.value, s.id);
const anyChanged = computed(() => !!props.shortcuts && Object.keys(props.shortcuts.changes.value).length > 0);

/** Keys never given: the browser's own here, editing's and the app's menu's, the workspaces', a code chunk's. */
const kept = computed(() => {
  const out = new Map<string, string>();
  const say = (keys: string, why: string) => {
    if (!out.has(normalKeys(keys))) out.set(normalKeys(keys), why);
  };
  for (const k of props.shortcuts?.browserKeys ?? []) say(k, h.browserKeeps(keyLabel(k)));
  for (const k of Object.values(RESERVED_KEYS)) say(k, h.appKeeps(keyLabel(k)));
  say('Mod-y', h.appKeeps(keyLabel('Mod-y')));
  for (const k of Object.values(CODE_RUN_KEYS)) say(k, h.appKeeps(keyLabel(k)));
  for (const n of WORKSPACE_NUMBERS) for (const k of [`Mod-${n}`, `Ctrl-Mod-${n}`]) say(k, h.workspaceKeeps(keyLabel(k)));
  for (const n of WORKSPACE_NUMBERS) say(tabNumberSpec(n), h.appKeeps(keyLabel(tabNumberSpec(n))));
  return out;
});

const slotFor = (line: KeyOwnerLine) => line.item.slots?.find((s) => s.id === line.slot);

function toggleChanging() {
  changing.value = !changing.value;
  recording.value = null;
  asking.value = null;
  said.value = '';
}

function startRecording(e: MouseEvent, item: SheetItem, slot: KeySlot) {
  // Safari (and the desktop app's WebKit) gives a clicked button no focus: the keys pressed next are its.
  (e.currentTarget as HTMLElement | null)?.focus();
  recording.value = recording.value?.slot.id === slot.id ? null : { item, slot };
  asking.value = null;
  said.value = '';
}

/** Give a line's slot keys ('' for none), as asked: refused, offered to take from another, or given. */
function choose(item: SheetItem, slot: KeySlot, keys: string) {
  const sc = props.shortcuts;
  if (!sc) return;
  said.value = '';
  if (!keys) {
    sc.set(slot.id, '', slot.initial);
    recording.value = null;
    return;
  }
  const label = keyLabel(keys);
  if (!acceptable(keys)) {
    said.value = h.notAShortcut(label, isMac() ? '⌘' : 'Ctrl');
    return;
  }
  const why = kept.value.get(normalKeys(keys));
  if (why) {
    said.value = why;
    return;
  }
  recording.value = null;
  const from = keyOwners(all.value).get(normalKeys(keys));
  if (from && from.slot === slot.id) return;
  if (from && !from.slot) {
    said.value = h.fixedOwner(label, from.item.does);
    return;
  }
  if (from) {
    asking.value = { item, slot, keys, from };
    return;
  }
  sc.set(slot.id, keys, slot.initial);
}

/** The keys offered taken: none for what had them, these for the line asking. */
function take() {
  const a = asking.value;
  const sc = props.shortcuts;
  if (!a || !sc) return;
  const theirs = slotFor(a.from);
  sc.set(a.from.slot, '', theirs?.initial ?? '');
  sc.set(a.slot.id, a.keys, a.slot.initial);
  asking.value = null;
  refocus(a.slot.id);
}

/** A line's keys as they were at first, each you changed (the browser's own, which it never had, none). */
function reset(item: SheetItem) {
  const sc = props.shortcuts;
  if (!sc) return;
  for (const s of item.slots ?? []) {
    if (!changed(s)) continue;
    if (!s.initial || kept.value.has(normalKeys(s.initial))) sc.set(s.id, '', s.initial);
    else choose(item, s, s.initial);
    if (asking.value) return;
  }
}

function resetAll() {
  if (!resetAsked.value) {
    resetAsked.value = true;
    return;
  }
  props.shortcuts?.resetAll();
  resetAsked.value = false;
  asking.value = null;
  said.value = '';
}

/** A key pressed while a slot is being given: Esc keeps it as it was, Backspace leaves none, Tab moves on, else the keys. */
function onRecordKey(e: KeyboardEvent, item: SheetItem, slot: KeySlot) {
  if (recording.value?.slot.id !== slot.id) return;
  const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
  if (e.key === 'Tab' && plain) {
    recording.value = null;
    return;
  }
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') {
    recording.value = null;
    said.value = '';
    return;
  }
  if ((e.key === 'Backspace' || e.key === 'Delete') && plain && !e.shiftKey) {
    choose(item, slot, '');
    return;
  }
  const keys = keysOfPress(e);
  if (keys) choose(item, slot, keys);
}

const slotTitle = (item: SheetItem, s: KeySlot) => (s.keys ? h.changeKeys(item.does, keyLabel(s.keys)) : h.giveKeys(item.does));
const resetTitle = (item: SheetItem) => {
  const s = item.slots?.find(changed);
  return s?.initial ? h.backTo(keyLabel(s.initial)) : h.backToNone;
};
/** The slot's button again, once what it asked is answered (its line may be drawn anew). */
function refocus(id: string) {
  void nextTick(() => document.querySelector<HTMLElement>(`[data-slot="${CSS.escape(id)}"]`)?.focus());
}
</script>

<template>
  <ModalDialog labelledby="help-title" @escape="emit('close')" @backdrop="emit('close')">
    <div class="modal help-sheet" :class="{ 'help-changing': changing }" data-testid="help">
      <header class="help-head">
        <div class="help-heading">
          <h2 id="help-title">{{ S.help.title }}</h2>
          <p v-if="changing" class="muted">{{ h.changeAbout }}</p>
        </div>
        <input
          v-model="query"
          v-focus
          class="help-filter"
          type="search"
          :placeholder="S.help.filter"
          :aria-label="S.help.filterLabel"
          data-testid="help-filter"
        >
        <button v-if="shortcuts" type="button" :aria-pressed="changing" data-testid="help-change" @click="toggleChanging">
          {{ changing ? h.doneChanging : h.change }}
        </button>
        <button type="button" @click="emit('close')">{{ S.common.close }}</button>
      </header>
      <div class="help-body">
        <div v-if="changing && (said || asking || anyChanged)" class="help-changes" role="status" data-testid="help-said">
          <template v-if="asking">
            <span>{{ h.taken(keyLabel(asking.keys), asking.from.item.does, asking.item.does) }}</span>
            <button type="button" data-testid="help-take" @click="take">{{ h.takeIt }}</button>
            <button type="button" data-testid="help-keep" @click="asking = null">{{ h.keepIt }}</button>
          </template>
          <span v-else-if="said">{{ said }}</span>
          <button v-if="anyChanged && !asking" type="button" class="help-reset-all" data-testid="help-reset-all" @click="resetAll">
            {{ resetAsked ? h.resetAllSure : h.resetAll }}
          </button>
        </div>
        <p v-if="!groups.length" class="muted help-none" data-testid="help-none">{{ S.help.none(query.trim()) }}</p>
        <table v-for="(column, c) in columns" :key="c" class="help-column">
          <tbody v-for="g in column" :key="g.title" :data-testid="`help:${g.title}`">
            <tr class="help-group-row">
              <th colspan="3" scope="colgroup"><h3>{{ g.title }}</h3></th>
            </tr>
            <tr v-for="(item, i) in g.items" :key="i" class="help-row" :data-testid="changing && item.slots ? `help-line:${item.does}` : undefined">
              <th scope="row" class="help-does">
                {{ item.does }}<span v-if="item.note" class="help-note">{{ noteText(item) }}</span>
              </th>
              <td class="help-cue">
                <template v-if="item.type">
                  <code>{{ item.type }}</code>
                  <template v-if="item.enter">
                    <span class="help-then">{{ S.help.then }}</span>
                    <kbd>{{ keyLabel('Enter') }}</kbd>
                  </template>
                </template>
              </td>
              <td v-if="changing && item.slots" class="help-keys">
                <template v-for="(s, j) in item.slots" :key="`${s.id}|${s.initial}`">
                  <span v-if="j" class="help-or" aria-hidden="true">/</span>
                  <button
                    v-if="s.id"
                    type="button"
                    class="help-slot"
                    :class="{ 'help-slot-changed': changed(s), 'help-slot-recording': recording?.slot.id === s.id }"
                    :data-slot="s.id"
                    :title="slotTitle(item, s)"
                    :aria-label="slotTitle(item, s)"
                    data-testid="help-slot"
                    @click="startRecording($event, item, s)"
                    @keydown="onRecordKey($event, item, s)"
                    @blur="recording?.slot.id === s.id && (recording = null)"
                  >
                    <template v-if="recording?.slot.id === s.id">{{ h.pressKeys }}</template>
                    <kbd v-else-if="s.keys"><template v-for="(p, n) in wraps(keyLabel(s.keys))" :key="n"><wbr v-if="n">{{ p }}</template></kbd>
                    <template v-else>{{ h.noKeys }}</template>
                  </button>
                  <kbd v-else class="help-fixed" :title="h.fixed"><template v-for="(p, n) in wraps(keyLabel(s.keys))" :key="n"><wbr v-if="n">{{ p }}</template></kbd>
                </template>
                <button
                  v-if="item.slots.some(changed)"
                  type="button"
                  class="help-reset"
                  :title="resetTitle(item)"
                  :aria-label="resetTitle(item)"
                  data-testid="help-reset"
                  @click="reset(item)"
                >↺</button>
              </td>
              <td v-else class="help-keys">
                <template v-for="(k, j) in keyLabels(item.keys)" :key="k">
                  <span v-if="j" class="help-or" :aria-label="S.help.or">/</span>
                  <kbd :class="{ 'help-fixed': changing }" :title="changing ? h.fixed : undefined"><template v-for="(p, n) in wraps(k)" :key="n"><wbr v-if="n">{{ p }}</template></kbd>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </ModalDialog>
</template>
