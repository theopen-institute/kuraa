<script setup lang="ts">
// Notes (0210): a document's (`chapter.md.files/notes.md`, its own file, 0109) or
// the workspace's (`.kuraa-notes.md`), a document of its own edited live here
// with the core's editor, as any document is, by everyone in it at once. Until
// something is written there is no file: a line to click, which makes it.
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import type { EmbeddedEditor, PageContext } from '@kuraa-writer/feature-kit/client';
import { EDITOR_EMBED, type EditorEmbed } from '@kuraa-writer/editor/contract';
import { notesOf, PROJECT_NOTES } from './contract.js';
import { MAKE_NOTES, NOTES } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; document: string | null }>();
const ctx = props.ctx;
// The core's editor inside the section (`editor.embed`, 0417 §3).
const embed = ctx.service<EditorEmbed>(EDITOR_EMBED);
const path = props.document ? notesOf(props.document) : PROJECT_NOTES;
const which = props.document ? { document: props.document } : {};

/** asking: not yet known; none: no notes yet; there: the editor drawn; cannot: no editor can be drawn here; draft: the document is not a file yet (0097). */
const state = ref<'asking' | 'none' | 'making' | 'there' | 'cannot' | 'draft'>('asking');
const target = useTemplateRef<HTMLElement>('target');
let editor: EmbeddedEditor | null = null;
let gone = false;

/** The notes' editor drawn, once the file list has the file (just made, it may not yet): tried a few seconds. */
async function draw(focus: boolean) {
  if (!embed) {
    state.value = 'cannot';
    return;
  }
  state.value = 'there';
  for (let i = 0; i < 50 && !gone; i++) {
    try {
      if (!target.value) throw new Error('not drawn yet');
      editor = embed.document(target.value, path, {
        compact: true,
        onGone: () => {
          editor?.destroy();
          editor = null;
          if (!gone) void ask();
        },
      });
      if (focus) editor.focus('end');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  if (!gone) state.value = 'none';
}

async function ask() {
  // A draft (0097: its file made as something is first typed): its notes once it is a file.
  if (props.document && !ctx.files.list().some((f) => f.path === props.document)) {
    state.value = 'draft';
    return;
  }
  try {
    const r = await ctx.route(NOTES, { query: which });
    if (gone) return;
    if (r.there) await draw(false);
    else state.value = 'none';
  } catch {
    if (!gone) state.value = 'none';
  }
}

async function make() {
  state.value = 'making';
  try {
    await ctx.route(MAKE_NOTES, { body: which });
    ctx.files.changed();
    await draw(true);
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
    if (!gone) state.value = 'none';
  }
}

onMounted(() => void ask());
const stopFiles = ctx.files.onChange(() => {
  if (state.value === 'draft') void ask();
});
onBeforeUnmount(() => {
  gone = true;
  stopFiles();
  editor?.destroy();
});
</script>

<template>
  <div class="inspector-notes" :data-testid="document ? 'inspector-notes' : 'inspector-project-notes'">
    <p v-if="state === 'cannot'" class="inspector-quiet">{{ S.notesCannot }}</p>
    <p v-else-if="state === 'draft'" class="inspector-quiet">{{ S.notesDraft }}</p>
    <button
      v-else-if="state === 'none' || state === 'making'"
      type="button"
      class="inspector-notes-new"
      :disabled="state === 'making'"
      :data-testid="document ? 'inspector-notes-new' : 'inspector-project-notes-new'"
      @click="make"
    >{{ document ? S.writeNotes : S.writeProjectNotes }}</button>
    <div v-show="state === 'there'" ref="target" class="inspector-notes-editor" />
    <p v-if="state === 'none'" class="inspector-quiet">{{ document ? S.notesAbout : S.projectNotesAbout }}</p>
  </div>
</template>

<style>
.inspector-notes { display: grid; gap: var(--sp-6); }
.inspector-notes-new {
  text-align: left; padding: var(--sp-10); border: 1px dashed var(--border); border-radius: var(--r-6);
  background: none; color: var(--muted); font: inherit; font-size: var(--fs-13); cursor: text;
}
.inspector-notes-new:hover { color: var(--text); border-color: var(--muted); }
.inspector-notes-editor { min-height: 5em; border: 1px solid var(--border); border-radius: var(--r-6); background: var(--bg); font-size: var(--fs-14); overflow: hidden; }
.inspector-notes-editor .editor-pane, .inspector-notes-editor .ProseMirror { min-height: 5em; }
</style>
