// The voices a page can read with (0254), each said one passage at a time:
//
// - The system's, through the app's shell (the desktop app's, on a Mac): a passage rendered, its audio played here
//   with its marks, so that speed is the player's and a click jumps within it at once.
// - The browser's own (Web Speech), where there is no shell: spoken live, its words told as they come. In the
//   desktop app's WebKit it sees only the lesser voices (the spike), so it is used only where nothing better is.
// - The host's (step 2: Kokoro, on this computer), through the reader's host half: rendered there, played here as
//   the system's are; listed first.
import type { PageContext, SpokenPassage, SystemSpeech, SystemVoice } from '@kuraa-writer/page-kit';
import { SAY, VOICES } from './routes.js';

export interface Voice {
  /** `system:<id>` or `browser:<name>`: one id space for both. */
  id: string;
  name: string;
  /** BCP 47. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
  /** Where it comes from, where that is not the system ('Kokoro'). */
  from?: string;
  /** The other languages it speaks (a multilingual voice's). */
  languages?: string[];
  /**
   * Where it sends the text it reads (a cloud service), what that service says it does with it, and whether the
   * person has said yes to that for this workspace: never chosen for them, nor used, until they have.
   */
  sends?: { to: string; privacy: string | null; consented: boolean; source: string };
  /** What it needs before it can say anything ('a paid plan'): listed with it, never chosen for the person. */
  needs?: string;
}

/** The text around a passage, for a voice that keeps its tone across passages. */
export interface Around {
  before: string;
  after: string;
}

/** Told as a passage is said: the word being said (a range of the passage given), and when it is done. */
export interface Listener {
  word(from: number, to: number): void;
  end(): void;
  error(error: unknown): void;
}

/** A passage being said. */
export interface Saying {
  pause(): void;
  resume(): void;
  stop(): void;
  setRate(rate: number): void;
  /** Go to a place in the passage at once, where it can (rendered audio); false where it must be said again. */
  seek(at: number): boolean;
}

/** How a passage is said with one source's voices. */
export interface VoiceSource {
  voices(): Promise<Voice[]>;
  /** Get a passage ready ahead (rendered), so that saying it starts at once. */
  prepare(voice: Voice, text: string, around?: Around): void;
  /** Say `text` from its character `from`, at `rate`. */
  say(voice: Voice, text: string, from: number, rate: number, listener: Listener, around?: Around): Saying;
}

/** Voices that give a passage whole: the shell's (SystemSpeech), or the host's, which take the text around it too. */
export interface RenderedSpeech {
  voices(): Promise<(SystemVoice & { from?: string; sends?: Voice['sends']; languages?: string[]; needs?: string })[]>;
  speak(voice: string, text: string, around?: Around): Promise<SpokenPassage>;
}

// ——— The system's, rendered ———

interface Clip {
  url: string;
  marks: SpokenPassage['marks'];
}

/** A WAV file of the shell's 16-bit mono PCM, as a page's audio can play it. */
function wav(passage: SpokenPassage): Blob {
  const bin = atob(passage.audio);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  head.setUint32(4, 36 + data.length, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, passage.sampleRate, true);
  head.setUint32(28, passage.sampleRate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  text(36, 'data');
  head.setUint32(40, data.length, true);
  return new Blob([head.buffer, data], { type: 'audio/wav' });
}

/** Passages rendered, kept a while by voice and text, so that a passage said again (a step back) costs nothing. */
const KEEP = 12;

/** The system's voices, rendered by the shell. */
export const systemSource = (speech: SystemSpeech): VoiceSource => renderedSource('system', speech);

/**
 * Voices that give a passage's audio and marks whole (the system's through the shell, the host's), played here:
 * each voice's id `<prefix>:<its own>`.
 */
export function renderedSource(prefix: string, speech: RenderedSpeech): VoiceSource {
  const clips = new Map<string, Promise<Clip>>();
  const clip = (voice: Voice, text: string, around?: Around): Promise<Clip> => {
    const key = `${voice.id}\n${text}`;
    let c = clips.get(key);
    if (c) {
      clips.delete(key);
      clips.set(key, c);
      return c;
    }
    c = speech.speak(voice.id.slice(prefix.length + 1), text, around).then((p) => ({ url: URL.createObjectURL(wav(p)), marks: p.marks.filter((m) => m.kind === 'word') }));
    c.catch(() => clips.delete(key));
    clips.set(key, c);
    while (clips.size > KEEP) {
      const [oldest, old] = clips.entries().next().value as [string, Promise<Clip>];
      clips.delete(oldest);
      void old.then((o) => URL.revokeObjectURL(o.url), () => undefined);
    }
    return c;
  };
  return {
    voices: async () => (await speech.voices()).map((v) => ({ id: `${prefix}:${v.id}`, name: v.name, language: v.language, quality: v.quality, ...(v.from ? { from: v.from } : {}), ...(v.sends ? { sends: v.sends } : {}), ...(v.languages ? { languages: v.languages } : {}), ...(v.needs ? { needs: v.needs } : {}) })),
    prepare: (voice, text, around) => void clip(voice, text, around).catch(() => undefined),
    say(voice, text, from, rate, listener, around) {
      const audio = new Audio();
      audio.preservesPitch = true;
      let stopped = false;
      let frame = 0;
      let marks: Clip['marks'] = [];
      let said = -1;
      /** The word the audio's clock has reached, told once. */
      const reached = () => {
        if (stopped) return;
        const t = audio.currentTime;
        let i = said;
        while (i + 1 < marks.length && marks[i + 1]!.at <= t) i++;
        if (i !== said && i >= 0) {
          said = i;
          listener.word(marks[i]!.from, marks[i]!.to);
        }
      };
      // Each frame, and as the audio says its time (a few times a second): frames slow to a stop where the window is
      // covered, while its audio goes on.
      const tick = () => {
        reached();
        if (!stopped) frame = requestAnimationFrame(tick);
      };

      const seekTo = (at: number): void => {
        const i = marks.findIndex((m) => m.to > at);
        const mark = i >= 0 ? marks[i]! : null;
        said = i - 1;
        audio.currentTime = mark ? mark.at : 0;
      };
      // A clip that cannot be played (a page whose policy forbids it, a format it lacks): said, never waited on.
      audio.addEventListener('error', () => {
        if (stopped || !audio.src) return;
        stopped = true;
        cancelAnimationFrame(frame);
        listener.error(new Error(audio.error?.message || 'the audio could not be played'));
      });
      audio.addEventListener('ended', () => {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(frame);
        listener.end();
      });
      void clip(voice, text, around).then(
        (c) => {
          if (stopped) return;
          marks = c.marks;
          audio.src = c.url;
          audio.playbackRate = rate;
          audio.addEventListener('loadedmetadata', () => {
            if (from > 0) seekTo(from);
            audio.playbackRate = rate;
            audio.play().then(
              () => {
                frame = requestAnimationFrame(tick);
                audio.addEventListener('timeupdate', reached);
              },
              (e: unknown) => !stopped && listener.error(e),
            );
          }, { once: true });
        },
        (e: unknown) => !stopped && listener.error(e),
      );
      return {
        pause: () => audio.pause(),
        resume: () => void audio.play().catch(() => undefined),
        stop: () => {
          stopped = true;
          cancelAnimationFrame(frame);
          audio.pause();
          audio.removeAttribute('src');
        },
        setRate: (r) => (audio.playbackRate = r),
        seek: (at) => {
          if (!marks.length) return false;
          seekTo(at);
          return true;
        },
      };
    },
  };
}

// ——— The browser's, spoken live ———

const synth = (): SpeechSynthesis | null => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

/** The browser's voices, once it has them (some give none until they have loaded). */
function browserVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = s.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(s.getVoices());
    s.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

export function browserSource(): VoiceSource | null {
  if (!synth()) return null;
  return {
    voices: async () => (await browserVoices()).map((v) => ({ id: `browser:${v.voiceURI}`, name: v.name, language: v.lang, quality: 'default' })),
    prepare: () => undefined,
    say(voice, text, from, rate, listener) {
      const s = synth()!;
      let stopped = false;
      /** Where the utterance being said starts, and the last word it said. */
      let at = from;
      let lastWord = from;
      let current: SpeechSynthesisUtterance | null = null;
      const start = (offset: number, r: number) => {
        at = offset;
        const u = new SpeechSynthesisUtterance(text.slice(offset));
        void browserVoices().then((vs) => {
          if (stopped || current !== u) return;
          const v = vs.find((x) => `browser:${x.voiceURI}` === voice.id);
          try {
            // A voice the browser no longer knows as one of its own: said in its language with its default.
            if (v) u.voice = v;
          } catch {
            // Said with the default voice for its language.
          }
          u.lang = voice.language;
          u.rate = r;
          try {
            s.speak(u);
          } catch (e) {
            stopped = true;
            listener.error(e);
          }
        });
        u.onboundary = (e) => {
          if (stopped || current !== u || e.name !== 'word') return;
          const begin = offset + e.charIndex;
          const length = e.charLength || (/^\S+/.exec(text.slice(begin))?.[0].length ?? 0);
          lastWord = begin;
          listener.word(begin, begin + length);
        };
        u.onend = () => {
          if (stopped || current !== u) return;
          stopped = true;
          listener.end();
        };
        u.onerror = (e) => {
          if (stopped || current !== u || e.error === 'interrupted' || e.error === 'canceled') return;
          stopped = true;
          listener.error(new Error(e.error));
        };
        current = u;
      };
      s.cancel();
      start(from, rate);
      return {
        pause: () => s.pause(),
        resume: () => s.resume(),
        stop: () => {
          stopped = true;
          current = null;
          s.cancel();
        },
        // Its rate is set as an utterance starts: said again from the word it was at.
        setRate: (r) => {
          if (stopped) return;
          s.cancel();
          start(Math.max(at, lastWord), r);
        },
        seek: () => false,
      };
    },
  };
}

// ——— Several at once ———

/** Sources side by side, each voice said by the one whose prefix its id has; the first's voices listed first. */
export function mixedSource(parts: { prefix: string; source: VoiceSource }[]): VoiceSource {
  const of = (voice: Voice) => parts.find((p) => voice.id.startsWith(`${p.prefix}:`))?.source ?? parts[parts.length - 1]!.source;
  return {
    voices: async () => (await Promise.all(parts.map((p) => p.source.voices().catch(() => [] as Voice[])))).flat(),
    prepare: (voice, text, around) => of(voice).prepare(voice, text, around),
    say: (voice, text, from, rate, listener, around) => of(voice).say(voice, text, from, rate, listener, around),
  };
}

// ——— The host's (0254: Kokoro, on this computer) ———

/** A voice source of the person's, as the reader shows it (the contract's VoiceSourceState). */
export interface HostVoiceSource {
  id: string;
  label: string;
  description: string;
  sendsTo?: string;
  /** What the service says it does with what it is sent; whether the person said yes to it for this workspace. */
  privacy?: string;
  consented?: boolean;
  /** For one that needs your key: whose account it reaches, or null where none is entered. */
  account?: { name: string } | null;
  /** The languages its voices speak (BCP 47). */
  languages: string[];
  ready: boolean;
  unusable: string | null;
  download: { bytes: number; state: 'absent' | 'downloading' | 'ready' | 'removing'; progress?: string; error?: string } | null;
  /** A choice it offers for this device (Kokoro's model, 0881), as it stands. */
  choice?: { label: string; options: { id: string; label: string; about: string }[]; chosen: string };
}

/** How the page asks the reader's host half: its feature's routes (./routes.ts), as `ctx.route`. */
export type HostRequest = PageContext['route'];

/** What the host's voices are, as it says: its sources as they stand, and the voices ready. */
export async function hostVoices(request: HostRequest): Promise<{ sources: HostVoiceSource[]; voices: (SystemVoice & { source: string; languages?: string[]; needs?: string })[] }> {
  return request(VOICES);
}

/** The host's voices, as the shell's are: each `<source>:<voice>`, said whole by the host and played here. */
export function hostSpeech(request: HostRequest): RenderedSpeech {
  return {
    voices: async () => {
      const { sources, voices } = await hostVoices(request);
      const by = new Map(sources.map((s) => [s.id, s]));
      return voices.map((v) => {
        const s = by.get(v.source);
        return {
          id: `${v.source}:${v.id}`,
          name: v.name,
          language: v.language,
          quality: v.quality,
          from: s?.label ?? v.source,
          ...(s?.sendsTo ? { sends: { to: s.sendsTo, privacy: s.privacy ?? null, consented: !!s.consented, source: s.id } } : {}),
          ...(v.languages ? { languages: v.languages } : {}),
          ...(v.needs ? { needs: v.needs } : {}),
        };
      });
    },
    speak: async (voice, text, around) => {
      const i = voice.indexOf(':');
      return request(SAY, { body: { source: voice.slice(0, i), voice: voice.slice(i + 1), text, ...(around ?? {}) } });
    },
  };
}

// ——— As the player lists them ———

/** Voices of one provider, as the player lists them under its name. */
export interface VoiceGroup {
  /** The provider: a host source's label ('Kokoro', a cloud service), else the system's or the browser's. */
  provider: string;
  voices: Voice[];
}

const base = (language: string) => language.toLowerCase().split('-')[0]!;

/**
 * The voices grouped by provider, as the player's list shows them: the groups that speak the document's language
 * first, else in the order their voices come (the host's first); within each, the language's voices first, then by
 * language and name. `own` names the system's and the browser's, which carry no provider of their own.
 */
export function voiceGroups(voices: Voice[], language: string, own: { system: string; browser: string }): VoiceGroup[] {
  const here = base(language);
  const same = (v: Voice) => base(v.language) === here;
  const groups = new Map<string, Voice[]>();
  for (const v of voices) {
    const provider = v.from ?? (v.id.startsWith('browser:') ? own.browser : own.system);
    let g = groups.get(provider);
    if (!g) groups.set(provider, (g = []));
    g.push(v);
  }
  const order = (a: Voice, b: Voice) => Number(same(b)) - Number(same(a)) || a.language.localeCompare(b.language) || a.name.localeCompare(b.name);
  return [...groups]
    .map(([provider, vs]) => ({ provider, voices: vs.sort(order) }))
    .sort((a, b) => Number(b.voices.some(same)) - Number(a.voices.some(same)));
}
