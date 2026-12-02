<script setup lang="ts">
// Settings › Document (decision 0064): the open document's own settings, saved
// in its file, for everyone who opens it: its header (a title, authors, a
// bibliography, …: HeaderForm), written as the window closes (commit), as one
// edit that can be undone (0063). With no document open, or one whose kind has
// no settings of its own, it says so. The document opened again while the
// window is open (a feature turned on, its format's editing turned off, its
// room started again) leaves the form as it is, what was changed in it kept and
// written as the window closes, through the editor's view as it is by then.
// Another document open, the form is that one's.
import { shallowRef, useTemplateRef, watch } from 'vue';
import type { HeaderSpec } from '@kuraa/editor-kit';
import type { EditorView } from 'prosemirror-view';
import { S } from './strings.js';
import HeaderForm from './HeaderForm.vue';

type Header = { view: EditorView; spec: HeaderSpec; version: number; hidden?: string[] };
const props = defineProps<{
  path: string | null;
  /** The open document's header, to edit, if its format has one: the live editor's view, and how the format reads it. */
  header: Header | null;
  /** The document is still opening (its editor not ready yet). */
  opening: boolean;
  /** The open document's live view, whatever its format says of a header (none while it is being opened again). */
  view: () => EditorView | null;
}>();

/** The header the form shows: the last one given for this document, kept while the window is open on it. */
const held = shallowRef<Header | null>(props.header);
watch(() => [props.path, props.header] as const, ([path, header], [was]) => {
  if (header) held.value = header;
  else if (path !== was) held.value = null;
});

const form = useTemplateRef<InstanceType<typeof HeaderForm>>('form');
/** Write what was changed, as the window closes: false to keep it open (HeaderForm.commit). */
const commit = async () => !form.value || form.value.commit();
/** Escape: out of adding a field, if it is adding one (true: it was). */
const escape = () => !!form.value?.escape();
defineExpose({ commit, escape });
</script>

<template>
  <div data-testid="settings-document">
    <section v-if="path && held" class="settings-part">
      <HeaderForm :key="path" ref="form" :view="props.view" :spec="held.spec" :path="path" :version="held.version" :hidden="held.hidden" />
    </section>
    <p v-else-if="path && opening" class="muted">{{ S.common.loading }}</p>
    <p v-else class="pref-note settings-none" data-testid="settings-document-none">{{ path ? S.sections.documentNone : S.sections.noDocument }}</p>
  </div>
</template>
