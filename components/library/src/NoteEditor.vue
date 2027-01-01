<script setup lang="ts">
// A note edited in place (decision 0177, step 3), in a window over the page, or, a note on its own (1155), in a tab:
// the note is in Zotero only, and this is its editor, the core's editor of text
// that is not a file (its own undo, no room: one person's, never co-edited
// live). Saved a few seconds after typing stops, and on closing, from the
// version it was read at: changed in Zotero meanwhile, merged (a conflict shown
// here, never sent). What is typed is kept on this computer by the host until
// Zotero has taken it, and found again here on opening (Not yet in Zotero).
// Keep in the workspace too… links a document to it (both ways).
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import type { EditorReferences } from './contract.js';
import type { PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_EMBED, type TextEditorHandle } from '@kuraa-writer/editor/contract';
import { S } from './strings.js';
import type { ReferenceNoteEditing, ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

const props = defineProps<{
  ctx: PageContext;
  /** The note, by its address. */
  id: string | null;
  /** The document it is opened from: one linked to it goes in the same folder. */
  beside: () => string | null;
  /** Its window closed; none in a tab, which has its own ×. */
  close?: () => void;
}>();
const SAVE_AFTER_MS = 3000;

const refs: ReferenceService | undefined = props.ctx.service(REFERENCE_SERVICE) ?? undefined;

const { id } = props;
const info = shallowRef<ReferenceNoteEditing | null>(null);
const failed = ref<string | null>(null);
/** How what is here stands with Zotero. */
const state = ref<'saved' | 'unsent' | 'saving' | 'conflict' | 'not-sent' | 'waiting'>('saved');
const why = ref<string[]>([]);
/** Its title as it is typed: its first line, as Zotero names a note (0239). */
const heading = ref<string | null>(null);
const box = useTemplateRef<HTMLElement>('box');
let editor: TextEditorHandle | null = null;
/** The text here, the text it began from (as Zotero had it), and that text's version. */
let text = '';
let base = '';
let version = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let saving: Promise<void> | null = null;
let again = false;

// Citing in a note: from every library switched on, each item given a key for the note (nothing written into the workspace).
const references: EditorReferences | undefined = refs
  ? {
      search: async (q) => refs.search(q),
      cite: async (item) => ({ key: await refs.noteKey(item), file: '' }),
    }
  : undefined;

async function save(): Promise<void> {
  if (!refs || !id || !info.value) return;
  if (saving) {
    again = true;
    return saving;
  }
  if (state.value !== 'unsent' && state.value !== 'waiting' && state.value !== 'conflict') return;
  state.value = 'saving';
  const sent = text;
  saving = (async () => {
    try {
      const r = await refs.saveNote(id, sent, base, version);
      base = r.base;
      version = r.version;
      why.value = r.why ?? [];
      // A merge come back (or a conflict to resolve): the editor shows it, unless more was typed meanwhile.
      if (r.text !== sent && text === sent) {
        text = r.text;
        heading.value = firstLine(r.text);
        editor?.setText(r.text);
      }
      state.value = text !== sent ? 'unsent' : r.state === 'saved' ? 'saved' : r.state;
    } catch (e) {
      failed.value = e instanceof Error ? e.message : String(e);
      state.value = 'unsent';
    } finally {
      saving = null;
    }
    if (again || state.value === 'unsent') {
      again = false;
      if (state.value === 'unsent') schedule();
    }
  })();
  return saving;
}

/** A note's first line, as its title: without the Markdown that marks it. */
function firstLine(markdown: string): string {
  const line = markdown.split('\n').find((l) => l.trim()) ?? '';
  return line.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '').replace(/[*_`~]|\\(?=\S)/g, '').trim();
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void save(), SAVE_AFTER_MS);
}

onMounted(async () => {
  if (!refs || !id) {
    failed.value = S.noNote;
    return;
  }
  try {
    const i = await refs.editNote(id);
    info.value = i;
    text = i.draft?.text ?? i.markdown;
    base = i.draft?.base ?? i.markdown;
    version = i.draft?.version ?? i.note.version;
    state.value = i.draft ? 'unsent' : 'saved';
    // The core's editor of text that is not a file (`editor.embed`, 0417 §3).
    const embed = props.ctx.service(EDITOR_EMBED);
    if (!box.value || !embed) throw new Error(S.noEditor);
    editor = embed.text(box.value, {
      type: 'pandoc-markdown',
      text,
      readOnly: i.why.length > 0,
      ...(references ? { references } : {}),
      onChange(t) {
        text = t;
        heading.value = firstLine(t);
        state.value = 'unsent';
        failed.value = null;
        schedule();
      },
    });
    editor.focus();
    // What was typed here and not yet taken: sent now.
    if (i.draft) void save();
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
});

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
  // What is not yet in Zotero goes as the window closes (and is kept on this computer until it has).
  if (state.value === 'unsent') void save();
  editor?.destroy();
});

const said = computed(() => S.noteState[state.value]);
/** Why the last save was not sent, less what is already said above (editing off is said on opening, and again by a save of a draft). */
const notSent = computed(() => why.value.filter((w) => !info.value?.why.includes(w)));

async function keepInWorkspace() {
  if (!refs || !id) return;
  await save();
  try {
    const p = props.beside();
    const r = await refs.linkNote(id, p && p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
    props.close?.();
    props.ctx.files.open(r.path);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <div :class="close ? 'library-note-window' : 'library-note-page'" :data-testid="close ? 'note-window' : 'note-page'">
    <header class="library-note-head">
      <div class="library-note-title">
        <h2>{{ (heading ?? info?.note.title) || S.untitledNote }}</h2>
        <p class="muted">
          <span class="library-note-in">{{ S.inZotero(info?.label ?? 'Zotero') }}</span>
          <template v-if="info?.item"> · {{ info.item }}</template>
          <template v-if="info"> · {{ info.library }}</template>
        </p>
      </div>
      <span class="library-note-state" :class="`library-note-state-${state}`" data-testid="note-state">{{ said }}</span>
      <button v-if="close" type="button" class="library-note-close" :aria-label="S.close" data-testid="note-close" @click="close()">×</button>
    </header>
    <p v-if="failed" class="library-note-warn" role="alert">{{ failed }}</p>
    <p v-for="w in info?.why ?? []" :key="w" class="library-note-warn" data-testid="note-why">{{ w }}</p>
    <p v-for="w in info?.rewritten ?? []" :key="w" class="library-note-said muted" data-testid="note-rewritten">{{ w }}</p>
    <p v-for="w in notSent" :key="w" class="library-note-warn" data-testid="note-not-sent">{{ w }}</p>
    <div ref="box" class="library-note-body" />
    <footer class="library-note-foot">
      <button type="button" :disabled="!info" :title="S.keepTooTitle" data-testid="note-keep-too" @click="keepInWorkspace">{{ S.keepToo }}</button>
    </footer>
  </div>
</template>

