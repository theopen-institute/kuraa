// The reader (0254): one document read aloud at a time, on this page. It asks a voice for one passage at a time,
// the next made ready while one is said; marks the sentence and the word being said in the editor; moves the
// reading to a word clicked; follows the reading down the page unless the person scrolls away. The document may
// be edited while it is read: what is marked moves with the edits, and the passages after are found again in the
// document as it is then.
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { SystemSpeech } from '@kuraa/feature-kit/client';
import { mapRuns, passages, sentences, speechText, toDoc, toSpeech, wordAt, type Span, type SpeechText } from './text.js';
import { browserSource, systemSource, type Saying, type Voice, type VoiceSource } from './voices.js';
import { prefs, setPrefs } from './prefs.js';

export type ReaderState = 'stopped' | 'starting' | 'playing' | 'paused';

export interface Shown {
  state: ReaderState;
  voice: Voice | null;
  voices: Voice[];
  speed: number;
  /** Whether the page follows the reading (false once the person has scrolled away). */
  following: boolean;
}

interface Marked {
  sentence: { from: number; to: number } | null;
  word: { from: number; to: number } | null;
}

const key = new PluginKey<DecorationSet>('read-aloud');

const QUALITY = { premium: 3, enhanced: 2, default: 1 } as const;

/** The voice for a language: the one chosen for it before, else the best that speaks it, else the best there is. */
export function pickVoice(voices: Voice[], language: string, chosen: Record<string, string>): Voice | null {
  const lang = language.toLowerCase();
  const base = lang.split('-')[0]!;
  const kept = chosen[base] ? voices.find((v) => v.id === chosen[base]) : undefined;
  if (kept) return kept;
  const score = (v: Voice) => {
    const l = v.language.toLowerCase();
    return (l === lang ? 20 : l.split('-')[0] === base ? 10 : 0) + QUALITY[v.quality];
  };
  return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/**
 * Where the cursor is: as the page shows it, while the editor has the focus (a click's cursor reaches the editor's
 * state a moment after the click, and a key pressed at once would read it from where it was), else the editor's.
 */
function cursor(view: EditorView): number {
  const sel = (view.root as Document).getSelection?.();
  if (view.hasFocus() && sel?.anchorNode && view.dom.contains(sel.anchorNode)) {
    try {
      const a = view.posAtDOM(sel.anchorNode, sel.anchorOffset);
      const b = sel.focusNode ? view.posAtDOM(sel.focusNode, sel.focusOffset) : a;
      return Math.min(a, b);
    } catch {
      // A place the editor does not count (a widget's): its own selection.
    }
  }
  return view.state.selection.from;
}

/** The element that scrolls the editor: its nearest ancestor that does, else the page. */
function scroller(el: HTMLElement): HTMLElement {
  for (let e: HTMLElement | null = el.parentElement; e; e = e.parentElement) {
    const y = getComputedStyle(e).overflowY;
    if ((y === 'auto' || y === 'scroll') && e.scrollHeight > e.clientHeight) return e;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

export class Reader {
  private source: VoiceSource | null = null;
  private voiceList: Voice[] | null = null;
  private view: EditorView | null = null;
  private st: SpeechText = { text: '', runs: [] };
  private said: Span[] = [];
  private parts: Span[] = [];
  private part = 0;
  /** The document changed since the speech text was made: made again before the reading moves on. */
  private dirty = false;
  /** Where the passage being said ends, in the document, kept through edits: where the reading goes on from. */
  private nextPos = 0;
  private saying: Saying | null = null;
  /** The word being said, in the speech text. */
  private word: Span | null = null;
  private shown: Shown = { state: 'stopped', voice: null, voices: [], speed: prefs().speed, following: true };
  private readonly listeners = new Set<(s: Shown) => void>();
  private unscroll: (() => void) | null = null;
  /** The document's language (its header's `lang`), else the browser's. */
  language: () => string = () => navigator.language || 'en';
  /** Said when a voice cannot read. */
  onError: (error: unknown) => void = (e) => console.error('[kuraa] read aloud:', e);
  /** Told when reading starts and stops. */
  onActive: (active: boolean) => void = () => undefined;

  /** The voices this page reads with: the system's, where the shell offers them, else the browser's. */
  use(speech: SystemSpeech | null): void {
    this.source = speech ? systemSource(speech) : browserSource();
    this.voiceList = null;
  }

  /** The editor plugin that marks what is said and moves the reading to a word clicked. */
  plugin(): Plugin {
    let mine: EditorView | null = null;
    return new Plugin<DecorationSet>({
      key,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, set, _old, state) => {
          if (tr.docChanged && mine && mine === this.view) this.mapThrough(tr.mapping);
          const m = tr.getMeta(key) as Marked | undefined;
          if (m) return marks(state, m);
          return set.map(tr.mapping, tr.doc);
        },
      },
      props: {
        decorations: (state) => key.getState(state),
        // A click while reading moves the reading there; the cursor goes there too, as with any click (0254).
        handleClick: (view, pos) => {
          if (view === this.view && this.shown.state !== 'stopped') this.moveTo(pos);
          return false;
        },
      },
      view: (v) => {
        mine = v;
        return {
          // The editor closing: nothing more is marked in it.
          destroy: () => {
            if (this.view === v) {
              this.view = null;
              this.stop();
            }
            mine = null;
          },
        };
      },
    });
  }

  state(): Shown {
    return this.shown;
  }

  /** The view being read, while one is. */
  reading(): EditorView | null {
    return this.shown.state === 'stopped' ? null : this.view;
  }

  onChange(fn: (s: Shown) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Read a document from a place in it (its start, where that is its end). */
  async start(view: EditorView, pos: number): Promise<void> {
    this.stop();
    if (!this.source) return;
    this.view = view;
    this.set({ state: 'starting', following: true });
    this.onActive(true);
    this.watchScrolling(view);
    this.rebuild();
    let at = toSpeech(this.st, pos);
    if (!this.st.text.slice(at).trim()) at = 0;
    const voices = await this.voices();
    if (this.view !== view || this.shown.state === 'stopped') return;
    const voice = this.shown.voice && voices.includes(this.shown.voice) ? this.shown.voice : pickVoice(voices, this.language(), prefs().voices);
    if (!voice) {
      this.onError(new Error('no voice'));
      this.stop();
      return;
    }
    this.set({ voice, voices });
    this.begin(this.wordStart(at));
  }

  /** Start reading where the cursor is, pause, or go on: what the key and the menu do. */
  toggle(view: EditorView): void {
    if (this.view === view && this.shown.state === 'playing') this.pause();
    else if (this.view === view && this.shown.state === 'paused') this.resume();
    else if (!(this.view === view && this.shown.state === 'starting')) void this.start(view, cursor(view));
  }

  pause(): void {
    if (this.shown.state !== 'playing' && this.shown.state !== 'starting') return;
    this.saying?.pause();
    this.set({ state: 'paused' });
  }

  resume(): void {
    if (this.shown.state !== 'paused') return;
    this.saying?.resume();
    this.set({ state: 'playing' });
  }

  stop(): void {
    this.saying?.stop();
    this.saying = null;
    this.unscroll?.();
    this.unscroll = null;
    const was = this.shown.state !== 'stopped';
    if (this.view && !this.view.isDestroyed) this.view.dispatch(this.view.state.tr.setMeta(key, { sentence: null, word: null }).setMeta('addToHistory', false));
    this.word = null;
    this.set({ state: 'stopped' });
    if (was) this.onActive(false);
  }

  setSpeed(speed: number): void {
    setPrefs({ speed });
    this.set({ speed });
    this.saying?.setRate(speed);
  }

  setVoice(voice: Voice): void {
    const base = this.language().toLowerCase().split('-')[0]!;
    setPrefs({ voices: { ...prefs().voices, [base]: voice.id } });
    this.set({ voice });
    if (this.shown.state === 'stopped') return;
    this.begin(this.here());
  }

  /** The sentence before the one being said (or this one's start, once past its first word), or the one after. */
  sentence(step: -1 | 1): void {
    if (this.shown.state === 'stopped') return;
    const at = this.here();
    const i = this.said.findIndex((s) => s.to > at);
    if (i < 0) return;
    const here = this.said[i]!;
    const target = step < 0 ? (at > here.from ? here : this.said[i - 1]) : this.said[i + 1];
    if (!target) {
      if (step > 0) this.stop();
      return;
    }
    this.jump(target.from);
  }

  /** Follow the reading again, after the person scrolled away. */
  follow(): void {
    this.set({ following: true });
    if (this.word && this.view) {
      const r = toDoc(this.st, this.word.from, this.word.to);
      if (r) this.scrollTo(r.from, true);
    }
  }

  /** The voices there are, asked once. */
  async voices(): Promise<Voice[]> {
    if (!this.source) return [];
    this.voiceList ??= await this.source.voices().catch(() => []);
    return this.voiceList;
  }

  /** A place clicked in the document being read: the reading goes there, from the word's start. */
  private moveTo(pos: number): void {
    if (this.dirty) this.rebuild();
    const at = this.wordStart(toSpeech(this.st, pos));
    this.set({ following: true });
    this.jump(at);
  }

  /** Go to a place in the speech: within the passage being said where its audio allows, else from there anew. */
  private jump(at: number): void {
    const p = this.parts[this.part];
    if (p && at >= p.from && at < p.to && this.saying?.seek(at - p.from)) {
      if (this.shown.state === 'paused') this.resume();
      return;
    }
    this.begin(at);
  }

  /** Where the reading is, in the speech text: made again first where the document changed. */
  private here(): number {
    if (!this.dirty) return this.word?.from ?? this.parts[this.part]?.from ?? 0;
    const pos = (this.word && toDoc(this.st, this.word.from, this.word.to)?.from) ?? this.nextPos;
    this.rebuild();
    this.word = null;
    return toSpeech(this.st, pos);
  }

  private wordStart(at: number): number {
    return wordAt(this.st.text, at, this.language())?.from ?? at;
  }

  /** The speech text made again from the document as it is. */
  private rebuild(): void {
    if (!this.view) return;
    this.st = speechText(this.view.state.doc);
    this.said = sentences(this.st.text, this.language());
    // The passages were of the text before: none is gone on with, or jumped within.
    this.parts = [];
    this.dirty = false;
  }

  private mapThrough(mapping: import('prosemirror-transform').Mapping): void {
    this.st = mapRuns(this.st, mapping);
    this.nextPos = mapping.map(this.nextPos, 1);
    this.dirty = true;
  }

  /** Read from a place in the speech text: the passages from there, the first said at once. */
  private begin(at: number): void {
    this.saying?.stop();
    this.saying = null;
    this.parts = passages(this.st.text, this.said, at);
    this.part = 0;
    if (this.shown.state === 'paused' || this.shown.state === 'stopped') this.set({ state: 'starting' });
    this.say(0);
  }

  private say(i: number): void {
    const p = this.parts[i];
    const voice = this.shown.voice;
    if (!p || !voice || !this.source) {
      this.stop();
      return;
    }
    this.part = i;
    this.nextPos = toDoc(this.st, p.from, p.to)?.to ?? this.nextPos;
    const text = this.st.text.slice(p.from, p.to);
    const saying: Saying = this.source.say(voice, text, 0, this.shown.speed, {
      word: (from, to) => {
        if (this.saying !== saying) return;
        if (this.shown.state === 'starting') this.set({ state: 'playing' });
        this.mark(p.from + from, p.from + to);
      },
      end: () => {
        if (this.saying !== saying) return;
        this.onward(i);
      },
      error: (e) => {
        if (this.saying !== saying) return;
        this.onError(e);
        this.stop();
      },
    });
    this.saying = saying;
    // The next passage made while this one is said: asked for after it, so that this one comes first.
    const next = this.parts[i + 1];
    if (next) this.source.prepare(voice, this.st.text.slice(next.from, next.to));
  }

  /** A passage said: the next, or, where the document changed, the passages found again from where it ended. */
  private onward(i: number): void {
    if (!this.dirty) {
      this.say(i + 1);
      return;
    }
    this.rebuild();
    const at = toSpeech(this.st, this.nextPos);
    if (!this.st.text.slice(at).trim()) {
      this.stop();
      return;
    }
    this.begin(at);
  }

  /** The word being said, and its sentence, marked in the editor. */
  private mark(from: number, to: number): void {
    const view = this.view;
    if (!view || view.isDestroyed) return;
    this.word = { from, to };
    const s = this.said.find((x) => x.to > from && x.from <= from);
    const sentence = s ? toDoc(this.st, s.from, s.to) : null;
    const word = toDoc(this.st, from, to);
    view.dispatch(view.state.tr.setMeta(key, { sentence, word } satisfies Marked).setMeta('addToHistory', false));
    if (word) this.scrollTo(word.from, false);
  }

  /** The word kept in sight, while the page follows the reading. */
  private scrollTo(pos: number, now: boolean): void {
    const view = this.view;
    if (!view || !this.shown.following) return;
    let at: { top: number; bottom: number };
    try {
      at = view.coordsAtPos(pos);
    } catch {
      return;
    }
    const el = scroller(view.dom);
    const box = el === document.scrollingElement ? { top: 0, bottom: window.innerHeight, height: window.innerHeight } : el.getBoundingClientRect();
    if (!now && at.top >= box.top + 40 && at.bottom <= box.bottom - 120) return;
    el.scrollBy({ top: at.top - (box.top + box.height * 0.35), behavior: now ? 'auto' : 'smooth' });
  }

  /** The person scrolling the page themselves: it stops following until they ask it to again. */
  private watchScrolling(view: EditorView): void {
    const el = scroller(view.dom);
    const away = () => {
      if (this.shown.following && this.shown.state !== 'stopped') this.set({ following: false });
    };
    const keys = (e: KeyboardEvent) => {
      if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key) && !view.hasFocus()) away();
    };
    el.addEventListener('wheel', away, { passive: true });
    el.addEventListener('touchmove', away, { passive: true });
    window.addEventListener('keydown', keys);
    this.unscroll = () => {
      el.removeEventListener('wheel', away);
      el.removeEventListener('touchmove', away);
      window.removeEventListener('keydown', keys);
    };
  }

  private set(change: Partial<Shown>): void {
    this.shown = { ...this.shown, ...change };
    for (const fn of [...this.listeners]) fn(this.shown);
  }
}

function marks(state: EditorState, m: Marked): DecorationSet {
  const size = state.doc.content.size;
  const ok = (r: { from: number; to: number } | null) => r && r.from >= 0 && r.to <= size && r.to > r.from;
  const decos: Decoration[] = [];
  if (ok(m.sentence)) decos.push(Decoration.inline(m.sentence!.from, m.sentence!.to, { class: 'read-aloud-sentence' }));
  if (ok(m.word)) decos.push(Decoration.inline(m.word!.from, m.word!.to, { class: 'read-aloud-word' }));
  return DecorationSet.create(state.doc, decos);
}

/** The page's one reader. */
export const reader = new Reader();
