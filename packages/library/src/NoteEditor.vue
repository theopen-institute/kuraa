<script setup lang="ts">
// A note edited in place (decision 0177, step 3), in a window over the page:
// the note is in Zotero only, and this is its editor, the core's editor of text
// that is not a file (its own undo, no room: one person's, never co-edited
// live). Saved a few seconds after typing stops, and on closing, from the
// version it was read at: changed in Zotero meanwhile, merged (a conflict shown
// here, never sent). What is typed is kept on this computer by the host until
// Zotero has taken it, and found again here on opening (Not yet in Zotero).
// Keep in the workspace too… links a document to it (both ways).
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import type { EditorReferences } from './contract.js';
import type { PageContext, SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { EDITOR_EMBED, type EditorEmbed, type TextEditorHandle } from '@kuraa-writer/editor/contract';
import { editing } from './store.js';
import { S } from './strings.js';
import type { ReferenceNoteEditing, ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and its window's frame (the open document, closing it).
const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const SAVE_AFTER_MS = 3000;

const refs: ReferenceService | undefined = props.ctx.service<ReferenceService>(REFERENCE_SERVICE) ?? undefined;

const id = editing.value;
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
    const embed = props.ctx.service<EditorEmbed>(EDITOR_EMBED);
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
  editing.value = null;
});

const said = computed(() => S.noteState[state.value]);
/** Why the last save was not sent, less what is already said above (editing off is said on opening, and again by a save of a draft). */
const notSent = computed(() => why.value.filter((w) => !info.value?.why.includes(w)));

async function keepInWorkspace() {
  if (!refs || !id) return;
  await save();
  try {
    const p = props.surface.document?.path() ?? null;
    const r = await refs.linkNote(id, p && p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
    props.surface.close();
    props.ctx.files.open(r.path);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <div class="note-window" data-testid="note-window">
    <header class="note-head">
      <div class="note-title">
        <h2>{{ (heading ?? info?.note.title) || S.untitledNote }}</h2>
        <p class="muted">
          <span class="note-in">{{ S.inZotero(info?.label ?? 'Zotero') }}</span>
          <template v-if="info?.item"> · {{ info.item }}</template>
          <template v-if="info"> · {{ info.library }}</template>
        </p>
      </div>
      <span class="note-state" :class="`note-state-${state}`" data-testid="note-state">{{ said }}</span>
      <button type="button" class="note-close" :aria-label="S.close" data-testid="note-close" @click="surface.close()">×</button>
    </header>
    <p v-if="failed" class="note-warn" role="alert">{{ failed }}</p>
    <p v-for="w in info?.why ?? []" :key="w" class="note-warn" data-testid="note-why">{{ w }}</p>
    <p v-for="w in info?.rewritten ?? []" :key="w" class="note-said muted" data-testid="note-rewritten">{{ w }}</p>
    <p v-for="w in notSent" :key="w" class="note-warn" data-testid="note-not-sent">{{ w }}</p>
    <div ref="box" class="note-body" />
    <footer class="note-foot">
      <button type="button" :disabled="!info" :title="S.keepTooTitle" data-testid="note-keep-too" @click="keepInWorkspace">{{ S.keepToo }}</button>
    </footer>
  </div>
</template>

<style>
/* No title line (0239): a note has no header for it to be written to; its first line is its title, as in Zotero. */
.note-body .editor-title-block { display: none; }
.note-body .editor-prose > .editor-title-block + * { margin-top: 0; }
.note-window { display: flex; flex-direction: column; width: min(760px, 92vw); height: min(80vh, 900px); }
.note-head { display: flex; align-items: flex-start; gap: var(--sp-12); padding: var(--sp-14) var(--sp-18) var(--sp-8); border-bottom: 1px solid var(--border); }
.note-title { flex: 1; min-width: 0; }
.note-title h2 { margin: 0; font-size: var(--fs-17); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.note-title p { margin: 2px 0 0; font-size: var(--fs-12); color: var(--muted); }
.note-in { color: var(--accent); }
.note-state { font-size: var(--fs-12); color: var(--muted); white-space: nowrap; padding-top: var(--sp-3); }
.note-state-conflict, .note-state-not-sent { color: var(--warn, #b45309); }
.note-close { border: 0; background: none; font-size: var(--fs-20); line-height: 1; padding: 0 var(--sp-2); color: var(--muted); }
.note-warn { margin: 6px 18px 0; font-size: var(--fs-12); color: var(--warn, #b45309); }
.note-said { margin: var(--sp-6) var(--sp-18) 0; font-size: var(--fs-12); }
.note-body { flex: 1; min-height: 0; overflow: auto; padding: var(--sp-8) var(--sp-18); }
.note-body .editor-prose { min-height: 100%; outline: none; }
.note-foot { display: flex; justify-content: flex-end; gap: var(--sp-8); padding: var(--sp-8) var(--sp-18) var(--sp-12); border-top: 1px solid var(--border); }
</style>
