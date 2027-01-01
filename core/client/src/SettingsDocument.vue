<script setup lang="ts">
// Settings › Document (decision 0064): the open file's own settings, saved
// with it, for everyone who opens it: a document's header (a title, authors, a
// bibliography, …), of the fields its format gives and in its words, in a form that is
// the core's for every format (1008), written as the window closes
// (commit), as one edit that can be undone (0063). Any other file's fields (0766:
// a PDF's, an image's, a text file's beside it, in its own files' folder; an Office
// file's in it, as its custom properties), in the same form (feature-ui's), written
// by the host as the window closes. With no file open, it says so, and offers those opened lately, one chosen opened behind the
// window, its settings here (1023). The document opened
// again while the window is open (a feature turned on, its format's editing
// turned off, its room started again) leaves the form as it is, what was
// changed in it kept and written as the window closes, through the editor's
// view as it is by then. Another document open, the form is that one's. In a
// workspace shared with others, a tile after it says the document's
// permissions (0646, 0656, 0691), whatever its kind: who can read it and who can
// change it (in fact, of those who read it: 0775), and Change… (the Permissions
// dialog) where you may change them.
import { onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/format-kit';
import type { DocumentType, HeaderField, HeaderWords } from '@kuraa-writer/kernel';
import type { FormatPageContext, HeaderForm, OpenDocumentHeader } from '@kuraa-writer/format-kit';
import { FIELDS_WORDS, mountHeaderForm, type FieldsSpec, type HeaderFormWords } from '@kuraa-writer/feature-ui/header-form';
import type { EditorView } from 'prosemirror-view';
import HelpTip from './HelpTip.vue';
import { S } from './strings.js';
import { useShellState } from './shellState.js';
import { askConfirm, askText } from './ask.js';
import type { FileFieldsInfo, HostApi, PeopleInfo, PermissionsInfo } from './api.js';
import { changersInFact, permissionNamer } from './permissionNames.js';

type Header = { type: DocumentType; version: number; hidden?: string[] };
const state = useShellState();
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
  /** The host, for the document's permissions (0691) and a file's fields (0766). */
  api: HostApi;
  /** Who changes a file's fields, for the commit (0766). */
  person?: { name: string; email: string; color: string } | null;
  /** The files opened lately here (0955), to open one of with none open (1023). */
  recent?: { path: string; name: string }[];
}>();
const emit = defineEmits<{ permissions: [path: string]; openDocument: [path: string] }>();

// The document's permissions, said in the tile (0691): read for each document, in a shared workspace.
const access = shallowRef<{ read: string; write: string; ownerReads: string | null; encrypted: boolean; change: boolean } | null>(null);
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
  // Who can change it in fact (0775): of those who may, whoever reads it.
  const writers = changersInFact(p.own?.write ?? above?.by ?? null, p.readers, people);
  const write = !writers ? S.permissions.anyoneChoice
    : !writers.length ? S.permissions.noOne
      : !p.own?.write && above ? S.permissions.fromRule(above.path, writers.map(nameOf))
        : S.permissions.who(writers.map(nameOf));
  const me = people?.people.find((x) => x.you)?.id ?? null;
  return {
    read: p.readers ? S.permissions.who(p.readers.map(nameOf)) : S.readers.everyone,
    write,
    // Where fewer read it, that the owner reads it too (0110), as the dialog says.
    ownerReads: p.readers ? S.readers.readsEverything(!!people?.owner && people.owner === me) : null,
    // Kept from the servers, where the workspace is not sealed (0938).
    encrypted: !!p.sealed && !people?.sealed,
    // As the dialog lets you: who it is read by, where you may change it; who changes it, where you are an admin.
    change: !!people?.founded && (p.admin || (p.canWrite && !p.readersLocked)),
  };
}

/** The header the form shows: the last one given for this document, kept while the window is open on it. */
const held = shallowRef<Header | null>(props.header);
watch(() => [props.path, props.header] as const, ([path, header], [was]) => {
  if (header) held.value = header;
  else if (path !== was) held.value = null;
});

// The form (1008: the core's for every format), of the type's fields and in its words, drawn again for another document.
const mount = useTemplateRef<HTMLElement>('mount');
let form: HeaderForm | null = null;
/** What the form was drawn for: drawn again only for another element, document or type. */
let drawn: readonly [HTMLElement | null, string | null, unknown] = [null, null, null];
const listeners = new Set<() => void>();
watch(() => [props.header?.version, props.view()] as const, () => {
  for (const fn of [...listeners]) fn();
});
watch([mount, () => props.path, () => held.value?.type.id] as const, ([el, path, type]) => {
  // The template ref set again to the same element (the part drawn again as the document is opened again, its header
  // given anew, 0428 §1): the form stays, with what was changed in it.
  if (form && el === drawn[0] && path === drawn[1] && type === drawn[2]) return;
  drawn = [el, path, type];
  form?.destroy();
  form = null;
  const header = held.value?.type.header;
  if (!el || !path || !header) return;
  el.replaceChildren();
  form = mountHeaderForm({ fields: header.fields ?? [], required: header.required }, el, {
    path,
    // The open document's header as its surface gives it when asked (the editor's, through its live view).
    header: () => props.openHeader(),
    onChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    hidden: held.value?.hidden ?? [],
    ui: { askText, askConfirm },
    service: (() => null) as FormatPageContext['service'],
  }, wordsOf(header.words));
}, { flush: 'post' });
onBeforeUnmount(() => form?.destroy());

// A file's fields kept elsewhere than a header (0766): in it (an Office file's custom properties), or beside it (its own
// files' folder's fields.yml), as the host says; shown and changed in the same form as a header's, as YAML.
const fields = shallowRef<FileFieldsInfo | null>(null);
/** The fields' YAML as last read or written here, for the form's `header().text()`. */
let fieldsText: string | null = null;
const fieldsListeners = new Set<() => void>();
async function readFields(path: string) {
  const info = await props.api.fields(path).catch(() => null);
  if (path !== props.path) return;
  // As they were, but for the line's end the host writes: nothing to draw again.
  if (info && fields.value && (info.text ?? '').trimEnd() === (fieldsText ?? '').trimEnd()) return;
  fieldsText = info?.text ?? null;
  fields.value = info;
  for (const fn of [...fieldsListeners]) fn();
}
watch(() => props.path, (path) => {
  fields.value = null;
  if (path) void readFields(path);
}, { immediate: true });
// Changed from elsewhere, or undone (1115): read again as the file list says files changed.
watch(state.files, () => {
  if (props.path && fields.value && fields.value.place !== 'header') void readFields(props.path);
});

/** What the form says of a type's header (1008): as the type words it, and where it does not, as of any file's fields. */
function wordsOf(words: HeaderWords = {}): HeaderFormWords {
  const { about, ...rest } = words;
  return { ...FIELDS_WORDS, ...rest, ...(about ? { about: (name: string) => `${name} · ${about}` } : {}) };
}

/** The fields the form offers: those that mean the same everywhere (0207), as the place can keep them. */
function fieldsSpec(place: FileFieldsInfo['place']): FieldsSpec {
  const group = S.fields.group;
  const f = (key: 'title' | 'author' | 'subject' | 'date' | 'status' | 'keywords' | 'abstract', kind: HeaderField['kind']): HeaderField => ({ key, kind, group, label: S.fields[key] });
  // An Office file keeps one value a field, but for its keywords; the first four are its own (Word's File › Properties, 1116).
  if (place === 'properties') return { fields: [f('title', 'text'), f('author', 'text'), f('subject', 'text'), f('keywords', 'list'), f('status', 'text'), f('date', 'date')] };
  return { fields: [f('title', 'text'), f('author', 'list'), f('date', 'date'), f('status', 'text'), f('keywords', 'list'), f('abstract', 'paragraph')] };
}

const fieldsMount = useTemplateRef<HTMLElement>('fieldsMount');
let fieldsForm: HeaderForm | null = null;
let fieldsDrawn: readonly [HTMLElement | null, string | null] = [null, null];
watch([fieldsMount, () => props.path, () => fields.value?.place] as const, ([el, path, place]) => {
  if (fieldsForm && el === fieldsDrawn[0] && path === fieldsDrawn[1]) return;
  fieldsDrawn = [el, path];
  fieldsForm?.destroy();
  fieldsForm = null;
  const info = fields.value;
  if (!el || !path || !info || place === 'header') return;
  el.replaceChildren();
  fieldsForm = mountHeaderForm(fieldsSpec(info.place), el, {
    path,
    header: () => ({
      text: () => fieldsText,
      write: async (text) => {
        const was = fieldsText;
        await props.api.setFields(path, text, props.person ?? null);
        fieldsText = text;
        state.fileOps().fieldsSet(path, was);
      },
    }),
    onChange: (fn) => {
      fieldsListeners.add(fn);
      return () => fieldsListeners.delete(fn);
    },
    hidden: [],
    ui: { askText, askConfirm },
    service: (() => null) as FormatPageContext['service'],
  }, { ...FIELDS_WORDS, about: (name) => S.fields.about(name, info.where ?? '') });
}, { flush: 'post' });
onBeforeUnmount(() => fieldsForm?.destroy());

// What someone rendering it themselves gives the format's program (1157): where the workspace has a bibliography of its
// own, which the document's header does not name.
const byHand = shallowRef<string | null>(null);
watch(() => [props.path, held.value, props.header?.version, props.view()] as const, async ([path, h]) => {
  const header = h?.type.header;
  const has = !!path && !!header?.byHand && !!(await props.api.fileText(WORKSPACE_BIBLIOGRAPHY).catch(() => null));
  if (path !== props.path || h !== held.value) return;
  const block = has ? props.view()?.state.doc.firstChild : null;
  byHand.value = has ? header!.byHand!((block && header!.block?.read(block)) || {}, '../'.repeat(path!.split('/').length - 1) + WORKSPACE_BIBLIOGRAPHY) : null;
}, { immediate: true });
const copiedByHand = ref(false);
watch(byHand, () => (copiedByHand.value = false));
async function copyByHand() {
  copiedByHand.value = await navigator.clipboard.writeText(byHand.value ?? '').then(() => true, () => false);
}

/** Write what was changed, as the window closes: false to keep it open (HeaderForm.commit). */
const commit = async () => (!form || (await form.commit())) && (!fieldsForm || (await fieldsForm.commit()));
/** Escape: out of adding a field, if it is adding one (true: it was). */
const escape = () => !!form?.escape() || !!fieldsForm?.escape();
defineExpose({ commit, escape });
</script>

<template>
  <div data-testid="settings-document">
    <section v-if="path && held" :key="path" ref="mount" class="settings-part" />
    <p v-else-if="path && opening" class="muted">{{ S.common.loading }}</p>
    <!-- Any other file's fields (0766): in it, or beside it. -->
    <section v-else-if="path && fields && fields.place !== 'header'" :key="`fields:${path}`" ref="fieldsMount" class="settings-part" data-testid="settings-document-fields" />
    <p v-else-if="path && !fields" class="muted">{{ S.common.loading }}</p>
    <template v-else>
      <p class="pref-note settings-none" data-testid="settings-document-none">{{ path ? S.sections.documentNone : S.sections.noDocument }}</p>
      <select v-if="!path && recent?.length" class="settings-open-document" :aria-label="S.sections.openRecent" data-testid="settings-open-document" @change="emit('openDocument', ($event.target as HTMLSelectElement).value)">
        <option value="" selected disabled>{{ S.sections.openRecent }}</option>
        <option v-for="f in recent" :key="f.path" :value="f.path">{{ f.name }}</option>
      </select>
    </template>
    <section v-if="path && held && byHand" class="settings-part" data-testid="settings-by-hand">
      <h3>{{ held.type.header?.words?.byHand }}<HelpTip v-if="held.type.header?.words?.byHandAbout" :text="held.type.header.words.byHandAbout" :about="held.type.header.words.byHand" /></h3>
      <div class="pref-row document-by-hand"><code>{{ byHand }}</code><button type="button" @click="copyByHand">{{ copiedByHand ? S.common.copied : S.common.copy }}</button></div>
    </section>
    <section v-if="path && shared" class="settings-part" data-testid="settings-document-permissions">
      <h3>{{ S.permissions.documentHeading }}</h3>
      <dl v-if="access" class="document-access">
        <dt>{{ S.permissions.read }}</dt>
        <dd data-testid="document-readers">{{ access.read }}</dd>
        <dt>{{ S.permissions.write }}</dt>
        <dd data-testid="document-writers">{{ access.write }}</dd>
      </dl>
      <p v-else class="muted">{{ S.common.loading }}</p>
      <p v-if="access?.encrypted" class="pref-note" data-testid="document-encrypted">{{ S.readers.encrypted }}</p>
      <p v-if="access?.ownerReads" class="pref-note">{{ access.ownerReads }}</p>
      <div v-if="access?.change" class="pref-row"><button type="button" data-testid="document-permissions" @click="emit('permissions', path)">{{ S.permissions.documentChange }}</button></div>
    </section>
  </div>
</template>

<style scoped>
.document-access { display: grid; grid-template-columns: max-content 1fr; gap: var(--sp-6) var(--sp-12); margin: 0 0 var(--sp-8); }
.document-access dt { color: var(--muted); }
.document-access dd { margin: 0; }
.document-by-hand code { flex: 1; min-width: 0; overflow-wrap: anywhere; font: var(--fs-12_5) var(--mono); user-select: text; -webkit-user-select: text; }
</style>
