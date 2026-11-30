<script setup lang="ts">
// Notes, as the Library lists them (0177, step 3): an item's, or a library's
// own (notes on their own). Each read below itself on a click; then, where it is
// linked to a document of the workspace, how the two stand (Open, Sync now,
// Unlink); else Link into the workspace, Copy into the workspace, and Link the
// open document to it; and Edit in place, in the Library's window.
import { ref, shallowRef } from 'vue';
import type { NavigationContext, ReferenceLinkView, ReferenceNoteReadView, ReferenceNoteView, ReferenceService } from '@kuraa/feature-kit/client';
import { editing } from './store.js';
import { S } from './strings.js';

const props = defineProps<{
  ctx: NavigationContext;
  refs: ReferenceService;
  notes: ReferenceNoteView[];
  links: ReferenceLinkView[];
  /** The Markdown document open, if one is. */
  openDocument: string | null;
}>();
const emit = defineEmits<{ links: [links: ReferenceLinkView[]] }>();

const openNote = ref<string | null>(null);
const noteRead = shallowRef<ReferenceNoteReadView | null>(null);
const copying = ref(false);
const linking = ref(false);
const syncing = ref(false);
const linkOf = (note: string) => props.links.find((l) => l.note === note) ?? null;
const linkedDoc = (path: string) => props.links.find((l) => l.path === path) ?? null;
const warn = (e: unknown) => props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
const reload = async (now = false) => emit('links', await props.refs.links(now));

async function readNote(id: string) {
  if (openNote.value === id) {
    openNote.value = null;
    noteRead.value = null;
    return;
  }
  openNote.value = id;
  noteRead.value = null;
  try {
    const r = await props.refs.note(id);
    if (openNote.value === id) noteRead.value = r;
  } catch (e) {
    warn(e);
  }
}

/** The folder of the document open, where a copy or a linked document goes (none: the top). */
function folderOpen(): string {
  const p = props.ctx.selected();
  return p && p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
}

async function copyNote(id: string) {
  copying.value = true;
  try {
    const r = await props.refs.copyNote(id, folderOpen());
    // Just made: openFile asks the host for the files first, where the list does not have it yet.
    props.ctx.openFile(r.path);
    if (r.lost.length) props.ctx.notify(S.copiedLeaving(r.lost), 'info');
  } catch (e) {
    warn(e);
  } finally {
    copying.value = false;
  }
}

async function linkNote(id: string) {
  linking.value = true;
  try {
    const r = await props.refs.linkNote(id, folderOpen());
    await reload();
    props.ctx.openFile(r.path);
  } catch (e) {
    warn(e);
  } finally {
    linking.value = false;
  }
}

/** The note itself edited in place, in the Library's window. */
function editInPlace(id: string) {
  editing.value = id;
  props.ctx.openPanel('note');
}

/** The document open linked to a note there is already: it takes the note's text (asked first). */
async function linkOpen(id: string, title: string) {
  const path = props.openDocument;
  if (!path) return;
  if (!(await props.ctx.ui.askConfirm(S.linkOpenAsk(path, title || S.untitledNote), S.linkOpenOk))) return;
  linking.value = true;
  try {
    await props.refs.linkDocument(id, path);
    await reload();
  } catch (e) {
    warn(e);
  } finally {
    linking.value = false;
  }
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
    <li v-for="n in notes" :key="n.id" :data-testid="`library-note:${n.id}`">
      <button type="button" class="library-note-title" :aria-expanded="openNote === n.id" @click="readNote(n.id)">
        <span class="library-caret" :class="{ open: openNote === n.id }" aria-hidden="true">›</span>{{ n.title || S.untitledNote }}
      </button>
      <div v-if="openNote === n.id" class="library-note-body">
        <template v-if="noteRead && noteRead.note.id === n.id">
          <!-- Drawn by the host from the Markdown's own schema: nothing of the note's HTML. -->
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="library-note-text" data-testid="library-note-text" v-html="noteRead.shown" />
          <!-- Linked to a document of the workspace: how the two stand, and that document opened. -->
          <div v-if="linkOf(n.id)" class="library-link-state" data-testid="library-linked">
            <p>{{ S.linkedTo(linkOf(n.id)!.path) }} <span :class="`library-state-${linkOf(n.id)!.state}`" data-testid="library-link-state">{{ S.linkState[linkOf(n.id)!.state] }}</span></p>
            <p v-for="w in linkOf(n.id)!.why ?? []" :key="w" class="muted">{{ w }}</p>
            <div class="library-actions">
              <button type="button" class="primary" data-testid="library-linked-open" @click="ctx.openFile(linkOf(n.id)!.path)">{{ S.openLinked }}</button>
              <button type="button" :disabled="syncing" data-testid="library-sync" @click="syncNow">{{ syncing ? S.syncing : S.syncNow }}</button>
              <button v-if="linkOf(n.id)!.state === 'elsewhere'" type="button" :title="S.takeOverTitle" data-testid="library-take-over" @click="takeOver(linkOf(n.id)!.path)">{{ S.takeOver }}</button>
              <button type="button" class="library-link" data-testid="library-unlink" @click="unlink(linkOf(n.id)!.path)">{{ S.unlink }}</button>
            </div>
          </div>
          <template v-else>
            <p v-if="noteRead.lost.length" class="muted">{{ S.copyLeaves(noteRead.lost) }}</p>
            <p v-if="noteRead.why?.length" class="muted" data-testid="library-cannot-link">{{ S.cannotLink(noteRead.why) }}</p>
            <div class="library-actions">
              <button type="button" class="primary" :disabled="linking || !!noteRead.why?.length" :title="S.linkTitle" data-testid="library-note-link" @click="linkNote(n.id)">{{ S.linkNote }}</button>
              <button type="button" :disabled="copying" :title="S.copyTitle" data-testid="library-note-copy" @click="copyNote(n.id)">{{ S.copyNote }}</button>
            </div>
            <button v-if="openDocument && !linkedDoc(openDocument) && !noteRead.why?.length" type="button" class="library-link" :disabled="linking" :title="S.linkOpenTitle" data-testid="library-link-open" @click="linkOpen(n.id, n.title)">{{ S.linkOpen }}</button>
          </template>
          <!-- The note itself edited, in Zotero: in a window over the page. -->
          <button type="button" class="library-link" :title="S.editTitle" data-testid="library-note-edit" @click="editInPlace(n.id)">{{ S.editInPlace }}</button>
        </template>
        <p v-else class="muted">{{ S.loading }}</p>
      </div>
    </li>
  </ul>
</template>
