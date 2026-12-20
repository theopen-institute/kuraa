// What this device offers to do (0368): made from what its host can do now in the sync core (peers/offersHere.ts,
// re-exported here: 0792 R2); here, what a device asked to run a document's code checks it against, and who could do
// what this one cannot, in words.
import type { DocumentType } from '@kuraa-writer/kernel';

export { offersHere } from './peers/offersHere.js';

/**
 * Whether a document's text holds this code as a chunk of `language` (0368): the whole chunk, or for a line or
 * selection (`partial`), within one; the chunk's header (`r label, echo = FALSE`) where it does, else null. Its chunks
 * are as its type reads them (a block its `semantics.code` says can be run, its engine as the format reads it: 0428 §3),
 * not as R Markdown's fences would be: a type with no runnable blocks holds none. What a device runs for another is
 * only what its own copy holds, so a device asking can never have code run that the document does not have.
 *
 * In part, whole lines of a chunk (their ends' spaces aside), unless `anyPart`: any piece of one, for someone who may
 * change the document. A piece of a line (a string's or a comment's text) is not code someone who may write put
 * there, and is not run for someone who only reads (security audit of 2026-12-20, PA-4).
 */
export function chunkHolding(type: DocumentType, text: string, language: string, code: string, partial: boolean, anyPart = false): string | null {
  const codeOf = type.semantics?.code;
  if (!codeOf) return null;
  let held: string | null = null;
  type.parse(text.replace(/\r\n?/g, '\n')).doc.descendants((node) => {
    if (held !== null) return false;
    const run = codeOf(node)?.run;
    if (!run) return !node.isTextblock;
    if (run.engine.toLowerCase() !== language.toLowerCase()) return false;
    const body = node.textContent;
    if (partial ? code.trim() !== '' && (anyPart ? body.includes(code) : wholeLinesOf(body, code)) : body === code || body === code.replace(/\n$/, '')) held = run.raw.trim() || run.engine;
    return false;
  });
  return held;
}

/** Whether `code` is whole lines of `body`, one after another (each line's spaces at its ends aside). */
function wholeLinesOf(body: string, code: string): boolean {
  const lines = (t: string) => t.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map((l) => l.trim());
  const all = lines(body);
  const part = lines(code);
  for (let i = 0; i + part.length <= all.length; i++) if (part.every((l, j) => l === all[i + j])) return true;
  return false;
}

/** How long ago, in words: "a moment ago", "5 minutes ago", "3 hours ago", "2 days ago". */
export function ago(at: number, now = Date.now()): string {
  const min = Math.round((now - at) / 60_000);
  if (min < 2) return 'a moment ago';
  if (min < 90) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  if (h < 36) return `${h} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}

/**
 * Who could do what this device cannot (0368), in words, after why not: the first of the devices that offer it (in
 * Peers.offering's order), whether it is online, and how many others could. Null: none.
 */
export function whoCould(devices: { name: string; online: boolean; lastSeen: number | null }[], doing: string, now = Date.now()): string | null {
  const [d, ...more] = devices;
  if (!d) return null;
  const state = d.online ? ', and is online' : d.lastSeen ? `; it was last online ${ago(d.lastSeen, now)}` : ', when it is online';
  const others = more.length ? ` So could ${more.length === 1 ? 'one other device' : `${more.length} other devices`}.` : '';
  return `${d.name} can ${doing}${state}.${others}`;
}
