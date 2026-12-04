// What this device offers to do (0368), made from what its host can do now: the renderers that need no environment,
// each to the formats it can make here; and, where code runs and that place is there and sandboxed, the engines' renders
// and their chunks. Never typed in by anyone: a program that goes (Podman stopped) takes its offer with it.
//
// For whom (`for`): as its operator says (`runFor`: nobody by default, its own person's devices, or the members), for
// runs; renders are offered to nobody until they are sent between devices too (0368's step 4). Offered to nobody, it
// is still said, so the others can say who could do what they cannot.
import type { Offer, OfferedFor } from './peers/offers.js';
import type { Runner } from './runner.js';

/** What a host can do now, offered to `forWhom` (0368). */
export async function offersHere(runner: Runner, forWhom: { render: OfferedFor; run: OfferedFor } = { render: 'nobody', run: 'nobody' }): Promise<Offer[]> {
  const out: Offer[] = [];
  for (const r of runner.standaloneRenderers) {
    const formats: string[] = [];
    for (const f of r.formats) if (!(await r.unavailable(f).catch(() => 'failed'))) formats.push(f);
    if (formats.length && r.extensions.length) out.push({ work: 'render', extensions: r.extensions.map((e) => e.toLowerCase()), formats, code: false, for: forWhom.render });
  }
  if (!runner.enabled) return out;
  const { environment, engines } = await runner.describe();
  // Only where code runs is there now, and sandboxed: code run for another device never runs unsandboxed (0018, 0368).
  if (!environment?.available || !environment.sandboxed) return out;
  for (const { renderer } of runner.engineRenderers) {
    if (renderer.extensions.length && renderer.formats.length) out.push({ work: 'render', extensions: renderer.extensions.map((e) => e.toLowerCase()), formats: [...renderer.formats], code: true, for: forWhom.run });
  }
  const running = engines.filter((e) => e.handles.length).map((e) => ({ id: e.id, label: e.label, handles: e.handles.map((h) => h.toLowerCase()) }));
  if (running.length) out.push({ work: 'run', engines: running, environment: { id: environment.id, label: environment.label }, for: forWhom.run });
  return out;
}

/** A chunk's opening fence, as R Markdown writes one (format-rmarkdown): three or more backticks, then `{r …}`. */
const OPENING = /^ {0,3}(`{3,})[ \t]*\{([^\n]*)\}[ \t]*$/;

/**
 * Whether a document's text holds this code as a chunk of `language` (0368): the whole chunk, or for a line or
 * selection (`partial`), within one; the chunk's header (`r label, echo = FALSE`) where it does, else null. What a
 * device runs for another is only what its own copy holds, so a device asking can never have code run that the
 * document does not have.
 */
export function chunkHolding(text: string, language: string, code: string, partial: boolean): string | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const open = OPENING.exec(lines[i]!);
    if (!open) continue;
    const fence = open[1]!;
    const header = open[2]!.trim();
    let end = i + 1;
    while (end < lines.length && !new RegExp(`^ {0,3}${fence}\`*[ \\t]*$`).test(lines[end]!)) end++;
    const body = lines.slice(i + 1, end).join('\n');
    i = end;
    if ((/^[A-Za-z][\w-]*/.exec(header)?.[0] ?? '').toLowerCase() !== language.toLowerCase()) continue;
    if (partial ? code.trim() !== '' && body.includes(code) : body === code || body === code.replace(/\n$/, '')) return header;
  }
  return null;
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
