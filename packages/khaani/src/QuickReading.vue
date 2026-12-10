<script setup lang="ts">
// Quick start, under the new observation (0570): a new reading response. What is typed finds items of the person's
// reference libraries (the Library's, where it is in use), listed under the field. Enter alone makes a reading response
// of that title, reading nothing yet; one of the items chosen (↓ and Enter, or clicked) makes it from the item: its title
// the item's, its `source` the item's address, and, where the library lets Kuraa add notes, a new note on the item made
// from it and linked to it (the Library's New note from this document), kept in step both ways. Where the project names
// a library (0600: a Zotero group), items are found in it alone, so only its items are linked; named beside the label,
// chosen in Settings › Components › Kuraa Khaani (the name opens it there).
import { computed, onBeforeUnmount, ref } from 'vue';
import type { ReferenceMatch } from '@kuraa-writer/library/contract';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView }>();
const refs = props.p.refs;

/** How many items are listed, and how long typing pauses before they are looked for. */
const LISTED = 8;
const PAUSE = 150;

const draft = ref('');
const making = ref(false);
const matches = ref<ReferenceMatch[]>([]);
/** Why nothing can be found, where nothing can (the project's library not reached, no key): said under the field. */
const reason = ref<string | null>(null);
/** The project's library, by name; null for every library of the writer's. */
const libraryName = computed(() => props.p.library.value?.name ?? null);
/** The item chosen with ↓ ↑, or -1: none, Enter makes a new one. */
const active = ref(-1);
const open = computed(() => matches.value.length > 0);
const uid = `khaani-quick-reading-${Math.random().toString(36).slice(2, 8)}`;

let timer: ReturnType<typeof setTimeout> | undefined;
let asked = 0;
function typed() {
  active.value = -1;
  clearTimeout(timer);
  const text = draft.value.trim();
  if (!refs || text.length < 2) {
    asked++;
    matches.value = [];
    reason.value = null;
    return;
  }
  timer = setTimeout(() => void look(text), PAUSE);
}
async function look(text: string) {
  const n = ++asked;
  try {
    const r = await props.p.findItems(text);
    if (n !== asked) return;
    matches.value = r.items.slice(0, LISTED);
    // Only where a library was named: with none, a reason is the Library's own (no key yet), said where it is set.
    reason.value = !r.items.length && libraryName.value ? (r.reason ?? null) : null;
  } catch {
    if (n === asked) matches.value = [];
  }
}
onBeforeUnmount(() => {
  clearTimeout(timer);
  asked++;
});

function move(by: number) {
  if (!open.value) return;
  const n = matches.value.length;
  // From none, ↓ goes to the first and ↑ to the last; past either end, back to none.
  const next = active.value + by;
  active.value = next < -1 ? n - 1 : next >= n ? -1 : next;
}
function close() {
  asked++;
  matches.value = [];
  reason.value = null;
  active.value = -1;
}

async function enter() {
  const chosen = active.value >= 0 ? matches.value[active.value] : undefined;
  if (chosen) return fromItem(chosen);
  const title = draft.value.trim();
  if (!title) return;
  await made(() => props.p.make('reading-response', title));
}
async function fromItem(item: ReferenceMatch) {
  await made(async () => {
    const path = await props.p.make('reading-response', item.title || draft.value.trim(), { source: item.id });
    if (path && refs) {
      try {
        await refs.newNote(item.id, path);
      } catch (e) {
        props.p.ctx.notify(S.noNote(props.p.ctx.explain(e).text));
      }
    }
    return path;
  });
}
/** A reading response made, as `make` makes it: the field emptied where it was, kept where it was not. */
async function made(make: () => Promise<string | null>) {
  if (making.value) return;
  making.value = true;
  try {
    if (await make()) {
      draft.value = '';
      close();
    }
  } finally {
    making.value = false;
  }
}
</script>

<template>
  <div class="khaani-quick-one" data-kind="reading-response">
    <div class="khaani-quick-label-row">
      <label class="khaani-quick-label" :for="`${uid}-input`">{{ S.quickReading }}</label>
      <button
        v-if="refs"
        type="button"
        class="khaani-link khaani-quick-library"
        :title="S.libraryInSettings"
        data-testid="khaani-quick-reading-library"
        @click="p.openLibrarySettings()"
      >{{ libraryName ?? S.everyLibrary }}</button>
    </div>
    <div class="khaani-quick-find">
      <input
        :id="`${uid}-input`"
        v-model="draft"
        class="khaani-new"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-controls="`${uid}-list`"
        :aria-activedescendant="active >= 0 ? `${uid}-${active}` : undefined"
        :placeholder="refs ? S.quickReadingPlaceholder(libraryName) : ''"
        :readonly="making"
        data-testid="khaani-quick-reading"
        @input="typed"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="enter"
        @keydown.escape="open && ($event.preventDefault(), close())"
      />
      <ul v-show="open" :id="`${uid}-list`" class="khaani-quick-matches" role="listbox" :aria-label="S.quickReading">
        <li
          v-for="(m, i) in matches"
          :id="`${uid}-${i}`"
          :key="m.id"
          role="option"
          :aria-selected="i === active"
          class="khaani-quick-match"
          :data-testid="`khaani-quick-reading-match:${i}`"
          @mousedown.prevent
          @mousemove="active = i"
          @click="fromItem(m)"
        >
          <span class="khaani-quick-match-title">{{ m.title }}</span>
          <span class="khaani-muted">{{ S.itemLabel(m.authors, m.year, '') }}<template v-if="m.library"> · {{ m.library }}</template></span>
        </li>
      </ul>
    </div>
    <p v-if="open && active < 0" class="khaani-muted khaani-quick-hint">{{ S.quickReadingHint(draft.trim(), libraryName) }}</p>
    <p v-else-if="reason" class="khaani-muted khaani-quick-hint" data-testid="khaani-quick-reading-reason">{{ reason }}</p>
  </div>
</template>
