<script setup lang="ts">
// The document's ⋯ menu (decision 0065, 0192), from the top-right corner of the
// open document: the document as a whole, and how it is seen, as a menu like any
// other (0072). Its views (Source, History); under Show, the panels components
// give it (the Outline, the comments, Details), each ticked while open; what
// components add to do with it (each in a group of its own: composition mode,
// Export…, the code session's: 0082, 0092; Publish…: 0328); Save version; and the way to its
// settings (Settings › Document, where its permissions are too: 0646), Files… it keeps with it (1109), Open in… another app (0527) and the Markdown
// and shortcuts sheet; Delete… last, apart (0374: also in the file tree's menu, and not offered
// to someone who may not change it); below them, its words and when it was last saved. A file shown as it is (0764: a
// PDF, an office document) has the same menu with what is a file's: Open in…, its settings (0766), the shortcuts, Delete…. What is done at a
// place in its text (Find, a table, the next conflict, a split) is not here but
// at its keys, and the structure of documents in the file tree's menus (0192). Each item says its
// keys, if it has any. Reka UI's dropdown menu (0160), under the ⋯ button: arrow
// keys, Home and End move between the items, as does typing their first
// letters; Escape, Tab, a press outside, or choosing one closes it, and focus
// goes back where it was. Keys for the page wait while it is open. Where the system's own menus can show it whole, its
// heading and its foot among it (1017: an iPhone's), the system draws it.
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuSeparator } from 'reka-ui';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { RoomStatus } from './types.js';
import { time } from './labels.js';
import { APP_KEYS, keyLabel } from './keys.js';
import { S } from './strings.js';
import { focusBack, focusPlace, holdKeys } from './focus.js';
import type { FeatureMenuItem } from '@kuraa-writer/page-kit';
import type { PopupMenuItem } from '@kuraa-writer/platform-kit';
import { MENU_DRAWER, systemItem } from './webPlatform.js';
import type { MenuLine } from './commands.js';

const props = defineProps<{
  /** What the open file is called: its title, or its filename. */
  name: string | null;
  /** The document's type; null for a file shown as it is (0764: a PDF), whose menu has what is a file's alone. */
  type: DocumentType | null;
  status: RoomStatus | null;
  /** Whether it can be switched to its source: a document's, or an SVG's code (1116). */
  hasSource: boolean;
  showSource: boolean;
  /** The formatting bar over the text (0396): shown. */
  formatBar?: boolean;
  /** What it opens under (the ⋯ button), its right edge with the button's. */
  anchor: HTMLElement;
  /** This person may not change the document (0066): what would change it is not offered (0136). */
  readOnly?: boolean;
  /** What features add (0082, 0092, 0192): their panels, under Show; the rest in groups of their own. */
  featureMenu?: { panels: (FeatureMenuItem & { checked: boolean })[]; groups: MenuLine[][] };
  /** The device can hand the file to another app (0527: openIn.ts): Open in… is offered. */
  openIn?: boolean;
  /** It keeps files of its own (0109): Files… is offered. */
  ownFiles?: boolean;
  /** Lines features add to the foot, above whether it is saved (0094: its word count). */
  featureFooter?: { text: string; testid?: string; title?: string; run?(): void }[];
}>();
const emit = defineEmits<{
  toggleSource: [];
  toggleFormatBar: [];
  /** Settings, at the document's section. */
  settings: [];
  help: [];
  /** Open the file in another app (0527). */
  openIn: [];
  /** The files it keeps with it (1109). */
  files: [];
  /** Delete the document, once the person says so (0374). */
  remove: [];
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
  /** It takes something away: red. */
  danger?: boolean;
  /** A line of words, not to be chosen (a feature's: 0092), with its classes. */
  note?: string;
  className?: string;
  /** A heading over the group it begins (0192: Show). */
  heading?: string;
}

const layout = computed(() => !!props.type?.lines);
/** A touch screen, whose formatting bar is at the foot while typing (0315), not one to show or hide. */
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * The items, in groups with a line between them (0192): how it is seen (Source); its panels, under Show (History's,
 * 0317); what each feature adds to do with it (Save version); the document's own; and deleting it, apart from the rest
 * (0374), as the file tree's menu has it, at once with Undo (0397), not for someone who may not change it. One list for
 * this menu and the system's (1017).
 */
const groups = computed<Item[][]>(() => {
  const view: Item[] = [];
  // A file shown as it is (0764) is seen one way, by its own view: no Source (but an SVG's code), no formatting bar.
  if (props.hasSource) view.push({ label: S.menu.source, checked: props.showSource, testid: 'toggle-source', run: () => then(() => emit('toggleSource')) });
  // The formatting bar over the text (0396), on a computer: a touch screen has its own at the foot while typing.
  if (props.type && !layout.value && !coarse) view.push({ label: S.menu.formatBar, checked: !!props.formatBar, testid: 'toggle-format-bar', run: () => then(() => emit('toggleFormatBar')) });
  const panels: Item[] = (props.featureMenu?.panels ?? []).map((i, n) => ({ label: i.label, keys: i.keys, testid: i.testid, title: i.title, disabled: i.disabled, checked: i.checked, ...(n ? {} : { heading: S.menu.show }), run: () => then(() => i.run()) }));
  const features: Item[][] = (props.featureMenu?.groups ?? []).map((g) => g.map((i) => ('note' in i
    ? { label: i.note, note: i.note, title: i.title, testid: i.testid, className: i.className, run: () => undefined }
    : { label: i.label, keys: i.keys, testid: i.testid, title: i.title, disabled: i.disabled, run: () => then(() => i.run()) })));
  // What is only things to do, together (History's Save version among them, 0317); a group that says how something
  // stands (the code session's: its state, then what to do with it) a group of its own.
  const actions = features.filter((g) => !g.some((i) => i.note !== undefined)).flat();
  const told = features.filter((g) => g.some((i) => i.note !== undefined));
  const own: Item[] = [
    ...(props.openIn ? [{ label: S.openIn.menu, testid: 'menu-open-in', run: () => then(() => emit('openIn')) }] : []),
    ...(props.ownFiles ? [{ label: S.ownFiles.menu, testid: 'menu-own-files', run: () => then(() => emit('files')) }] : []),
    // Every file's settings (0766): a shown file's fields and permissions too.
    { label: S.menu.documentSettings, testid: 'menu-document', run: () => then(() => emit('settings')) },
    { label: S.menu.help, keys: APP_KEYS.help, testid: 'menu-help', run: () => then(() => emit('help')) },
  ];
  const away: Item[] = props.readOnly ? [] : [{ label: S.common.delete, danger: true, testid: 'menu-delete', run: () => then(() => emit('remove')) }];
  return [view, panels, actions, ...told, own, away].filter((g) => g.length);
});

/** Whether what was typed here is saved (at the host), in plain words; then the latest version, if there is one this session. */
const saveState = computed(() => (!props.status ? '' : props.status.unsynced === 0 ? S.menu.allSaved : props.status.connection === 'connected' ? S.menu.saving : S.menu.notSaved(props.status.unsynced)));
const lastVersion = computed(() => (props.status?.lastCommitAt ? S.menu.lastVersion(time(props.status.lastCommitAt)) : ''));

/** The foot, under one rule: what features add (the word count; one that does something is chosen as an item is), then whether it is saved. */
const foot = computed(() => (props.featureFooter ?? []).map((l) => ({ ...l, ...(l.run ? { run: () => then(() => l.run!()) } : {}) })));

/** The menu as the system's (1017): the same lists, as it opens; its heading, its notes and its foot lines to read. */
function drawnBySystem(): Promise<string | null> | null {
  const drawer = inject(MENU_DRAWER, null);
  if (!drawer) return null;
  const runs: ((() => void) | undefined)[] = [];
  const add = (i: Omit<PopupMenuItem, 'id'>, run?: () => void) => systemItem(String(runs.push(run) - 1), i);
  const read = (label: string, line: 'heading' | 'note' = 'note') => add({ label, line });
  const sections = [
    ...groups.value.map((g) => g.flatMap((i) => [...(i.heading ? [read(i.heading, 'heading')] : []), i.note !== undefined ? read(i.note) : add(i, i.run)])),
    [...foot.value.map((l) => (l.run ? add({ label: l.text }, l.run) : read(l.text))), ...(saveState.value ? [read([saveState.value, lastVersion.value].filter(Boolean).join(' · '))] : [])],
  ].filter((g) => g.length);
  const box = props.anchor.getBoundingClientRect();
  return drawer({ at: { x: box.left + box.width / 2, y: box.bottom }, items: sections.flatMap((g, n) => (n ? [null, ...g] : g)) })?.then((id) => {
    if (id === null) close();
    else runs[Number(id)]?.();
    return id;
  }) ?? null;
}
const drawn = drawnBySystem();
const elsewhere = ref(!!drawn);
drawn?.catch((e: unknown) => {
  console.error('[kuraa] the menu could not be drawn by the system: drawn here', e);
  elsewhere.value = false;
});

</script>

<template>
  <DropdownMenuRoot v-if="!elsewhere" :open="true" :modal="false" @update:open="(open) => open || close()">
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
      @contextmenu.prevent
    >
      <template v-for="(group, g) in groups" :key="g">
        <DropdownMenuSeparator v-if="g" class="menu-divider" />
        <template v-for="item in group" :key="item.label">
          <p v-if="item.heading" class="menu-heading" role="none">{{ item.heading }}</p>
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
          <DropdownMenuItem v-else as="button" type="button" class="menu-item" :class="{ danger: item.danger }" :title="item.title" :disabled="item.disabled" :data-testid="item.testid" @select.prevent="item.run()">
            <span class="menu-check" aria-hidden="true" />
            <span class="menu-label">{{ item.label }}</span>
            <span v-if="item.keys" class="menu-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span>
          </DropdownMenuItem>
        </template>
      </template>

      <div v-if="status || foot.length" class="menu-footer" role="none">
        <template v-for="line in foot" :key="line.text">
          <DropdownMenuItem v-if="line.run" as="button" type="button" class="menu-footer-line menu-footer-action" :title="line.title" :data-testid="line.testid" @select.prevent="line.run()">{{ line.text }}</DropdownMenuItem>
          <p v-else class="menu-footer-line" role="none" :title="line.title" :data-testid="line.testid">{{ line.text }}</p>
        </template>
        <p v-if="status" class="menu-footer-line" role="none" :title="status.lastCommit ? S.menu.versionDetails(status.lastCommit.slice(0, 7)) : undefined">
          <span data-testid="save-state">{{ saveState }}</span>
          <template v-if="lastVersion"> · <span data-testid="last-commit">{{ lastVersion }}</span></template>
        </p>
      </div>
    </DropdownMenuContent>
  </DropdownMenuRoot>
</template>
