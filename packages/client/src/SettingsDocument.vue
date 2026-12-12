<script setup lang="ts">
// Settings › Document (decision 0064): the open document's own settings, saved
// in its file, for everyone who opens it: its header (a title, authors, a
// bibliography, …), in the form its format draws (its page half's `headerForm`,
// 0428 §1; Pandoc's: the client's own until 0298), written as the window closes
// (commit), as one edit that can be undone (0063). With no document open, or
// one whose kind has no settings of its own, it says so. The document opened
// again while the window is open (a feature turned on, its format's editing
// turned off, its room started again) leaves the form as it is, what was
// changed in it kept and written as the window closes, through the editor's
// view as it is by then. Another document open, the form is that one's. In a
// workspace shared with others, a tile after it says the document's
// permissions (0646, 0656, 0691), whatever its kind: who can read it and who can
// change it, and Change… (the Permissions dialog) where you may change them.
import { onBeforeUnmount, shallowRef, useTemplateRef, watch } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { FormatPage, FormatPageContext, HeaderForm, OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { EditorView } from 'prosemirror-view';
import { S } from './strings.js';
import { askConfirm, askText } from './ask.js';
import type { HostApi, PeopleInfo, PermissionsInfo } from './api.js';
import { permissionNamer } from './permissionNames.js';

type Header = { type: DocumentType; form: NonNullable<FormatPage['headerForm']>; service: FormatPageContext['service']; version: number; hidden?: string[] };
const props = defineProps<{
  path: string | null;
  /** The open document's header, to edit, if its format draws a form for one: its type, and the form. */
  header: Header | null;
  /** The document is still opening (its editor not ready yet). */
  opening: boolean;
  /** The open document's live view, whatever its format says of a header (none while it is being opened again). */
  view: () => EditorView | null;
  /** The open document's header as its surface gives it (`OpenDocument.header`, 0423 step 4), as it is when asked. */
  openHeader: () => OpenDocumentHeader | null;
  /** The workspace is shared with other people's devices: the document's Permissions… is offered (0646, 0656). */
  shared: boolean;
  /** The host, for the document's permissions (0691). */
  api: HostApi;
}>();
const emit = defineEmits<{ permissions: [path: string] }>();

// The document's permissions, said in the tile (0691): read for each document, in a shared workspace.
const access = shallowRef<{ read: string; write: string; ownerReads: string | null; change: boolean } | null>(null);
watch(() => [props.path, props.shared] as const, async ([path, shared]) => {
  access.value = null;
  if (!path || !shared) return;
  const [peers, p] = await Promise.all([props.api.peers(), props.api.permissions(path)]).catch(() => [null, null] as const);
  if (!peers || !p || path !== props.path) return;
  access.value = said(peers.enabled ? peers.people ?? null : null, p);
}, { immediate: true });

function said(people: PeopleInfo | null, p: PermissionsInfo) {
  const nameOf = permissionNamer(people);
  const above = p.fromAbove.write;
  const write = p.own?.write ? S.permissions.who(p.own.write.map(nameOf)) : above ? S.permissions.fromRule(above.path, above.by.map(nameOf)) : S.permissions.anyoneChoice;
  const me = people?.people.find((x) => x.you)?.id ?? null;
  return {
    read: p.readers ? S.permissions.who(p.readers.map(nameOf)) : S.readers.everyone,
    write,
    // Where fewer read it, that the owner reads it too (0110), as the dialog says.
    ownerReads: p.readers ? S.readers.readsEverything(!!people?.owner && people.owner === me) : null,
    // As the dialog lets you: who it is read by, where you may change it; who changes it, where you are an admin.
    change: !!people?.founded && !people.held && (p.admin || (p.canWrite && !p.readersLocked)),
  };
}

/** The header the form shows: the last one given for this document, kept while the window is open on it. */
const held = shallowRef<Header | null>(props.header);
watch(() => [props.path, props.header] as const, ([path, header], [was]) => {
  if (header) held.value = header;
  else if (path !== was) held.value = null;
});

// The form, drawn by the format into its element, again for another document.
const mount = useTemplateRef<HTMLElement>('mount');
let form: HeaderForm | null = null;
/** What the form was drawn for: drawn again only for another element, document or form. */
let drawn: readonly [HTMLElement | null, string | null, unknown] = [null, null, null];
const listeners = new Set<() => void>();
watch(() => [props.header?.version, props.view()] as const, () => {
  for (const fn of [...listeners]) fn();
});
watch([mount, () => props.path, () => held.value?.form] as const, ([el, path, draw]) => {
  // The template ref set again to the same element (the part drawn again as the document is opened again, its header
  // given anew, 0428 §1): the form stays, with what was changed in it.
  if (form && el === drawn[0] && path === drawn[1] && draw === drawn[2]) return;
  drawn = [el, path, draw];
  form?.destroy();
  form = null;
  if (!el || !path || !draw) return;
  el.replaceChildren();
  form = draw(el, {
    path,
    // The open document's header as its surface gives it when asked (the editor's, through its live view).
    header: () => props.openHeader(),
    onChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    hidden: held.value?.hidden ?? [],
    ui: { askText, askConfirm },
    // The services formats offer each other (0426 step 6: R Markdown's form is drawn by format-pandoc's).
    service: ((asked: never) => (held.value ? held.value.service(asked) : null)) as FormatPageContext['service'],
  });
}, { flush: 'post' });
onBeforeUnmount(() => form?.destroy());

/** Write what was changed, as the window closes: false to keep it open (HeaderForm.commit). */
const commit = async () => !form || form.commit();
/** Escape: out of adding a field, if it is adding one (true: it was). */
const escape = () => !!form?.escape();
defineExpose({ commit, escape });
</script>

<template>
  <div data-testid="settings-document">
    <section v-if="path && held" :key="path" ref="mount" class="settings-part" />
    <p v-else-if="path && opening" class="muted">{{ S.common.loading }}</p>
    <p v-else class="pref-note settings-none" data-testid="settings-document-none">{{ path ? S.sections.documentNone : S.sections.noDocument }}</p>
    <section v-if="path && shared" class="settings-part" data-testid="settings-document-permissions">
      <h3>{{ S.permissions.documentHeading }}</h3>
      <dl v-if="access" class="document-access">
        <dt>{{ S.permissions.read }}</dt>
        <dd data-testid="document-readers">{{ access.read }}</dd>
        <dt>{{ S.permissions.write }}</dt>
        <dd data-testid="document-writers">{{ access.write }}</dd>
      </dl>
      <p v-else class="muted">{{ S.common.loading }}</p>
      <p v-if="access?.ownerReads" class="pref-note">{{ access.ownerReads }}</p>
      <div v-if="access?.change" class="pref-row"><button type="button" :title="S.permissions.documentChangeTitle" data-testid="document-permissions" @click="emit('permissions', path)">{{ S.permissions.documentChange }}</button></div>
    </section>
  </div>
</template>

<style scoped>
.document-access { display: grid; grid-template-columns: max-content 1fr; gap: var(--sp-6) var(--sp-12); margin: 0 0 var(--sp-8); }
.document-access dt { color: var(--muted); }
.document-access dd { margin: 0; }
</style>
