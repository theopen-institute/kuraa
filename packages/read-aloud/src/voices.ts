// The voices a page can read with (0254), each said one passage at a time:
//
// - The system's, through the app's shell (the desktop app's, on a Mac): a passage rendered, its audio played here
//   with its marks, so that speed is the player's and a click jumps within it at once.
// - The browser's own (Web Speech), where there is no shell: spoken live, its words told as they come. In the
//   desktop app's WebKit it sees only the lesser voices (the spike), so it is used only where nothing better is.
import type { SpokenPassage, SystemSpeech } from '@kuraa/feature-kit/client';

export interface Voice {
  /** `system:<id>` or `browser:<name>`: one id space for both. */
  id: string;
  name: string;
  /** BCP 47. */
  language: string;
  quality: 'default' | 'enhanced' | 'premium';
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
  prepare(voice: Voice, text: string): void;
  /** Say `text` from its character `from`, at `rate`. */
  say(voice: Voice, text: string, from: number, rate: number, listener: Listener): Saying;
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

export function systemSource(speech: SystemSpeech): VoiceSource {
  const clips = new Map<string, Promise<Clip>>();
  const clip = (voice: Voice, text: string): Promise<Clip> => {
    const key = `${voice.id}\n${text}`;
    let c = clips.get(key);
    if (c) {
      clips.delete(key);
      clips.set(key, c);
      return c;
    }
    c = speech.speak(voice.id.slice('system:'.length), text).then((p) => ({ url: URL.createObjectURL(wav(p)), marks: p.marks.filter((m) => m.kind === 'word') }));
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
    voices: async () => (await speech.voices()).map((v) => ({ id: `system:${v.id}`, name: v.name, language: v.language, quality: v.quality })),
    prepare: (voice, text) => void clip(voice, text).catch(() => undefined),
    say(voice, text, from, rate, listener) {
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
      void clip(voice, text).then(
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
