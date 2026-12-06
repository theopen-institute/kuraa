<script setup lang="ts">
// Notes, as the Library lists them (0177, step 3; 0239): an item's, or a library's
// own (notes on their own). Each a row, like a file's: its title, and what can be
// done with it. Edit (in place, in the Library's window), then, where it is linked
// to a document of the workspace, how the two stand (Open, Sync, Unlink); else
// Link (a document made from it, kept in step) and Copy. Its text is read in the
// window Edit opens; whether it can be linked is said when Link is asked.
import { ref } from 'vue';
import type { PageContext } from '@kuraa-writer/feature-kit/client';
import { editing, NOTE_WINDOW } from './store.js';
import { S } from './strings.js';
import type { ReferenceLinkView, ReferenceNoteView, ReferenceService } from './contract.js';

const props = defineProps<{
  ctx: PageContext;
  /** Navigation's: the document open, where a copy or a linked document goes. */
  nav: { selected(): string | null };
  refs: ReferenceService;
  notes: ReferenceNoteView[];
  links: ReferenceLinkView[];
}>();
const emit = defineEmits<{ links: [links: ReferenceLinkView[]] }>();

/** The note something is being done to, so its buttons wait. */
const busy = ref<string | null>(null);
const syncing = ref(false);
const linkOf = (note: string) => props.links.find((l) => l.note === note) ?? null;
const warn = (e: unknown) => props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
const reload = async (now = false) => emit('links', await props.refs.links(now));

/** The folder of the document open, where a copy or a linked document goes (none: the top). */
function folderOpen(): string {
  const p = props.nav.selected();
  return p && p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
}

async function copyNote(id: string) {
  busy.value = id;
  try {
    const r = await props.refs.copyNote(id, folderOpen());
    // Just made: openFile asks the host for the files first, where the list does not have it yet.
    props.ctx.files.open(r.path);
    if (r.lost.length) props.ctx.notify(S.copiedLeaving(r.lost), 'info');
  } catch (e) {
    warn(e);
  } finally {
    busy.value = null;
  }
}

async function linkNote(id: string) {
  busy.value = id;
  try {
    const r = await props.refs.linkNote(id, folderOpen());
    await reload();
    props.ctx.files.open(r.path);
  } catch (e) {
    warn(e);
  } finally {
    busy.value = null;
  }
}

/** The note itself edited in place, in the Library's window. */
function editInPlace(id: string) {
  editing.value = id;
  props.ctx.window.open(NOTE_WINDOW);
}

async function syncNow() {
  syncing.value = true;
  try {
    await reload(true);
  } catch (e) {
    warn(e);
  } finally {
    syncing.value = false;
  }
}

/** A link kept in step from another computer, kept in step here instead. */
async function takeOver(path: string) {
  try {
    emit('links', await props.refs.takeOver(path));
  } catch (e) {
    warn(e);
  }
}

async function unlink(path: string) {
  try {
    await props.refs.unlink(path);
    await reload();
    props.ctx.notify(S.unlinked(path), 'info');
  } catch (e) {
    warn(e);
  }
}
</script>

<template>
  <ul class="library-notes" data-testid="library-notes">
    <li v-for="n in notes" :key="n.id" class="library-note-row" :data-testid="`library-note:${n.id}`">
      <span class="library-note-name" :title="n.title || S.untitledNote">{{ n.title || S.untitledNote }}</span>
      <span class="library-note-do">
        <!-- The note itself edited, in Zotero: in a window over the page. -->
        <button type="button" class="library-link" :title="S.editTitle" data-testid="library-note-edit" @click="editInPlace(n.id)">{{ S.editInPlace }}</button>
        <template v-if="linkOf(n.id)">
          <button type="button" class="library-link" :title="S.openLinkedTitle(linkOf(n.id)!.path)" data-testid="library-linked-open" @click="ctx.files.open(linkOf(n.id)!.path)">{{ S.openLinked }}</button>
          <button type="button" class="library-link" :disabled="syncing" data-testid="library-sync" @click="syncNow">{{ syncing ? S.syncing : S.syncNow }}</button>
          <button v-if="linkOf(n.id)!.state === 'elsewhere'" type="button" class="library-link" :title="S.takeOverTitle" data-testid="library-take-over" @click="takeOver(linkOf(n.id)!.path)">{{ S.takeOver }}</button>
          <button type="button" class="library-link" data-testid="library-unlink" @click="unlink(linkOf(n.id)!.path)">{{ S.unlink }}</button>
        </template>
        <template v-else>
          <button type="button" class="library-link" :disabled="busy === n.id" :title="S.linkTitle" data-testid="library-note-link" @click="linkNote(n.id)">{{ S.linkNote }}</button>
          <button type="button" class="library-link" :disabled="busy === n.id" :title="S.copyTitle" data-testid="library-note-copy" @click="copyNote(n.id)">{{ S.copyNote }}</button>
        </template>
      </span>
      <!-- Linked to a document of the workspace: which, and how the two stand. -->
      <span v-if="linkOf(n.id)" class="library-note-linked muted" data-testid="library-linked">
        {{ S.linkedTo(linkOf(n.id)!.path) }} <span :class="`library-state-${linkOf(n.id)!.state}`" data-testid="library-link-state">{{ S.linkState[linkOf(n.id)!.state] }}</span>
        <template v-for="w in linkOf(n.id)!.why ?? []" :key="w"> · {{ w }}</template>
      </span>
    </li>
  </ul>
</template>

<style>
/* As an item's files are listed: a row each, its title, then what can be done with it; wrapping where narrow. */
.library-notes { list-style: none; margin: 4px 0; padding: 0; display: grid; gap: var(--sp-2); }
.library-note-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-2) var(--sp-10); padding: var(--sp-6) var(--sp-8); border-radius: var(--r-6); font-size: var(--fs-13); }
.library-note-row:hover { background: var(--selected); }
.library-note-name { flex: 1 1 12em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-note-do { flex: none; display: flex; gap: var(--sp-10); margin-left: auto; }
.library-note-linked { flex-basis: 100%; font-size: var(--fs-11); overflow-wrap: anywhere; }
</style>
