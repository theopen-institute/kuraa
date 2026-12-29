// Any cloud voice service as a voice source (0254, step 4; read aloud's `read-aloud.voices`, 0427 §4): what is the same
// for all of them, done once. The person's key is the feature's own credential, one for each service (declared by
// `cloudCredential`, read as each call needs it); a passage longer than the service takes at once is said in chunks,
// split at sentences, each told the text around it; the chunks' audio is decoded and joined, and their timings become a
// mark at every word of the passage.
import type { FeatureCredential } from '@kuraa-writer/host-kit';
import { saying, type SaidPassage, type VoiceInfo, type VoiceSource } from '@kuraa-writer/read-aloud/contract';
import { joinPcm, toPcm, type Pcm } from './audio.js';
import { http, VoiceServiceError } from './http.js';
import type { CloudProvider } from './provider.js';
import { marksFrom, type Mark } from './timing.js';

/** How much of the text around a chunk the service is told: about a sentence or two. */
const AROUND = 300;

/** A passage in chunks of at most `max` characters: whole sentences where they fit, else clauses, else words. */
export function chunksOf(text: string, max: number, locale?: string): { from: number; text: string }[] {
  if (text.length <= max) return [{ from: 0, text }];
  const pieces: { from: number; to: number }[] = [];
  const seg = new Intl.Segmenter(locale, { granularity: 'sentence' });
  for (const s of seg.segment(text)) {
    let from = s.index;
    const end = s.index + s.segment.length;
    // A sentence too long alone: cut after a clause's end, else a space, else where it must be.
    while (end - from > max) {
      const part = text.slice(from, from + max);
      const at = Math.max(part.search(/[,;:—–][^,;:—–]*$/u) + 1, 0) || part.lastIndexOf(' ') + 1 || max;
      pieces.push({ from, to: from + at });
      from += at;
    }
    pieces.push({ from, to: end });
  }
  const out: { from: number; text: string }[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last && p.to - last.from <= max) last.text = text.slice(last.from, p.to);
    else out.push({ from: p.from, text: text.slice(p.from, p.to) });
  }
  return out.filter((c) => c.text.trim());
}

const keyOf = (key: string) => {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return `${key.length}:${h}`;
};

/** Voices listed a while, by key: the player asks often. */
const LIST_FOR_MS = 15 * 60_000;
/** How long an answer waits for a listing, from when the service was asked (1082): the listing goes on past it, for the next answer. */
const LIST_WAIT_MS = 5_000;
/** How long after a listing failed the service is asked again (1082): one answer of read aloud's asks for its voices several times. */
const ASK_AGAIN_MS = 15_000;

/** One listing of a service's voices: when it was asked for, and until when it stands (while under way, until it ends). */
interface Listing {
  asked: number;
  until: number;
  voices: Promise<VoiceInfo[]>;
}

/** `p`, waited for `ms` at most: then refused with `late`, `p` going on. */
function waited<T>(p: Promise<T>, ms: number, late: () => Error): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(late()), Math.max(0, ms));
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

/** Whether a listing failed for the service being away or busy, not for refusing the key: its voices are then still the account's. */
const away = (e: unknown): boolean => e instanceof VoiceServiceError && (e.status >= 500 || e.status === 429);

/** A service's key, as the feature keeps it: what was entered, and whose account it reaches. */
export interface CloudKey {
  secret: string;
  account: { name: string };
}

/**
 * A service's credential, as the feature declares it (`defineHost`'s `credentials`), named by the service's id: checked
 * against the service, at its hosts alone. `fetchImpl` stands in for the network where the check is given none (tests).
 */
export function cloudCredential(provider: CloudProvider, o: { fetchImpl?: typeof fetch } = {}): FeatureCredential {
  return {
    name: provider.id,
    ...provider.key,
    // Named with its service: one feature asks for a key for each ('API key for ElevenLabs').
    label: `${provider.key.label} for ${provider.label}`,
    reach: `The text read is sent to ${provider.label}, once you allow it in a workspace. ${provider.privacy}`,
    revoke: `In your ${provider.label} account, delete the API key and enter a new one.`,
    ...(provider.travels !== undefined ? { travels: provider.travels } : {}),
    hosts: provider.hosts,
    check: async ({ secret }, c) => {
      const f = (c.fetch as typeof fetch | undefined) ?? o.fetchImpl;
      return { credential: secret.trim(), account: { name: await provider.account(http(provider.label, f ? { fetchImpl: f } : {}), secret.trim()) } };
    },
  };
}

/**
 * A service as a voice source, its key read as each call needs it (`key`: the feature's credential, as its part has
 * it), the service reached with `fetchImpl` (the part's `fetch`, to the hosts its credential declares).
 */
export function cloudVoices(provider: CloudProvider, o: { key: () => Promise<CloudKey | null>; fetchImpl?: typeof fetch }): VoiceSource {
  const lists = new Map<string, Listing>();
  /** The voices last listed, by key: given where the service is away. */
  const known = new Map<string, VoiceInfo[]>();
  const net = o.fetchImpl ? { fetchImpl: o.fetchImpl } : {};
  const need = async (): Promise<string> => {
    const key = (await o.key())?.secret.trim();
    if (!key) throw new VoiceServiceError(`${provider.label} needs your ${provider.key.label}. Add it in Settings › Components › Cloud voices.`, 409);
    return key;
  };
  return {
    id: provider.id,
    label: provider.label,
    description: provider.description,
    // What it says with is the service's own, and changes as the service does: what was said is kept as said.
    version: 'cloud',
    sendsTo: provider.label,
    privacy: provider.privacy,
    account: async () => (await o.key())?.account ?? null,
    async voices() {
      const key = (await o.key())?.secret.trim();
      if (!key) return [];
      const k = keyOf(key);
      let list = lists.get(k);
      if (!list || Date.now() >= list.until) {
        const made: Listing = { asked: Date.now(), until: Infinity, voices: provider.voices(http(provider.label, net), key) };
        made.voices.then((v) => {
          made.until = Date.now() + LIST_FOR_MS;
          known.set(k, v);
        }, () => {
          made.until = Date.now() + ASK_AGAIN_MS;
        });
        lists.set(k, (list = made));
      }
      try {
        return await waited(list.voices, list.asked + LIST_WAIT_MS - Date.now(), () => new VoiceServiceError(`${provider.label} has not answered yet.`, 504));
      } catch (e) {
        const last = known.get(k);
        if (last && away(e)) return last;
        throw e;
      }
    },
    say: (voice, text, opts) => saying(async (): Promise<SaidPassage> => {
      const key = await need();
      const h = http(provider.label, { ...net, ...(opts?.signal ? { signal: opts.signal } : {}) });
      const chunks = chunksOf(text, provider.maxChars);
      const parts: Pcm[] = [];
      const marks: Mark[] = [];
      let seconds = 0;
      for (const [i, c] of chunks.entries()) {
        const before = (i === 0 ? opts?.around?.before ?? '' : text.slice(0, c.from)).slice(-AROUND);
        const next = chunks[i + 1];
        const after = (next ? text.slice(next.from) : opts?.around?.after ?? '').slice(0, AROUND);
        const said = await provider.synthesize(h, { key, voice, text: c.text, before, after });
        const pcm = toPcm(said.audio);
        const duration = pcm.pcm.length / pcm.sampleRate;
        for (const m of marksFrom(c.text, said.timing, duration)) marks.push({ ...m, from: m.from + c.from, to: m.to + c.from, at: m.at + seconds });
        parts.push(pcm);
        seconds += duration;
      }
      const all = joinPcm(parts);
      return { sampleRate: all.sampleRate, pcm: all.pcm, marks };
    }),
  };
}
