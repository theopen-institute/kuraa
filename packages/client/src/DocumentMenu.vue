<script setup lang="ts">
// The document's ⋯ menu (decision 0065), from the top-right corner of the open
// document: what to do with it, as a menu like any other (0072). Its views
// (Source, History, Export…), writing in it (Find and replace, Outline, Insert
// table, Next conflict), Save version, what features add (each in a group of its
// own: Preview's, the comments', the code session's: 0082, 0092), and the way to
// its permissions, its settings (Settings › Document) and the Markdown
// and shortcuts sheet; below them, when it was last saved. Each item says its
// keys, if it has any. Reka UI's dropdown menu (0160), under the ⋯ button: arrow
// keys, Home and End move between the items, as does typing their first
// letters; Escape, Tab, a press outside, or choosing one closes it, and focus
// goes back where it was. Keys for the page wait while it is open.
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuSeparator } from 'reka-ui';
import type { DocumentType } from '@kuraa/kernel';
import type { EditorStatus } from './types.js';
import { time } from './labels.js';
import { APP_KEYS, keyLabel } from './keys.js';
import { S } from './strings.js';
import { focusBack, focusPlace, holdKeys } from './focus.js';
import type { MenuLine } from './commands.js';

const props = defineProps<{
  /** What the open file is called: its title, or its filename. */
  name: string | null;
  type: DocumentType;
  status: EditorStatus | null;
  showSource: boolean;
  historyOpen: boolean;
  /** How many conflicts the open document keeps. */
  conflicts?: number;
  /** What it opens under (the ⋯ button), its right edge with the button's. */
  anchor: HTMLElement;
  /** The workspace is shared with other people's devices: Permissions… is offered (0066). */
  shared?: boolean;
  /** This person may not change the document (0066): what would change it is not offered (0136). */
  readOnly?: boolean;
  /** What features add (0082, 0092): groups of their own, after the versions; an item or a line of words each. */
  featureGroups?: MenuLine[][];
  /** Lines features add to the foot, above whether it is saved (0094: its word count). */
  featureFooter?: { text: string; testid?: string; title?: string; run?(): void }[];
}>();
const emit = defineEmits<{
  toggleSource: [];
  toggleHistory: [];
  saveVersion: [];
  find: [];
  insertTable: [];
  nextConflict: [];
  /** Settings, at the document's section. */
  settings: [];
  /** The document's permissions: who can read it, and who can change it (0066, 0067). */
  permissions: [];
  help: [];
  close: [];
}>();

const root = useTemplateRef<InstanceType<typeof DropdownMenuContent>>('root');
const close = () => emit('close');
// Where focus was (and the caret), to go back to as it closes, unless focus has gone on
// meanwhile (what was chosen opened something: the find bar, a question).
const previous = focusPlace();
let release = () => {};
onMounted(() => {
  release = holdKeys();
});
onBeforeUnmount(() => {
  release();
  const now = document.activeElement;
  const inside = !!now && !!(root.value?.$el as HTMLElement | undefined)?.contains(now);
  if ((inside || !now || now === document.body) && previous.el?.isConnected) focusBack(previous);
});
/** A press on the ⋯ button closes it by the button's own click. */
function outside(e: CustomEvent<{ originalEvent: PointerEvent }>) {
  if (props.anchor.contains(e.detail.originalEvent.target as Node)) e.preventDefault();
}
/** Opened with its first item focused, ready for Enter. */
function focusFirst(e: Event) {
  e.preventDefault();
  (e.target as HTMLElement | null)?.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')?.focus({ preventScroll: true });
}

/** Close the menu, then do something (the menu is out of the way first). */
function then(fn: () => void) {
  emit('close');
  fn();
}

interface Item {
  label: string;
  run: () => void;
  testid?: string;
  /** Its keys (keys.ts), shown at its right. */
  keys?: string;
  /** A view that is on or off: shown with a tick when on. */
  checked?: boolean;
  title?: string;
  disabled?: boolean;
  /** A line of words, not to be chosen (a feature's: 0092), with its classes. */
  note?: string;
  className?: string;
}

const layout = computed(() => !!props.type.editor?.layout);

/** The items, in groups with a line between them: the core's, then each feature's; then the document's own (below). */
const groups = computed<Item[][]>(() => {
  const view: Item[] = [];
  if (!layout.value) view.push({ label: S.menu.source, checked: props.showSource, testid: 'toggle-source', run: () => then(() => emit('toggleSource')) });
  view.push({ label: S.menu.history, checked: props.historyOpen, testid: 'menu-history', run: () => then(() => emit('toggleHistory')) });
  const writing: Item[] = [];
  if (!layout.value && !props.showSource) {
    writing.push({ label: S.menu.find, keys: APP_KEYS.find, testid: 'menu-find', run: () => then(() => emit('find')) });
    if (!props.readOnly) writing.push({ label: S.menu.insertTable, keys: 'Mod-Alt-t', testid: 'menu-insert-table', run: () => then(() => emit('insertTable')) });
    if (props.conflicts) writing.push({ label: S.menu.nextConflict, keys: 'F8', testid: 'menu-next-conflict', run: () => then(() => emit('nextConflict')) });
  }
  const versions: Item[] = [{ label: S.menu.saveVersion, testid: 'menu-save-version', run: () => then(() => emit('saveVersion')) }];
  const features: Item[][] = (props.featureGroups ?? []).map((g) => g.map((i) => ('note' in i
    ? { label: i.note, note: i.note, title: i.title, testid: i.testid, className: i.className, run: () => undefined }
    : { label: i.label, keys: i.keys, testid: i.testid, title: i.title, disabled: i.disabled, run: () => then(() => i.run()) })));
  return [view, writing, versions, ...features].filter((g) => g.length);
});

const own = computed<Item[]>(() => [
  ...(props.shared ? [{ label: S.permissions.menu, testid: 'menu-permissions', run: () => then(() => emit('permissions')) }] : []),
  { label: S.menu.documentSettings, testid: 'menu-document', run: () => then(() => emit('settings')) },
  { label: S.menu.help, keys: APP_KEYS.help, title: S.menu.helpTitle(keyLabel(APP_KEYS.help)), testid: 'menu-help', run: () => then(() => emit('help')) },
]);

</script>

<template>
  <DropdownMenuRoot :open="true" :modal="false" @update:open="(open) => open || close()">
    <DropdownMenuContent
      ref="root"
      class="document-menu"
      :aria-label="name ? `${S.docMenu.label}: ${name}` : S.docMenu.label"
      :reference="anchor"
      side="bottom"
      align="end"
      :side-offset="4"
      :collision-padding="8"
      data-testid="document-menu"
      @open-auto-focus="focusFirst"
      @close-auto-focus.prevent
      @pointer-down-outside="outside"
      @focus-outside.prevent
      @keydown.tab.prevent="close"
    >
      <template v-for="(group, g) in groups" :key="g">
        <DropdownMenuSeparator v-if="g" class="menu-divider" />
        <template v-for="item in group" :key="item.label">
          <p v-if="item.note !== undefined" class="menu-note" role="none"><span :class="item.className" :title="item.title" :data-testid="item.testid">{{ item.note }}</span></p>
          <DropdownMenuCheckboxItem
            v-else-if="item.checked !== undefined"
            as="button"
            type="button"
            :model-value="item.checked"
            class="menu-item"
            :title="item.title"
            :disabled="item.disabled"
            :data-testid="item.testid"
            @select.prevent="item.run()"
          >
            <span class="menu-check" aria-hidden="true">{{ item.checked ? '✓' : '' }}</span>
            <span class="menu-label">{{ item.label }}</span>
            <span v-if="item.keys" class="menu-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span>
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem v-else as="button" type="button" class="menu-item" :title="item.title" :disabled="item.disabled" :data-testid="item.testid" @select.prevent="item.run()">
            <span class="menu-check" aria-hidden="true" />
            <span class="menu-label">{{ item.label }}</span>
            <span v-if="item.keys" class="menu-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span>
          </DropdownMenuItem>
        </template>
      </template>

      <DropdownMenuSeparator class="menu-divider" />
      <DropdownMenuItem v-for="item in own" :key="item.label" as="button" type="button" class="menu-item" :title="item.title" :data-testid="item.testid" @select.prevent="item.run()">
        <span class="menu-check" aria-hidden="true" />
        <span class="menu-label">{{ item.label }}</span>
        <span v-if="item.keys" class="menu-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span>
      </DropdownMenuItem>

      <!-- The foot, under one rule: what features add (the word count), then whether it is saved. -->
      <div v-if="status || featureFooter?.length" class="menu-footer" role="none">
        <template v-for="line in featureFooter ?? []" :key="line.text">
          <!-- A line that does something is chosen as an item is (click, Enter; the arrows reach it). -->
          <DropdownMenuItem v-if="line.run" as="button" type="button" class="menu-footer-line menu-footer-action" :title="line.title" :data-testid="line.testid" @select.prevent="then(() => line.run!())">{{ line.text }}</DropdownMenuItem>
          <p v-else class="menu-footer-line" role="none" :title="line.title" :data-testid="line.testid">{{ line.text }}</p>
        </template>
        <p v-if="status" class="menu-footer-line" role="none" :title="status.lastCommit ? S.menu.versionDetails(status.lastCommit.slice(0, 7)) : undefined">
          <!-- Whether what was typed here is saved (at the host), in plain words; then the latest version, if there is one this session. -->
          <span data-testid="save-state">{{ status.unsynced === 0 ? S.menu.allSaved : status.connection === 'connected' ? S.menu.saving : S.menu.notSaved(status.unsynced) }}</span>
          <template v-if="status.lastCommitAt"> · <span data-testid="last-commit">{{ S.menu.lastVersion(time(status.lastCommitAt)) }}</span></template>
        </p>
      </div>
    </DropdownMenuContent>
  </DropdownMenuRoot>
</template>
