<script setup lang="ts">
// An item of a reference library, whole, in the main area (decision 0178): a
// page of the Library's own, shown when its row is clicked. Its bibliographic
// details; where the workspace cites it; its abstract; its notes (read, linked,
// copied, edited in place, as in the sidebar); its files: a PDF shown beside the
// rest by pdf.js, an image shown, any other file kept at the library to save, a
// link to open, and one on someone's own disk named. Cite goes back to the
// document last open and cites it at its cursor; New note from this document
// adds it to the library, linked.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import type { FeaturePageContext, ReferenceItemView, ReferenceLinkView, ReferenceNoteView, ReferenceService } from '@kuraa/feature-kit/client';
import NoteList from './NoteList.vue';
import PdfView from './PdfView.vue';
import { lastDocument } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeaturePageContext }>();

const refs: ReferenceService | undefined = (() => {
  try {
    return props.ctx.host.references;
  } catch {
    return undefined;
  }
})();

const id = String((props.ctx.arg() as { id?: string } | null)?.id ?? '');
const item = shallowRef<ReferenceItemView | null>(null);
const notes = shallowRef<ReferenceNoteView[]>([]);
const links = shallowRef<ReferenceLinkView[]>([]);
const failed = ref<string | null>(null);
type File = ReferenceItemView['files'][number];
/** The file shown beside the rest (a PDF, an image), fetched; its address for an image. */
const shown = shallowRef<{ file: File; blob: Blob; url: string } | null>(null);
const fetching = ref<string | null>(null);
const busy = ref(false);
const updating = ref(false);

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name ?? '');
const isImage = (f: File) => /^image\/(png|jpeg|gif|webp|avif)$/.test(f.type);

async function load() {
  if (!refs || !id) return void (failed.value = S.noItem);
  try {
    const [i, n, l] = await Promise.all([refs.item(id), refs.notes(id), refs.links()]);
    item.value = i;
    notes.value = n.notes;
    links.value = l;
    // The first PDF it has, shown at once.
    const pdf = i.files.find((f) => f.kind === 'stored' && isPdf(f));
    if (pdf && !shown.value) void show(pdf);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}
onMounted(load);
onBeforeUnmount(() => {
  if (shown.value) URL.revokeObjectURL(shown.value.url);
});

async function fetchFile(f: File): Promise<Blob | null> {
  fetching.value = f.key;
  try {
    return await refs!.file(id, f.key);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
    return null;
  } finally {
    fetching.value = null;
  }
}

/** A PDF or an image shown beside the rest. */
async function show(f: File) {
  const blob = await fetchFile(f);
  if (!blob) return;
  if (shown.value) URL.revokeObjectURL(shown.value.url);
  shown.value = { file: f, blob, url: URL.createObjectURL(blob) };
}

/** Any other file kept at the library: saved, by its name. */
async function save(f: File) {
  const blob = await fetchFile(f);
  if (!blob) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = f.name ?? f.title;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Back to the document last open, and cite the item at its cursor there, once its editor is ready. */
async function cite() {
  const doc = lastDocument.value;
  if (!refs || !doc) return props.ctx.notify(S.noDocument, 'info');
  busy.value = true;
  try {
    props.ctx.openFile(doc);
    for (let tries = 0; tries < 30; tries++) {
      await new Promise((r) => setTimeout(r, 100));
      if (await refs.citeInDocument(id)) return;
    }
    props.ctx.notify(S.noDocument, 'info');
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    busy.value = false;
  }
}

async function newNote() {
  const doc = lastDocument.value;
  if (!refs || !doc) return;
  busy.value = true;
  try {
    const r = await refs.newNote(id, doc);
    props.ctx.notify(r.linked ? S.noteAddedLinked(r.note.title || S.untitledNote, r.linked) : S.noteAdded(r.note.title || S.untitledNote), 'info');
    notes.value = (await refs.notes(id)).notes;
    links.value = await refs.links();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    busy.value = false;
  }
}

async function update(file: string, key: string) {
  updating.value = true;
  try {
    await refs!.updateCited([{ file, key }]);
    item.value = await refs!.item(id);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    updating.value = false;
  }
}

// ── How it is shown

function people(field: string): string {
  const list = Array.isArray(item.value?.csl[field]) ? (item.value!.csl[field] as Record<string, unknown>[]) : [];
  return list.map((p) => (p.literal ? String(p.literal) : [p.given, p.family].filter(Boolean).join(' '))).filter(Boolean).join(', ');
}
const s = (k: string) => (item.value?.csl[k] === undefined || item.value?.csl[k] === null ? '' : String(item.value.csl[k]));
/** Its bibliographic details, each with its name: what there is of them. */
const fields = computed(() => {
  if (!item.value) return [];
  const vol = s('volume') ? `${s('volume')}${s('issue') ? ` (${s('issue')})` : ''}` : '';
  return ([
    [S.field.type, item.value.kind ? S.kindName(item.value.kind) : s('type')],
    [S.field.authors, people('author')],
    [S.field.editors, people('editor')],
    [S.field.year, item.value.year],
    [S.field.in, s('container-title')],
    [S.field.volume, vol],
    [S.field.pages, s('page')],
    [S.field.publisher, [s('publisher'), s('publisher-place')].filter(Boolean).join(', ')],
    [S.field.edition, s('edition')],
    [S.field.isbn, s('ISBN')],
    [S.field.issn, s('ISSN')],
    [S.field.language, s('language')],
    [S.field.collections, item.value.collections.join(', ')],
    [S.field.added, item.value.added ? new Date(item.value.added).toLocaleDateString() : ''],
  ] as [string, string][]).filter(([, v]) => v);
});
const doi = computed(() => (s('DOI') ? { href: `https://doi.org/${s('DOI')}`, text: `doi:${s('DOI')}` } : null));
const url = computed(() => (/^https?:\/\//.test(s('URL')) ? s('URL') : null));
const docName = computed(() => lastDocument.value?.split('/').pop() ?? null);
</script>

<template>
  <div class="item-page" :class="{ 'item-page-with-file': shown }" data-testid="item-page">
    <article class="item-main">
      <p v-if="failed" class="library-note warn" role="alert">{{ failed }}</p>
      <template v-if="item">
        <p class="item-library muted">{{ item.library.name }} · {{ item.source.label }}</p>
        <h1 class="item-title">{{ item.title || S.untitled }}</h1>
        <p v-if="people('author')" class="item-authors">{{ people('author') }}</p>

        <div class="item-actions">
          <button type="button" class="primary" :disabled="busy || !lastDocument" :title="lastDocument ? S.citeIn(docName!) : S.noDocument" data-testid="item-cite" @click="cite">{{ lastDocument ? S.citeIn(docName!) : S.cite }}</button>
          <a v-if="item.openIn" class="library-link" :href="item.openIn" data-testid="item-open-in">{{ S.openIn(item.source.label) }}</a>
          <button v-if="lastDocument" type="button" class="library-link" :disabled="busy" :title="S.newNoteTitle(item.source.label)" data-testid="item-new-note" @click="newNote">{{ S.newNoteFrom(docName!) }}</button>
          <button v-if="lastDocument" type="button" class="library-link" data-testid="item-back" @click="ctx.openFile(lastDocument!)">{{ S.backTo(docName!) }}</button>
        </div>

        <!-- Where the workspace cites it, and whether the entry there differs from the library now. -->
        <p v-for="c in item.cited" :key="`${c.file} ${c.key}`" class="library-cited-in" data-testid="item-cited-in">
          {{ S.citedIn(c.key, c.file) }}<template v-if="c.changed">: {{ S.differs }}
            <button type="button" class="library-link" :disabled="updating" data-testid="item-update" @click="update(c.file, c.key)">{{ S.update }}</button></template>
        </p>

        <section class="item-section">
          <h2>{{ S.details }}</h2>
          <dl class="item-fields" data-testid="item-fields">
            <template v-for="[name, value] in fields" :key="name">
              <dt>{{ name }}</dt>
              <dd>{{ value }}</dd>
            </template>
            <template v-if="doi">
              <dt>DOI</dt>
              <dd><a :href="doi.href" target="_blank" rel="noopener noreferrer">{{ doi.text }}</a></dd>
            </template>
            <template v-if="url">
              <dt>{{ S.field.url }}</dt>
              <dd><a :href="url" target="_blank" rel="noopener noreferrer">{{ url }}</a></dd>
            </template>
          </dl>
        </section>

        <section v-if="item.csl.abstract" class="item-section">
          <h2>{{ S.abstract }}</h2>
          <p class="item-abstract" data-testid="item-abstract">{{ item.csl.abstract }}</p>
        </section>

        <section class="item-section">
          <h2>{{ S.notesHeading(notes.length) }}</h2>
          <NoteList v-if="notes.length && refs" :ctx="ctx" :refs="refs" :notes="notes" :links="links" :open-document="lastDocument" @links="(l) => (links = l)" />
          <p v-else class="muted">{{ S.noNotes }}</p>
        </section>

        <section class="item-section">
          <h2>{{ S.filesHeading(item.files.length) }}</h2>
          <ul v-if="item.files.length" class="item-files" data-testid="item-files">
            <li v-for="f in item.files" :key="f.key" :class="{ active: shown?.file.key === f.key }" :data-testid="`item-file:${f.key}`">
              <span class="item-file-name">{{ f.title }}</span>
              <span class="muted item-file-type">{{ f.kind === 'link' ? S.fileLink : f.kind === 'linked' ? S.fileLinked : (f.type || S.fileUnknown) }}</span>
              <span class="item-file-do">
                <a v-if="f.kind === 'link' && f.url" :href="f.url" target="_blank" rel="noopener noreferrer">{{ S.openLink }}</a>
                <template v-else-if="f.kind === 'stored'">
                  <button v-if="isPdf(f) || isImage(f)" type="button" class="library-link" :disabled="fetching === f.key" :data-testid="`item-show:${f.key}`" @click="show(f)">{{ fetching === f.key ? S.loading : S.showFile }}</button>
                  <button type="button" class="library-link" :disabled="fetching === f.key" :data-testid="`item-save:${f.key}`" @click="save(f)">{{ S.saveFile }}</button>
                </template>
              </span>
            </li>
          </ul>
          <p v-else class="muted">{{ S.noFiles }}</p>
        </section>
      </template>
      <p v-else-if="!failed" class="muted">{{ S.loading }}</p>
    </article>

    <!-- A file shown beside the rest: a PDF by pdf.js, an image as it is. -->
    <aside v-if="shown" class="item-file">
      <PdfView v-if="isPdf(shown.file)" :key="shown.file.key" :blob="shown.blob" :title="shown.file.title" />
      <div v-else class="item-image"><img :src="shown.url" :alt="shown.file.title" data-testid="item-image"></div>
    </aside>
  </div>
</template>

<style>
.item-page { display: grid; grid-template-columns: minmax(0, 760px); justify-content: center; height: 100%; min-height: 0; overflow: auto; }
.item-page-with-file { grid-template-columns: minmax(320px, 440px) minmax(0, 1fr); justify-content: stretch; overflow: hidden; }
.item-main { padding: 28px 32px 40px; overflow: auto; min-height: 0; }
.item-library { margin: 0 0 6px; font-size: 12px; }
.item-title { margin: 0 0 6px; font-size: 24px; line-height: 1.25; }
.item-authors { margin: 0 0 14px; font-size: 15px; }
.item-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 0 0 12px; }
.item-section { margin-top: 22px; }
.item-section h2 { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }
.item-fields { display: grid; grid-template-columns: max-content 1fr; gap: 4px 14px; margin: 0; font-size: 13px; }
.item-fields dt { color: var(--muted); }
.item-fields dd { margin: 0; overflow-wrap: anywhere; }
.item-abstract { margin: 0; line-height: 1.55; white-space: pre-wrap; }
.item-files { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.item-files li { display: grid; grid-template-columns: 1fr auto; gap: 0 10px; padding: 6px 8px; border-radius: 6px; font-size: 13px; }
.item-files li.active { background: var(--selected); }
.item-file-type { grid-column: 1; font-size: 11px; }
.item-file-do { grid-column: 2; grid-row: 1 / span 2; align-self: center; display: flex; gap: 10px; }
.item-file { min-height: 0; border-left: 1px solid var(--border); display: flex; flex-direction: column; }
.item-image { flex: 1; overflow: auto; padding: 16px; text-align: center; }
.item-image img { max-width: 100%; }
@media (max-width: 900px) {
  .item-page-with-file { grid-template-columns: 1fr; grid-template-rows: auto 70vh; overflow: auto; }
  .item-file { border-left: 0; border-top: 1px solid var(--border); }
}
</style>
