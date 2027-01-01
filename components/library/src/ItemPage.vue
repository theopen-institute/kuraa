<script setup lang="ts">
// An item of a reference library, whole, in the main area (decision 0178): a
// page of the Library's own, shown when its row is clicked. Its bibliographic
// details; where the workspace cites it; its abstract; its notes (a row each:
// edited in place, linked, copied, as in the sidebar; a new one started here,
// empty, and opened to be written: 0239); its files: a PDF or an image
// opened in a tab of its own (0185: fetched only then, never as the page is
// shown), any file kept at the library saved, how far it has come shown as it
// comes, a link to open, and one on someone's own disk named. Cite goes back to the
// document last open and cites it at its cursor; New note from this document
// adds it to the library, linked. A PDF kept at the library sent to a device as it
// is, and linked: what is marked on it there written to the library as its
// annotations (0251), how each link stands shown under its file.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { openIn, type PageContext, type PageTabFrame } from '@kuraa-writer/page-kit';
import { useForHost } from '@kuraa-writer/feature-ui';
import { DEVICE_SERVICE, PDF_LINKS_SERVICE, type PdfLinkService, type PdfLinkView } from '@kuraa-writer/devices/contract';
import { SHOWN_VIEW } from '@kuraa-writer/editor/contract';
import NoteList from './NoteList.vue';
import { EPUB, fileShown, isEpub, isImage, isPdf, isWebPage, sizeOf, WEB_PAGE, webLinkOf } from './files.js';
import { editing, lastDocument, NOTE_WINDOW } from './store.js';
import { S } from './strings.js';
import type { ReferenceItemView, ReferenceLinkView, ReferenceNoteView, ReferenceService } from './contract.js';
import type { DeviceService, DeviceView } from '@kuraa-writer/devices/contract';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and its tab (what it shows, navigation's own).
const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

const refs: ReferenceService | undefined = props.ctx.service(REFERENCE_SERVICE) ?? undefined;

// The Devices feature's (0298), while it is in use: none, and nothing is sent from here.
const devices: DeviceService | undefined = props.ctx.service(DEVICE_SERVICE) ?? undefined;
// The Devices feature's (0298), while it is in use: none, and nothing is sent or linked from here.
const pdfLinks: PdfLinkService | undefined = props.ctx.service(PDF_LINKS_SERVICE) ?? undefined;

const id = String((props.tab.arg() as { id?: string } | null)?.id ?? '');
// What it reads of the host, through the page's cache of answers (feature-ui's useForHost, 0524): the item, its notes and
// the documents linked to notes (the Library's view's too: one answer for both), each asked once at a time.
const known = !!refs && !!id;
const itemAsked = useForHost<ReferenceItemView>(['library', 'item', id], () => refs!.item(id), { enabled: known });
const notesAsked = useForHost<ReferenceNoteView[]>(['library', 'notes', id], async () => (await refs!.notes(id)).notes, { enabled: known });
const linksAsked = useForHost<ReferenceLinkView[]>(['library', 'links'], () => refs!.links(), { enabled: known });
const item = computed(() => itemAsked.value.value ?? null);
const notes = computed(() => notesAsked.value.value ?? []);
const links = computed(() => linksAsked.value.value ?? []);
/** Why it cannot be shown: no item, or the item, its notes or the links could not be read (read again, kept as they were). */
const missing = (a: { value: { value: unknown }; error: { value: Error | null } }) => (a.value.value === undefined ? a.error.value : null);
const failed = computed(() => {
  if (!known) return S.noItem;
  const e = missing(itemAsked) ?? missing(notesAsked) ?? missing(linksAsked);
  return e ? e.message : null;
});
type File = ReferenceItemView['files'][number];
/** A file being saved, and how far it has come. */
const saving = ref<{ key: string; got: number; total: number | null } | null>(null);
const busy = ref(false);
const updating = ref(false);
const starting = ref(false);

let stopSaving: AbortController | null = null;
onBeforeUnmount(() => stopSaving?.abort());

// ── Its PDFs on the person's devices (0251)

/** How often the links are looked at again while the page is shown (and the window is). */
const LINKS_EVERY_MS = 30_000;
/**
 * The devices paired here (none where they cannot be read), and every PDF link: through the page's cache, so that the
 * pages showing them (a device's document's too) ask once, the links again every half minute while shown, as before kept
 * as they were where that fails (shown a little behind).
 */
const devicesAsked = useForHost<DeviceView[]>(['devices', 'devices'], () => devices!.list(), { enabled: !!devices && !!pdfLinks });
const linksOfPdfs = useForHost<PdfLinkView[]>(['devices', 'pdf-links'], () => pdfLinks!.list(), { enabled: !!pdfLinks, pollMs: LINKS_EVERY_MS });
/** The devices paired here that take a PDF. */
const pdfDevices = computed(() => (devicesAsked.error.value ? [] : (devicesAsked.value.value ?? []).filter((d) => d.formats.includes('pdf'))));
/** This item's links. */
const pdfLinked = computed(() => (linksOfPdfs.value.value ?? []).filter((l) => l.item === id));
const loadLinks = () => linksOfPdfs.load();
const sendingTo = ref<string | null>(null);
const linkBusy = ref<string | null>(null);
const linksOf = (f: File) => pdfLinked.value.filter((l) => l.file === f.key);
/** The devices a PDF is not on yet, to send it to. */
const sendable = (f: File) => pdfDevices.value.filter((d) => !linksOf(f).some((l) => l.device.id === d.id));

async function sendTo(d: DeviceView, f: File) {
  if (!pdfLinks || !item.value || sendingTo.value) return;
  sendingTo.value = d.id;
  try {
    await pdfLinks.send({ device: d.id, source: item.value.source.id, library: item.value.library.id, item: id, file: f.key });
    props.ctx.notify(S.pdfLink.sent(d.label, `Kuraa / ${item.value.source.label}`), 'info');
    await loadLinks();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    sendingTo.value = null;
  }
}
async function keepNow(l: PdfLinkView) {
  if (!pdfLinks) return;
  linkBusy.value = l.id;
  try {
    await pdfLinks.keep(l.id);
    await loadLinks();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    linkBusy.value = null;
  }
}
async function unlinkPdf(l: PdfLinkView) {
  if (!pdfLinks) return;
  linkBusy.value = l.id;
  try {
    await pdfLinks.unlink(l.id);
    await loadLinks();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    linkBusy.value = null;
  }
}
/** When it was last in step: a time today, else a date (the whole moment on hovering). */
const when = (at: string | null) => {
  if (!at) return '';
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString();
};
/** What it says of its marks besides how many are written: what was deleted there, or erased here and kept there. */
const linkDetails = (l: PdfLinkView) => [
  ...(l.marks.deletedThere ? [S.pdfLink.deletedThere(l.marks.deletedThere, l.source.label)] : []),
  ...(l.marks.goneHere ? [S.pdfLink.goneHere(l.marks.goneHere, l.device.label)] : []),
];

// Looked at again: on being shown, when links change here, a moment after a device says it synced (what it wrote has
// reached the library by then), and every half minute (above).
let marksTimer: ReturnType<typeof setTimeout> | undefined;
const stopLinks = [
  pdfLinks?.onChange(() => void loadLinks()),
  devices?.onMarks(() => {
    clearTimeout(marksTimer);
    marksTimer = setTimeout(() => void loadLinks(), 5_000);
  }),
  devices?.onChange(() => void devicesAsked.load()),
];
onBeforeUnmount(() => {
  clearTimeout(marksTimer);
  for (const stop of stopLinks) stop?.();
});

/** The first PDF kept at the library: offered at the top. */
const firstPdf = computed(() => item.value?.files.find((f) => f.kind === 'stored' && isPdf(f)) ?? null);

/**
 * A PDF or an image, in this page's place (0192: Back comes back here), or where ⌘ or ⌥ say: fetched there, as it is
 * shown (0185).
 */
const viewer = props.ctx.service(SHOWN_VIEW);
/** Whether a file is one shown here: a PDF, an image, or, while its format is on, an EPUB (0460) or a web page (1155). */
const opens = (f: File) => isPdf(f) || isImage(f) || (isEpub(f) && !!viewer?.shows(f.name ?? f.title, EPUB)) || (isWebPage(f) && !!viewer?.shows(f.name ?? f.title, WEB_PAGE));
function open(f: File, e?: MouseEvent) {
  props.ctx.window.showPage('file', fileShown({ id, title: item.value?.title || S.untitled, from: item.value?.source.label ?? '' }, f), { in: e ? openIn(e) : 'here' });
}

/** A copy offered to this device's other apps (1152), where it can: what is changed in it there does not come back. */
const offer = computed(() => props.ctx.platform('open')?.file ?? null);

/** Any file kept at the library: saved, or offered to another app (`to`), by its name, how far it has come shown as it comes. */
async function save(f: File, to?: (file: { name: string; data: Blob }) => Promise<void>) {
  if (saving.value) return;
  saving.value = { key: f.key, got: 0, total: null };
  stopSaving = new AbortController();
  let blob: Blob;
  try {
    blob = await refs!.file(id, f.key, {
      signal: stopSaving.signal,
      progress: (got, total) => {
        if (saving.value?.key === f.key) saving.value = { key: f.key, got, total };
      },
    });
  } catch (e) {
    if (!stopSaving.signal.aborted) props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
    return;
  } finally {
    saving.value = null;
  }
  const file = { name: f.name ?? f.title, data: blob };
  if (to) return to(file).catch((e: unknown) => props.ctx.notify(props.ctx.explain(e).text, 'warn'));
  // Saved where the person says (0369).
  await props.ctx.platform('save')?.save(file);
}

/** Back to the document last open, and cite the item at its cursor there, once its editor is ready. */
async function cite() {
  const doc = lastDocument.value;
  if (!refs || !doc) return props.ctx.notify(S.noDocument, 'info');
  busy.value = true;
  try {
    props.ctx.files.open(doc);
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
    await Promise.all([notesAsked.load(), linksAsked.load()]);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    busy.value = false;
  }
}

/** A new note on the item, empty (0239): added to the library, then opened in place to be written. */
async function startNote() {
  if (!refs) return;
  starting.value = true;
  try {
    const n = await refs.startNote(id);
    notesAsked.set([...notes.value, n]);
    editing.value = n.id;
    props.ctx.window.open(NOTE_WINDOW);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    starting.value = false;
  }
}

// A note's window closed: its title, as written there, in the list again.
watch(editing, async (now, was) => {
  if (now !== null || was === null || !refs || !notes.value.some((n) => n.id === was)) return;
  // Kept as it was where that fails: the list is only a little behind.
  await notesAsked.load();
});

async function update(file: string, key: string) {
  updating.value = true;
  try {
    await refs!.updateCited([{ file, key }]);
    await itemAsked.load();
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
  <div class="library-item-page" data-testid="item-page">
    <article class="library-item-main">
      <p v-if="failed" class="library-note warn" role="alert">{{ failed }}</p>
      <template v-if="item">
        <p class="library-item-source muted">{{ item.library.name }} · {{ item.source.label }}</p>
        <h1 class="library-item-title">{{ item.title || S.untitled }}</h1>
        <p v-if="people('author')" class="library-item-authors">{{ people('author') }}</p>

        <div class="library-item-actions">
          <button v-if="firstPdf" type="button" :title="firstPdf.title" data-testid="item-open-pdf" @click="open(firstPdf, $event)">{{ S.openPdf }}</button>
          <button v-for="d in firstPdf ? sendable(firstPdf) : []" :key="d.id" type="button" :disabled="!!sendingTo" :title="S.pdfLink.sendTitle(d.label, item.source.label)" :data-testid="`item-send:${d.id}`" @click="sendTo(d, firstPdf!)">{{ sendingTo === d.id ? S.pdfLink.sending : S.pdfLink.sendTo(d.label) }}</button>
          <button type="button" class="primary" :disabled="busy || !lastDocument" :title="lastDocument ? S.citeIn(docName!) : S.noDocument" data-testid="item-cite" @click="cite">{{ lastDocument ? S.citeIn(docName!) : S.cite }}</button>
          <a v-if="item.openIn" class="library-link" :href="item.openIn" data-testid="item-open-in">{{ S.openIn(item.source.label) }}</a>
          <button v-if="lastDocument" type="button" class="library-link" :disabled="busy" :title="S.newNoteTitle(item.source.label)" data-testid="item-new-note" @click="newNote">{{ S.newNoteFrom(docName!) }}</button>
        </div>

        <!-- Where the workspace cites it, and whether the entry there differs from the library now. -->
        <p v-for="c in item.cited" :key="`${c.file} ${c.key}`" class="library-cited-in" data-testid="item-cited-in">
          {{ S.citedIn(c.key, c.file, tab.navigation.workspaceName()) }}<template v-if="c.changed">: {{ S.differs }}
            <button type="button" class="library-link" :disabled="updating" data-testid="item-update" @click="update(c.file, c.key)">{{ S.update }}</button></template>
        </p>

        <section class="library-item-section">
          <h2>{{ S.details }}</h2>
          <dl class="library-item-fields" data-testid="item-fields">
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

        <section v-if="item.csl.abstract" class="library-item-section">
          <h2>{{ S.abstract }}</h2>
          <p class="library-item-abstract" data-testid="item-abstract">{{ item.csl.abstract }}</p>
        </section>

        <section class="library-item-section">
          <div class="library-item-section-head">
            <h2>{{ S.notesHeading(notes.length) }}</h2>
            <button v-if="refs" type="button" class="library-link" :disabled="starting" :title="S.startNoteTitle(item.source.label)" data-testid="item-start-note" @click="startNote">{{ starting ? S.starting : S.startNote }}</button>
          </div>
          <NoteList v-if="notes.length && refs" :ctx="ctx" :nav="tab.navigation" :refs="refs" :notes="notes" :links="links" @links="(l) => linksAsked.set(l)" />
          <p v-else class="muted">{{ S.noNotes }}</p>
        </section>

        <section class="library-item-section">
          <h2>{{ S.filesHeading(item.files.length) }}</h2>
          <ul v-if="item.files.length" class="library-item-files" data-testid="item-files">
            <li v-for="f in item.files" :key="f.key" :data-testid="`item-file:${f.key}`">
              <span class="library-item-file-name">{{ f.title }}</span>
              <span class="muted library-item-file-type">{{ f.kind === 'link' ? S.fileLink : f.kind === 'linked' ? S.fileLinked : (f.type || S.fileUnknown) }}</span>
              <span class="library-item-file-do">
                <a v-if="f.kind === 'link' && webLinkOf(f)" :href="webLinkOf(f)!" target="_blank" rel="noopener noreferrer">{{ S.openLink }}</a>
                <template v-else-if="f.kind === 'stored'">
                  <button v-if="opens(f)" type="button" class="library-link" :data-testid="`item-show:${f.key}`" @click="open(f)">{{ S.openFile }}</button>
                  <span v-if="saving?.key === f.key" class="muted" :data-testid="`item-saving:${f.key}`">{{ saving.total ? S.savingOf(Math.floor((saving.got / saving.total) * 100)) : S.saving(sizeOf(saving.got)) }}</span>
                  <template v-else>
                    <button v-if="offer" type="button" class="library-link" :disabled="!!saving" :title="S.openFileInTitle" :data-testid="`item-open-in:${f.key}`" @click="save(f, offer)">{{ S.openFileIn }}</button>
                    <button type="button" class="library-link" :disabled="!!saving" :data-testid="`item-save:${f.key}`" @click="save(f)">{{ S.saveFile }}</button>
                  </template>
                </template>
              </span>
              <!-- On the person's devices (0251): how each link stands, and what can be done with it. -->
              <div v-for="l in f.kind === 'stored' ? linksOf(f) : []" :key="l.id" class="library-item-pdf-link" :data-testid="`item-pdf-link:${l.device.id}`">
                <span :class="{ 'library-item-pdf-stopped': l.state === 'stopped' }">
                  {{ S.pdfLink.on(l.device.label) }} ·
                  <template v-if="l.state === 'stopped'">{{ S.pdfLink.stopped }}: {{ l.why.join(' ') }}</template>
                  <template v-else>{{ S.pdfLink.marks(l.marks.written, l.source.label) }} · <span :title="l.at ? new Date(l.at).toLocaleString() : ''">{{ l.at ? S.pdfLink.inStep(when(l.at)) : S.pdfLink.notYet }}</span></template>
                  <span v-if="l.notWritten.length" class="muted" :title="l.notWritten.join(' ')" data-testid="item-pdf-not-written"> · {{ S.pdfLink.notWritten(l.notWritten.length) }}</span>
                </span>
                <span class="library-item-pdf-link-do">
                  <button type="button" class="library-link" :disabled="linkBusy === l.id" :title="S.pdfLink.copyNowTitle(l.device.label)" :data-testid="`item-pdf-keep:${l.device.id}`" @click="keepNow(l)">{{ S.pdfLink.copyNow }}</button>
                  <button type="button" class="library-link" :disabled="linkBusy === l.id" :title="S.pdfLink.unlinkTitle(l.source.label)" :data-testid="`item-pdf-unlink:${l.device.id}`" @click="unlinkPdf(l)">{{ S.pdfLink.unlink }}</button>
                </span>
                <span v-for="d in linkDetails(l)" :key="d" class="muted library-item-pdf-link-more">{{ d }}</span>
              </div>
            </li>
          </ul>
          <p v-else class="muted">{{ S.noFiles }}</p>
        </section>
      </template>
      <p v-else-if="!failed" class="muted">{{ S.loading }}</p>
    </article>
  </div>
</template>

