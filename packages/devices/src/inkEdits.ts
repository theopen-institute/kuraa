// Edits made to a device's pages in the Devices view (decision 0252, step 3): shown at
// once, written to the device a moment later, together where several came quickly
// (each write is a write of the whole document there), one write at a time.
//
// - A stroke drawn is shown with an id of its own (`new:<n>`) until the device says
//   its own; one erased before it was written is never written.
// - Undo takes back the last edit: a stroke drawn is deleted; a stroke erased is
//   drawn again where it was (a new stroke, on the page itself: one that hung from
//   the typed text is drawn where it hung). A highlight (step 4) likewise.
// - A write that fails is said, and the pages read again, as the device has them.
import { reactive, ref, type ShallowRef } from 'vue';
import type { DevicePageEdit, DevicePageHighlight, DevicePageStroke, DevicePages } from '@kuraa/feature-kit/client';
import type { InkTool } from './PageInk.vue';

/** How long after the last edit the edits waiting are written. */
const WRITE_AFTER_MS = 400;

type Waiting = { edit: DevicePageEdit; made?: string };
type Done =
  | { kind: 'drew'; page: string; id: string }
  | { kind: 'erased'; page: string; stroke: DevicePageStroke }
  | { kind: 'unhighlighted'; page: string; highlight: DevicePageHighlight };

export function inkEdits(o: {
  drawn: ShallowRef<DevicePages | null>;
  write: (edits: DevicePageEdit[]) => Promise<{ version: string; added: string[] }>;
  /** The pages read again, as the device has them. */
  reread: () => Promise<void>;
}) {
  const tool = reactive<InkTool>({ mode: 'look', pen: 'ballpoint', colour: '#000000', width: 2, marker: '#f2d300' });
  const writing = ref(false);
  const failed = ref<string | null>(null);
  const undoable = ref(0);
  let made = 0;
  /** A stroke's id here, as the device names it once written. */
  const named = new Map<string, string>();
  let waiting: Waiting[] = [];
  let flying = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done: Done[] = [];

  const withPage = (page: string, f: (p: DevicePages['pages'][number]) => DevicePages['pages'][number]) => {
    const d = o.drawn.value;
    if (d) o.drawn.value = { ...d, pages: d.pages.map((p) => (p.id === page ? f(p) : p)) };
  };
  const real = (id: string) => named.get(id) ?? id;

  function later() {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), WRITE_AFTER_MS);
  }

  async function flush(): Promise<void> {
    if (flying || !waiting.length) return;
    // A deletion of a stroke still on its way waits for its id.
    const ready = waiting.filter((w) => w.edit.kind !== 'delete' || !w.edit.id.startsWith('new:') || named.has(w.edit.id));
    if (!ready.length) return;
    waiting = waiting.filter((w) => !ready.includes(w));
    flying = true;
    writing.value = true;
    failed.value = null;
    try {
      const edits = ready.map((w) => (w.edit.kind === 'delete' ? { ...w.edit, id: real(w.edit.id) } : w.edit));
      const { added } = await o.write(edits);
      // Each stroke and highlight made here, by the id the device gave it.
      const made = ready.filter((w) => w.edit.kind !== 'delete');
      made.forEach((w, i) => {
        const id = added[i];
        if (!w.made || !id) return;
        named.set(w.made, id);
        withPage(w.edit.page, (p) => ({
          ...p,
          strokes: p.strokes.map((s) => (s.id === w.made ? { ...s, id } : s)),
          highlights: p.highlights.map((h) => (h.id === w.made ? { ...h, id } : h)),
        }));
      });
    } catch (e) {
      failed.value = e instanceof Error ? e.message : String(e);
      waiting = [];
      done.length = 0;
      undoable.value = 0;
      await o.reread().catch(() => undefined);
    } finally {
      flying = false;
      writing.value = !!waiting.length;
    }
    if (waiting.length) later();
  }

  /** A stroke drawn with the tool, on a page: shown, and written a moment later. */
  function draw(page: string, points: number[], keep = true) {
    const id = `new:${++made}`;
    const stroke: DevicePageStroke = { id, pen: tool.pen, colour: tool.colour, width: tool.width, points };
    withPage(page, (p) => ({ ...p, strokes: [...p.strokes, stroke] }));
    waiting.push({ edit: { kind: 'stroke', page, pen: stroke.pen, colour: stroke.colour, width: stroke.width, points }, made: id });
    if (keep) remember({ kind: 'drew', page, id });
    later();
  }

  /** Draw a stroke again as it was (undoing its erasing): with its own pen, colour and width. */
  function drawAgain(page: string, s: DevicePageStroke) {
    const id = `new:${++made}`;
    withPage(page, (p) => ({ ...p, strokes: [...p.strokes, { ...s, id }] }));
    waiting.push({ edit: { kind: 'stroke', page, pen: s.pen, colour: s.colour, width: s.width, points: s.points }, made: id });
    later();
  }

  /** A highlight made (a PDF's page: its words, a rectangle a line, in the page's units): shown, and written a moment later. */
  function highlight(page: string, text: string, rects: DevicePageHighlight['rects'], colour: string, keep = true) {
    const id = `new:${++made}`;
    withPage(page, (p) => ({ ...p, highlights: [...p.highlights, { id, text, colour, rects }] }));
    waiting.push({ edit: { kind: 'highlight', page, colour, text, rects }, made: id });
    if (keep) remember({ kind: 'drew', page, id });
    later();
  }

  /**
   * A stroke or highlight erased (a stroke's `points`: where it is on the page itself): taken away, and deleted there a
   * moment later.
   */
  function erase(page: string, id: string, points: number[], keep = true) {
    const d = o.drawn.value;
    const p = d?.pages.find((x) => x.id === page);
    const h = p?.highlights.find((x) => x.id === id);
    const s = p?.strokes.find((x) => x.id === id) ?? p?.groups.flatMap((g) => g.strokes).find((x) => x.id === id);
    if (!p || (!s && !h)) return;
    withPage(page, (x) => ({
      ...x,
      strokes: x.strokes.filter((y) => y.id !== id),
      groups: x.groups.map((g) => ({ ...g, strokes: g.strokes.filter((y) => y.id !== id) })),
      highlights: x.highlights.filter((y) => y.id !== id),
    }));
    // Drawn here and not yet written: never written.
    const unwritten = waiting.findIndex((w) => w.made === id);
    if (unwritten >= 0) waiting.splice(unwritten, 1);
    else waiting.push({ edit: { kind: 'delete', page, id } });
    if (keep) remember(h ? { kind: 'unhighlighted', page, highlight: h } : { kind: 'erased', page, stroke: { ...s!, points } });
    later();
  }

  function remember(d: Done) {
    done.push(d);
    if (done.length > 200) done.shift();
    undoable.value = done.length;
  }

  /** The last edit taken back. */
  function undo() {
    const last = done.pop();
    undoable.value = done.length;
    if (!last) return;
    if (last.kind === 'drew') {
      const id = real(last.id);
      const p = o.drawn.value?.pages.find((x) => x.id === last.page);
      const s = p?.strokes.find((x) => x.id === id || x.id === last.id);
      const h = p?.highlights.find((x) => x.id === id || x.id === last.id);
      if (s) erase(last.page, s.id, s.points, false);
      else if (h) erase(last.page, h.id, [], false);
    } else if (last.kind === 'erased') drawAgain(last.page, last.stroke);
    else highlight(last.page, last.highlight.text, last.highlight.rects, last.highlight.colour, false);
  }

  /** Whether edits are waiting or being written: the pages shown are not read again meanwhile. */
  const busy = () => flying || waiting.length > 0;

  function stop() {
    clearTimeout(timer);
    void flush();
  }

  return { tool, writing, failed, undoable, draw, highlight, erase, undo, busy, stop };
}
