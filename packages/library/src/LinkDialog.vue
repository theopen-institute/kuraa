<script setup lang="ts">
// Link to a Zotero note… (decision 0177, step 3), from a document's ⋯ menu, in
// a window over the page: an item found by a few words, then one of its notes
// (the document takes the note's text, asked first; its own stays in its
// history; nothing in Zotero changes), or A new note, made from the document,
// which the document is then linked to. Either way the two are kept in step.
import { onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import type { PageContext, SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { linkAsked } from './store.js';
import { S } from './strings.js';
import type { ReferenceNoteView, ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and its window's frame (closing it).
const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();

const refs: ReferenceService | undefined = props.ctx.service<ReferenceService>(REFERENCE_SERVICE) ?? undefined;

const path = linkAsked.value;
const text = ref('');
const items = shallowRef<{ id: string; authors: string[]; year: string; title: string; library?: string }[]>([]);
const chosen = shallowRef<{ id: string; title: string } | null>(null);
const notes = shallowRef<ReferenceNoteView[] | null>(null);
const busy = ref(false);
const failed = ref<string | null>(null);
const field = useTemplateRef<HTMLInputElement>('field');
onMounted(() => field.value?.focus());

let typing: ReturnType<typeof setTimeout> | null = null;
function find() {
  if (typing) clearTimeout(typing);
  typing = setTimeout(async () => {
    if (!refs || text.value.trim().length < 2) {
      items.value = [];
      return;
    }
    try {
      items.value = (await refs.search(text.value)).items;
    } catch (e) {
      failed.value = e instanceof Error ? e.message : String(e);
    }
  }, 150);
}

async function choose(it: { id: string; title: string }) {
  chosen.value = it;
  notes.value = null;
  try {
    notes.value = (await refs!.notes(it.id)).notes;
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}

const who = (names: string[]) => (names.length > 2 ? `${names[0]} et al.` : names.join(' & '));

async function link(note: ReferenceNoteView) {
  if (!refs || !path) return;
  if (!(await props.ctx.window.confirm(S.linkOpenAsk(path, note.title || S.untitledNote), S.linkOpenOk))) return;
  busy.value = true;
  try {
    await refs.linkDocument(note.id, path);
    props.ctx.notify(S.linkedNow(path), 'info');
    props.surface.close();
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function newNote() {
  if (!refs || !path || !chosen.value) return;
  busy.value = true;
  try {
    const r = await refs.newNote(chosen.value.id, path);
    props.ctx.notify(r.linked ? S.noteAddedLinked(r.note.title || S.untitledNote, r.linked) : S.noteAdded(r.note.title || S.untitledNote), 'info');
    props.surface.close();
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="link-window" data-testid="link-window">
    <header class="note-head">
      <div class="note-title">
        <h2>{{ S.linkWindow }}</h2>
        <p class="muted">{{ path }}</p>
      </div>
      <button type="button" class="note-close" :aria-label="S.close" data-testid="link-close" @click="surface.close()">×</button>
    </header>
    <p v-if="failed" class="note-warn" role="alert">{{ failed }}</p>
    <div class="link-body">
      <template v-if="!chosen">
        <input ref="field" v-model="text" type="search" class="library-search" :placeholder="S.linkFind" :aria-label="S.linkFind" data-testid="link-find" @input="find">
        <ul class="link-list">
          <li v-for="it in items" :key="it.id">
            <button type="button" class="library-row" :data-testid="`link-item:${it.id}`" @click="choose(it)">
              <span class="library-who">{{ who(it.authors) || S.untitled }}<template v-if="it.year"> ({{ it.year }})</template></span>
              <span class="library-title">{{ it.title || S.untitled }}</span>
            </button>
          </li>
        </ul>
      </template>
      <template v-else>
        <button type="button" class="library-link" @click="chosen = null">{{ S.linkBack }}</button>
        <p class="link-item-title">{{ chosen.title || S.untitled }}</p>
        <p v-if="notes === null" class="muted">{{ S.loading }}</p>
        <ul v-else class="link-list">
          <li v-for="n in notes" :key="n.id">
            <button type="button" class="library-row" :disabled="busy" :data-testid="`link-note:${n.id}`" @click="link(n)">
              <span class="library-title">{{ n.title || S.untitledNote }}</span>
            </button>
          </li>
          <li>
            <button type="button" class="primary" :disabled="busy" data-testid="link-new-note" @click="newNote">{{ S.linkNewNote }}</button>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

<style>
.link-window { display: flex; flex-direction: column; width: min(520px, 92vw); max-height: min(70vh, 640px); }
.link-body { padding: var(--sp-10) var(--sp-18) var(--sp-16); overflow: auto; display: grid; gap: var(--sp-8); }
.link-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-2); }
.link-item-title { margin: 0; font-weight: 600; font-size: var(--fs-13); }
</style>
