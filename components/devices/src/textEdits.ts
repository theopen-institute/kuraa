// A notebook page's typed text typed on in the Devices view (decision 0392): what is
// typed shown at once, written to the device a moment after typing stops, and read
// back, so that the next edit is made by the ids the device gave the words.
//
// - For each page typed on: its text as last read (its characters and their ids: the
//   base every edit is made against), what is on the device as far as this page knows
//   (`synced`), and what is typed now. An edit is the difference between the base and
//   what is typed (notebookText's `textEdit`, empty paragraphs and all), sent as the
//   linked notebook's are: characters inserted after their neighbours and deleted, by
//   id, so the tablet's own characters, and the handwriting hung from them, stay.
// - Read back (after each write, and as the view reads the document again): where the
//   device's text is not what this page last sent (typed on the tablet meanwhile), it is
//   merged with what is typed here (paragraph by paragraph, diff3, the device's where
//   both changed one), the editor shown the merge, and the rest sent.
// - One write at a time; while one is waiting or on its way the view does not read
//   the document again (what is shown is ahead of the device), and a read begun before
//   a write is not taken (`epoch`).
// - A write that fails is said, and the pages read again, as the device has them.
import { reactive, ref, type ShallowRef } from 'vue';
import { diff3 } from '@kuraa-writer/feature-kit/workspace';

import type { DevicePage, DevicePageEdit, DevicePages } from './contract.js';
import { textEdit, type Base, type Paragraph, type Style } from './notebookText.js';

/** How long after the last key the words typed are written. */
const WRITE_AFTER_MS = 1200;

/** A page's text as paragraphs, each in its style. */
export const paragraphsOf = (p: DevicePage | undefined): Paragraph[] => (p?.text?.paragraphs ?? []).map(({ style, text }) => ({ style: style as Style, text }));
/** A page's text as an edit is made against: its characters, their ids, its paragraphs' styles. */
const baseOf = (p: DevicePage | undefined): Base => ({ chars: p?.text?.chars ?? '', ids: p?.text?.ids ?? [], styles: paragraphsOf(p).map((x) => x.style) });
/** Whether a page's text may be typed on here: it has none yet, or its characters' ids are known. */
export const typable = (p: DevicePage): boolean => !p.text || !!p.text.ids;

const key = (p: Paragraph) => `${p.style}\u0000${p.text}`;
const same = (a: Paragraph[], b: Paragraph[]) => a.length === b.length && a.every((p, i) => key(p) === key(b[i]!));
/** Paragraphs as the editor shows them: an empty text as one empty paragraph. */
const shown = (ps: Paragraph[]): Paragraph[] => (ps.length ? ps : [{ style: 'plain', text: '' }]);

/** What was typed here and what came from the device since both were `base`: merged, the device's where both changed a paragraph. */
export function mergedText(base: Paragraph[], here: Paragraph[], there: Paragraph[]): Paragraph[] {
  return diff3(base, here, there, key).flatMap((c) => ('ok' in c ? c.ok : c.conflict.b));
}

interface Typed { base: Base; synced: Paragraph[]; now: Paragraph[] }

export function textEdits(o: {
  drawn: ShallowRef<DevicePages | null>;
  write: (edits: DevicePageEdit[]) => Promise<unknown>;
  /** The document's pages, read again from the device. */
  read: () => Promise<DevicePages | null>;
}) {
  const typed = new Map<string, Typed>();
  /** The paragraphs an editor is to show again (merged, or as the device has them), by page, counted so each is taken once. */
  const resets = reactive<Record<string, { paragraphs: Paragraph[]; n: number }>>({});
  const writing = ref(false);
  const failed = ref<string | null>(null);
  let flying = false;
  let epoch = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const reset = (page: string, paragraphs: Paragraph[]) => {
    resets[page] = { paragraphs, n: (resets[page]?.n ?? 0) + 1 };
  };

  /** A page's editor opened: its text as shown now. The paragraphs it shows. */
  function open(page: string): Paragraph[] {
    const p = o.drawn.value?.pages.find((x) => x.id === page);
    const t = typed.get(page);
    if (t) return shown(t.now);
    const ps = shown(paragraphsOf(p));
    typed.set(page, { base: baseOf(p), synced: ps, now: ps });
    return ps;
  }

  /** What is typed on a page now. */
  function type(page: string, paragraphs: Paragraph[]) {
    const t = typed.get(page);
    if (!t) return;
    t.now = shown(paragraphs);
    later();
  }

  function later(ms = WRITE_AFTER_MS) {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), ms);
  }

  /** The device's pages as read: each page typed on given its new base, and what came from the device merged in. */
  function adopt(pages: DevicePages) {
    let more = false;
    for (const [page, t] of typed) {
      const p = pages.pages.find((x) => x.id === page);
      if (!p) {
        typed.delete(page);
        continue;
      }
      const there = shown(paragraphsOf(p));
      t.base = baseOf(p);
      if (same(there, t.synced)) {
        if (!same(t.now, there)) more = true;
        continue;
      }
      // Changed on the device meanwhile.
      const merged = shown(mergedText(t.synced, t.now, there));
      t.synced = there;
      if (!same(merged, t.now)) {
        t.now = merged;
        reset(page, merged);
      }
      if (!same(merged, there)) more = true;
    }
    if (more) later();
  }

  async function flush(): Promise<void> {
    if (flying) return;
    clearTimeout(timer);
    const edits: DevicePageEdit[] = [];
    const sent: [Typed, Paragraph[]][] = [];
    for (const [page, t] of typed) {
      if (!t.base.ids.length && t.base.chars) continue;
      const e = textEdit(t.base, t.now, { empties: true });
      if (e) edits.push({ kind: 'text', page, ...e });
      // Nothing to send (the same, or an empty paragraph on an empty page): in step as it is.
      sent.push([t, t.now]);
    }
    if (!edits.length) {
      for (const [t, now] of sent) t.synced = now;
      return;
    }
    flying = true;
    writing.value = true;
    failed.value = null;
    epoch++;
    try {
      await o.write(edits);
      for (const [t, now] of sent) t.synced = now;
      const pages = await o.read();
      if (pages) {
        adopt(pages);
        o.drawn.value = pages;
      }
    } catch (e) {
      failed.value = e instanceof Error ? e.message : String(e);
      // Shown again as the device has it.
      const pages = await o.read().catch(() => null);
      if (pages) {
        for (const [page, t] of typed) {
          const p = pages.pages.find((x) => x.id === page);
          t.base = baseOf(p);
          t.synced = shown(paragraphsOf(p));
          t.now = t.synced;
          reset(page, t.now);
        }
        o.drawn.value = pages;
      }
    } finally {
      flying = false;
      writing.value = false;
    }
    if ([...typed.values()].some((t) => !same(t.now, t.synced))) later(0);
  }

  /** Whether words typed are waiting or being written: the pages shown are not read again meanwhile. */
  const busy = () => flying || [...typed.values()].some((t) => !same(t.now, t.synced));

  /** Written now, what is waiting (the text tool put down, the document closed). */
  function stop() {
    void flush();
  }

  return { resets, writing, failed, open, type, adopt, busy, stop, epoch: () => epoch };
}
