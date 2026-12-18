// The reader (0254): one thing read aloud at a time, on this page: a document in the editor, or a file shown as it
// is (a PDF). It asks a voice for one passage at a time, the next made ready while one is said; marks the sentence
// and the word being said; follows the reading unless the person scrolls away. A document may be edited while it is
// read: what is marked moves with the edits, and the passages after are found again in the document as it is then.
// The cursor and the reading are apart (0692): a click puts the cursor only, and the person writes where it is while
// the reading goes on; the reading is moved by ⌥-click, or to the cursor by Read from the cursor (the player) or Read
// from here (beside a selection). A file shown as it is (a PDF), not written in, has the reading moved by a click.
//
// Where the app has a player of its own (0695: a Mac's, an iPhone's), a reading with the system's voices or the host's
// is handed to it whole: every passage's text at once, so that it reads on in the background (the page suspended on a
// phone, or not seen); it renders the system's voices itself, and asks the page for the host's as it wants them. The
// page follows what it tells: the passage begun, the word said, paused from the lock screen, its end.
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import type { Mapping } from 'prosemirror-transform';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import type { FilePlaces, SpeechPlayer, SpeechReadingEvent, SpokenPassage, SystemSpeech } from '@kuraa-writer/page-kit';
import { mapRuns, passages, sentences, speechText, toDoc, toSpeech, wordAt, type Span, type SpeechText, type SpokenType } from './text.js';
import { browserSource, hostSpeech, hostVoices, mixedSource, renderedSource, systemSource, type Around, type HostRequest, type HostVoiceSource, type Saying, type Voice, type VoiceSource } from './voices.js';
import { prefs, setPrefs } from './prefs.js';
import { base, listedVoices, RULES, speaksAny, yourLanguages, type VoiceListing } from './listing.js';
import { CHOOSE, CONSENT, FETCH, SAY } from './routes.js';

export type ReaderState = 'stopped' | 'starting' | 'playing' | 'paused';

export interface Shown {
  state: ReaderState;
  voice: Voice | null;
  voices: Voice[];
  speed: number;
  /** Whether the page follows the reading (false once the person has scrolled away, or written or put the cursor away from it). */
  following: boolean;
  /**
   * The person put the cursor outside the sentence being said, while it is read (0692): the player offers to read
   * from it. False again once the reading is moved, or reaches the cursor.
   */
  away: boolean;
  /** The host's voice sources, as they stand (0254: Kokoro, which may be fetched first). */
  host: HostVoiceSource[];
  /** A voice the person chose that would send the text away: asked about before it is used. */
  asking: Voice | null;
  /** Which voices are listed (0721): read aloud's setting for the person. */
  listing: VoiceListing;
  /** Every voice listed, for now (the player's More voices…, until it closes). */
  everyVoice: boolean;
  /** Why the voice could not read, the player left open to choose another (0785): until it reads again, or closes. */
  failed: string | null;
}

/** A stretch of what is read, in its own places (a document's positions, a file's text offsets). */
type Range = { from: number; to: number };

/**
 * What is read: a document in the editor, or a file shown as it is. Its places are its own (a document's positions,
 * a file's offsets in its text); its speech text maps to them.
 */
export interface Surface {
  /** What is said, from it as it is now. */
  speech(): SpeechText | Promise<SpeechText>;
  /** Where reading starts: its cursor, or the start of the passage selected. */
  start(): number;
  /** The sentence and the word being said, marked (null: nothing marked). */
  mark(sentence: Range | null, word: Range | null): void;
  /** A place kept in sight while the page follows the reading: at once (`now`), or only where it is out of sight. */
  follow(at: number, now: boolean): void;
  /** What scrolls it: where the person scrolling it themselves is noticed. */
  scroller(): HTMLElement | null;
  /** Its language (a document's header's `lang`), where it says. */
  language?(): string | null;
}

/** The sentence and the word being said in an editor: its document's places, moved with every edit. */
type Marked = { sentence: Range | null; word: Range | null };
const NONE: Marked = { sentence: null, word: null };
const key = new PluginKey<Marked>('read-aloud');

const QUALITY = { premium: 3, enhanced: 2, default: 1 } as const;
/** How much of the text around a passage a voice is told. */
const AROUND = 400;
/** The host's passages given to the app's player, kept a while by voice and text: a reading begun again after an edit asks for them again. */
const KEEP_GIVEN = 8;
/** Each reading handed to the app's player, numbered on this page. */
let readings = 0;

/** Whether a voice may be used here without asking: one that sends the text away, only once the person said yes. */
export const mayUse = (v: Voice): boolean => !v.sends || v.sends.consented;

/**
 * The voice for a language: the one chosen for it before, else the best that speaks it (as its own language, else
 * as one of the others it speaks), else the best there is. Never one that would send the text away unasked, nor one
 * its account cannot use now (a library voice on a free plan), even where it was chosen before.
 */
export function pickVoice(voices: Voice[], language: string, chosen: Record<string, string>): Voice | null {
  const lang = language.toLowerCase();
  const base = lang.split('-')[0]!;
  const usable = voices.filter((v) => mayUse(v) && !v.needs);
  const kept = chosen[base] ? usable.find((v) => v.id === chosen[base]) : undefined;
  if (kept) return kept;
  const score = (v: Voice) => {
    const l = v.language.toLowerCase();
    const also = v.languages?.some((x) => x.toLowerCase().split('-')[0] === base);
    return (l === lang ? 20 : l.split('-')[0] === base ? 10 : also ? 8 : 0) + QUALITY[v.quality];
  };
  return [...usable].sort((a, b) => score(b) - score(a))[0] ?? null;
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

/** The element that scrolls an element: its nearest ancestor that does, else the page. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let e: HTMLElement | null = el.parentElement; e; e = e.parentElement) {
    const y = getComputedStyle(e).overflowY;
    if ((y === 'auto' || y === 'scroll') && e.scrollHeight > e.clientHeight) return e;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** A document in the editor, as the reader reads it. */
class EditorSurface implements Surface {
  constructor(readonly view: EditorView, private readonly type: SpokenType | undefined) {}

  speech(): SpeechText {
    return speechText(this.view.state.doc, this.type);
  }

  start(): number {
    return cursor(this.view);
  }

  mark(sentence: Range | null, word: Range | null): void {
    if (this.view.isDestroyed) return;
    this.view.dispatch(this.view.state.tr.setMeta(key, { sentence, word }).setMeta('addToHistory', false));
  }

  follow(pos: number, now: boolean): void {
    let at: { top: number; bottom: number };
    try {
      at = this.view.coordsAtPos(pos);
    } catch {
      return;
    }
    const el = scrollerOf(this.view.dom);
    const box = el === document.scrollingElement ? { top: 0, bottom: window.innerHeight, height: window.innerHeight } : el.getBoundingClientRect();
    if (!now && at.top >= box.top + 40 && at.bottom <= box.bottom - 120) return;
    el.scrollBy({ top: at.top - (box.top + box.height * 0.35), behavior: now ? 'auto' : 'smooth' });
  }

  scroller(): HTMLElement {
    return scrollerOf(this.view.dom);
  }
}

/** The layer a reading's marks are over a file in: the feature's own. */
const LAYER = 'read-aloud';
/** Marks over a file: the sentence pale, the word in it stronger, as the editor's are (style.css). */
const SENTENCE = '#cfe0ff';
const WORD = '#7fa8f5';

/** A file shown as it is (a PDF), as the reader reads it: through the places its view offers (0202). */
export class FileSurface implements Surface {
  constructor(
    readonly places: FilePlaces,
    private readonly over: HTMLElement,
  ) {}

  async speech(): Promise<SpeechText> {
    if (!this.places.speech) throw new Error('This file cannot be read aloud here.');
    return this.places.speech();
  }

  start(): number {
    return this.places.selection()?.from ?? 0;
  }

  mark(sentence: Range | null, word: Range | null): void {
    const ms = [];
    if (sentence) ms.push({ id: 'sentence', ...sentence, color: SENTENCE });
    if (word) ms.push({ id: 'word', ...word, color: WORD });
    this.places.mark(LAYER, ms);
  }

  follow(at: number, now: boolean): void {
    const r = this.places.markRect?.(LAYER, 'word');
    const box = this.over.getBoundingClientRect();
    if (!now && r && r.top >= box.top + 40 && r.bottom <= box.bottom - 80) return;
    void this.places.reveal(at);
  }

  scroller(): HTMLElement | null {
    return this.over.parentElement;
  }
}

export class Reader {
  private source: VoiceSource | null = null;
  private voiceList: Voice[] | null = null;
  private surface: Surface | null = null;
  /** The surfaces of the editors open, by their view: one each, so that a reading is known by where it is. */
  private readonly editors = new WeakMap<EditorView, EditorSurface>();
  /** The type of each editor's document, as its plugin was made for it: what its nodes mean (0428 §3). */
  private readonly types = new WeakMap<EditorView, SpokenType>();
  /** The last file shown that could be read: what the player's ▶ reads where no document is open. */
  private lastFile: FileSurface | null = null;
  private st: SpeechText = { text: '', runs: [] };
  private said: Span[] = [];
  private parts: Span[] = [];
  private part = 0;
  /** The document changed since the speech text was made: made again before the reading moves on. */
  private dirty = false;
  /** Where the passage being said ends, in its own places, kept through edits: where the reading goes on from. */
  private nextPos = 0;
  private saying: Saying | null = null;
  /** The word being said, in the speech text. */
  private word: Span | null = null;
  /** Each start a number: a start that waited (for voices, for a file's text) and was overtaken goes no further. */
  private starts = 0;
  /** The sentence being said, in the document being read (an editor's): mapped through its edits. */
  private sentenceAt: Range | null = null;
  /** When the person last clicked, touched or typed in the document read: the selection then moved is theirs (0692). */
  private actedAt = 0;
  private shown: Shown = { state: 'stopped', voice: null, voices: [], speed: prefs().speed, following: true, away: false, host: [], asking: null, listing: RULES, everyVoice: false, failed: null };
  /** How the host's voices are asked for (the reader's host half), where there is a host. */
  private host: HostRequest | null = null;
  /** The app's own player (0695), where it has one. */
  private player: SpeechPlayer | null = null;
  /** How to stop hearing it. */
  private unhear: (() => void) | null = null;
  /** The reading handed to it, while one is: its id. */
  private native: string | null = null;
  /** The host's passages given to it, by voice and text. */
  private readonly given = new Map<string, Promise<SpokenPassage>>();
  /** A source's fetch being followed, by its id. */
  private readonly fetching = new Set<string>();
  private readonly listeners = new Set<(s: Shown) => void>();
  private unscroll: (() => void) | null = null;
  /** Whether the player is open: from a start until it is stopped (left open, stopped, where a voice failed). */
  private open = false;
  /** The page's language, where what is read says none: the browser's. */
  language: () => string = () => navigator.language || 'en';
  /** Said when a voice cannot read. */
  onError: (error: unknown) => void = (e) => console.error('[kuraa] read aloud:', e);
  /** Told when reading starts and stops. */
  onActive: (active: boolean) => void = () => undefined;
  /** What the lock screen calls what is read (the app's player): the document's title. */
  title: () => string = () => document.title;

  /**
   * The voices this page reads with: the host's (Kokoro, once fetched), listed first; and the system's, where the
   * shell offers them, else the browser's. And the app's own player, where it has one (0695).
   */
  use(speech: SystemSpeech | null, host: HostRequest | null = null): void {
    const own = speech ? systemSource(speech) : browserSource();
    this.host = host;
    this.unhear?.();
    // Only in a page (not where its module is merely loaded, without one).
    this.player = typeof document === 'undefined' ? null : (speech?.player ?? null);
    const player = this.player;
    if (player) {
      const off = player.onReading((e) => this.heard(e));
      // Not seen (the app in the background, the window hidden): no word told, none marked.
      const seen = () => this.native && player.quiet(this.native, document.visibilityState === 'hidden');
      document.addEventListener('visibilitychange', seen);
      this.unhear = () => {
        off();
        document.removeEventListener('visibilitychange', seen);
      };
    }
    const parts = [...(host ? [{ prefix: 'host', source: renderedSource('host', hostSpeech(host)) }] : []), ...(own ? [{ prefix: speech ? 'system' : 'browser', source: own }] : [])];
    this.source = parts.length ? mixedSource(parts) : null;
    this.voiceList = null;
    void this.refreshHost();
  }

  /** The host's voice sources, asked again: the player says whether one can be fetched, and how far it has come. */
  async refreshHost(): Promise<HostVoiceSource[]> {
    if (!this.host) return [];
    const { sources } = await hostVoices(this.host).catch(() => ({ sources: [] as HostVoiceSource[] }));
    this.set({ host: sources });
    return sources;
  }

  /**
   * Fetch what a host's voice source needs (Kokoro's model), following it to its end: then its voices are listed,
   * and its best for the language read is the voice.
   */
  async fetchVoices(id: string): Promise<void> {
    if (!this.host || this.fetching.has(id)) return;
    this.fetching.add(id);
    try {
      await this.host(FETCH, { body: { source: id } });
      if (!(await this.followed(id))) return;
      this.voiceList = null;
      const voices = await this.voices();
      const best = pickVoice(this.listed(voices).filter((v) => v.id.startsWith(`host:${id}:`)), this.lang(), {});
      this.set({ voices });
      if (best && best.language.toLowerCase().split('-')[0] === this.lang().toLowerCase().split('-')[0]) this.setVoice(best);
    } catch (e) {
      this.onError(e);
    } finally {
      this.fetching.delete(id);
    }
  }

  /** A host source's download followed to its end (its error said): whether its voices are ready then. */
  private async followed(id: string): Promise<boolean> {
    for (;;) {
      const s = (await this.refreshHost()).find((x) => x.id === id);
      if (!s || s.download?.state !== 'downloading') {
        if (s?.download?.error) this.onError(new Error(s.download.error));
        return !!s?.ready;
      }
      await new Promise((r) => setTimeout(r, 700));
    }
  }

  /**
   * Choose a host source's option (Kokoro's model, 0881): the host keeps it for this device and fetches what it needs,
   * followed here to its end; then the voices are read again (the source's version has changed).
   */
  async choose(id: string, option: string): Promise<void> {
    if (!this.host) return;
    try {
      await this.host(CHOOSE, { body: { source: id, option } });
      await this.followed(id);
      await this.voices(true);
    } catch (e) {
      this.onError(e);
    }
  }

  /** The editor plugin that marks what is said and moves the reading to a word ⌥-clicked, for a document of `type`. */
  plugin(type: SpokenType): Plugin {
    let mine: EditorSurface | null = null;
    return new Plugin<Marked>({
      key,
      state: {
        init: () => NONE,
        apply: (tr, marked, _old, state) => {
          if (tr.docChanged && mine && mine === this.surface) this.mapThrough(tr.mapping);
          const m = tr.getMeta(key) as Marked | undefined;
          if (m) return fit(state, m);
          if (!tr.docChanged || marked === NONE) return marked;
          return fit(state, { sentence: mapRange(marked.sentence, tr.mapping), word: mapRange(marked.word, tr.mapping) });
        },
      },
      props: {
        // Where the page cannot paint them (no CSS highlights), the marks are the text's own, in spans: they may
        // move its line breaks there (0790).
        decorations: (state) => (painted() ? null : decorations(state, key.getState(state) ?? NONE)),
        handleDOMEvents: {
          // A click is the cursor's only (0692), as when nothing is read. ⌥-click while reading moves the reading to
          // the word, and the cursor stays where it was (the editor keeps the focus): the person writes on there.
          mousedown: (view, e) => {
            const reading = mine?.view === view && this.surface === mine && this.shown.state !== 'stopped';
            if (!reading) return false;
            if (!e.altKey || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) {
              this.actedAt = Date.now();
              return false;
            }
            const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
            if (!at) return false;
            e.preventDefault();
            this.moveTo(at.pos);
            return true;
          },
          // Typing on a phone's keyboard, or composing (no key told for each letter there).
          beforeinput: () => {
            this.actedAt = Date.now();
            return false;
          },
        },
        handleKeyDown: () => {
          this.actedAt = Date.now();
          return false;
        },
      },
      view: (v) => {
        this.types.set(v, type);
        mine = this.editorSurface(v);
        return {
          // The cursor put, or the text written, by the person while this is read: away from the sentence being said,
          // the page stops following the reading, and the player offers to read from the cursor (0692).
          update: (view, prev) => {
            paint(view, key.getState(view.state) ?? NONE, key.getState(prev) ?? NONE);
            if (!mine || this.surface !== mine || this.shown.state === 'stopped') return;
            if (Date.now() - this.actedAt > 1000) return;
            if (prev.doc === view.state.doc && prev.selection.eq(view.state.selection)) return;
            this.placed(view.state.selection.from);
          },
          // The editor closing: nothing more is marked in it.
          destroy: () => {
            unpaint(v);
            if (this.surface === mine) {
              this.surface = null;
              this.stop();
            }
            mine = null;
          },
        };
      },
    });
  }

  /** The surface of an editor's document. */
  editorSurface(view: EditorView): EditorSurface {
    let s = this.editors.get(view);
    if (!s) this.editors.set(view, (s = new EditorSurface(view, this.types.get(view))));
    return s;
  }

  /**
   * A file shown that can be read (its view offers what of it is said): a click on its text moves the reading while
   * it is read. Returns how to forget it, as it is closed.
   */
  fileShown(file: FileSurface): () => void {
    this.lastFile = file;
    const unpoint = file.places.onPoint?.((offset) => {
      if (this.surface === file && this.shown.state !== 'stopped') this.moveTo(offset);
    });
    return () => {
      unpoint?.();
      if (this.lastFile === file) this.lastFile = null;
      if (this.surface === file) {
        this.surface = null;
        this.stop();
      }
    };
  }

  state(): Shown {
    return this.shown;
  }

  /** What is being read, while something is. */
  reading(): Surface | null {
    return this.shown.state === 'stopped' ? null : this.surface;
  }

  /** The last file shown that can be read, where one is open. */
  lastFileShown(): FileSurface | null {
    return this.lastFile;
  }

  onChange(fn: (s: Shown) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Read from a place in it (its start, where nothing is said after that place). */
  async start(surface: Surface, at: number): Promise<void> {
    if (!this.source) {
      this.stop();
      return;
    }
    // The player, where it is open, stays so: it is not closed to be opened again.
    this.reset();
    const mine = ++this.starts;
    this.surface = surface;
    this.set({ state: 'starting', following: true, away: false, failed: null });
    if (!this.open) {
      this.open = true;
      this.onActive(true);
    }
    this.watchScrolling(surface);
    try {
      await this.rebuild();
    } catch (e) {
      if (mine !== this.starts) return;
      this.onError(e);
      this.stop();
      return;
    }
    if (mine !== this.starts) return;
    let from = toSpeech(this.st, at);
    if (!this.st.text.slice(from).trim()) from = 0;
    const voices = await this.voices();
    if (mine !== this.starts || this.shown.state === 'stopped') return;
    const current = this.shown.voice;
    const voice = current && voices.includes(current) && !this.shown.listing.hidden.includes(current.id) ? current : pickVoice(this.pool(voices), this.lang(), prefs().voices);
    if (!voice) {
      this.onError(new Error('no voice'));
      this.stop();
      return;
    }
    this.set({ voice, voices });
    this.begin(this.wordStart(from));
  }

  /** Start reading where its cursor is, pause, or go on: what the key, the menu and the player's ▶ do. */
  toggle(surface: Surface): void {
    if (this.surface === surface && this.shown.state === 'playing') this.pause();
    else if (this.surface === surface && this.shown.state === 'paused') this.resume();
    else if (!(this.surface === surface && this.shown.state === 'starting')) void this.start(surface, surface.start());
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

  /** Nothing read any more, and the player closed. */
  stop(): void {
    this.reset();
    if (!this.open) return;
    this.open = false;
    this.onActive(false);
  }

  /** Nothing read any more, the player left as it is. */
  private reset(): void {
    this.unscroll?.();
    this.unscroll = null;
    this.halt();
    this.set({ everyVoice: false, failed: null });
  }

  /** Nothing said any more: the reading stopped where it was, the page still followed, the player left as it is. */
  private halt(): void {
    this.starts++;
    this.saying?.stop();
    this.saying = null;
    this.native = null;
    if (this.shown.state !== 'stopped') this.surface?.mark(null, null);
    this.word = null;
    this.sentenceAt = null;
    this.set({ state: 'stopped', away: false });
  }

  /**
   * The voice could not say what it was given: the reading stopped, but the player left open, saying why, so that
   * another voice can be chosen there (0785). Closed, it would offer nothing but ▶ again, the same voice refusing again
   * (a library voice on a free plan); and said in a notice, the notice would lie over the player's voices.
   */
  private failed(e: unknown): void {
    this.halt();
    this.set({ failed: e instanceof Error ? e.message : String(e) });
  }

  /** Which voices are listed (0721), as the person's setting says, as it changes. */
  setListing(listing: VoiceListing): void {
    this.set({ listing });
  }

  /** Every voice listed, for now, or only those the setting lists again. */
  showEveryVoice(on: boolean): void {
    this.set({ everyVoice: on });
  }

  /**
   * The voices listed (0721), of those given: the rules' and the person's, the voice read with, and the language's
   * voice chosen before, unless left out since.
   */
  listed(voices: Voice[]): Voice[] {
    const chosen = prefs().voices;
    const languages = yourLanguages({ browser: typeof navigator === 'undefined' ? [] : navigator.languages, chosen, document: this.lang() });
    const mine = chosen[base(this.lang())];
    return listedVoices(voices, this.shown.listing, languages, { always: this.shown.voice?.id ?? null, chosen: mine ? [mine] : [] });
  }

  /** What a voice is chosen from for the person: those listed, unless none of them speaks the language read. */
  private pool(voices: Voice[]): Voice[] {
    const listed = this.listed(voices);
    const here = new Set([base(this.lang())]);
    return listed.some((v) => speaksAny(v, here)) ? listed : voices;
  }

  setSpeed(speed: number): void {
    setPrefs({ speed });
    this.set({ speed });
    this.saying?.setRate(speed);
  }

  /** The text around a passage: a voice that keeps its tone across passages is told it. */
  private around(p: Span): Around {
    return { before: this.st.text.slice(Math.max(0, p.from - AROUND), p.from), after: this.st.text.slice(p.to, p.to + AROUND) };
  }

  /**
   * A voice chosen. One that would send the text away, where the person has not said yes to that for this workspace:
   * asked first (the player asks), and chosen only once they say yes.
   */
  setVoice(voice: Voice): void {
    if (!mayUse(voice)) {
      this.set({ asking: voice });
      return;
    }
    this.set({ asking: null });
    const base = this.lang().toLowerCase().split('-')[0]!;
    setPrefs({ voices: { ...prefs().voices, [base]: voice.id } });
    this.set({ voice });
    if (this.shown.state === 'stopped') {
      // The player left open where the last voice failed: read again, with this one.
      if (this.open && this.surface) void this.start(this.surface, this.surface.start());
      return;
    }
    void this.here().then((at) => this.begin(at));
  }

  /** The person's answer to sending this workspace's text to the service of the voice asked about. */
  async answer(yes: boolean): Promise<void> {
    const asked = this.shown.asking;
    this.set({ asking: null });
    if (!asked?.sends || !this.host) return;
    try {
      await this.host(CONSENT, { body: { source: asked.sends.source, yes } });
    } catch (e) {
      this.onError(e);
      return;
    }
    if (!yes) return;
    this.voiceList = null;
    const voices = await this.voices();
    this.set({ voices });
    const now = voices.find((v) => v.id === asked.id);
    if (now && mayUse(now)) this.setVoice(now);
  }

  /** The sentence before the one being said (or this one's start, once past its first word), or the one after. */
  sentence(step: -1 | 1): void {
    if (this.shown.state === 'stopped') return;
    void this.here().then((at) => {
      const i = this.said.findIndex((s) => s.to > at);
      if (i < 0) return;
      const here = this.said[i]!;
      const target = step < 0 ? (at > here.from ? here : this.said[i - 1]) : this.said[i + 1];
      if (!target) {
        if (step > 0) this.stop();
        return;
      }
      this.jump(target.from);
    });
  }

  /** Whether the document in an editor is being read. */
  readsIn(view: EditorView): boolean {
    return this.shown.state !== 'stopped' && !!this.surface && this.surface === this.editors.get(view);
  }

  /** The reading moved to the cursor (the player's Read from the cursor, Read from here beside a selection: 0692). */
  fromCursor(): void {
    const s = this.surface;
    if (!(s instanceof EditorSurface) || this.shown.state === 'stopped' || s.view.isDestroyed) return;
    this.moveTo(s.view.state.selection.from);
  }

  /** Follow the reading again, after the person scrolled away. */
  follow(): void {
    this.set({ following: true });
    const r = this.word ? toDoc(this.st, this.word.from, this.word.to) : null;
    if (r) this.surface?.follow(r.from, true);
  }

  /**
   * The voices there are, asked once; or asked again (`fresh`: Settings, which lists them as they are now, a key
   * added or Kokoro fetched since), the player's then told them too.
   */
  async voices(fresh = false): Promise<Voice[]> {
    if (!this.source) return [];
    if (fresh) this.voiceList = null;
    this.voiceList ??= await this.source.voices().catch(() => []);
    if (fresh) this.set({ voices: this.voiceList });
    return this.voiceList;
  }

  /** The language what is read is in. */
  private lang(): string {
    return this.surface?.language?.() || this.language();
  }

  /** The person put the cursor here, while the document is read: away from the sentence being said, or not. */
  private placed(pos: number): void {
    const s = this.sentenceAt;
    const away = !s || pos < s.from || pos > s.to;
    if (away) {
      if (!this.shown.away || this.shown.following) this.set({ away: true, following: false });
    } else if (this.shown.away) this.set({ away: false });
  }

  /** A place to read from (⌥-clicked; the cursor; in a PDF, clicked): the reading goes there, from the word's start. */
  private moveTo(pos: number): void {
    void (async () => {
      if (this.dirty) await this.rebuild();
      const at = this.wordStart(toSpeech(this.st, pos));
      this.set({ following: true, away: false });
      this.jump(at);
    })();
  }

  /**
   * Go to a place in the speech: within the passage being said where its audio allows, else from there anew. The app's
   * player goes to any of the passages it was given.
   */
  private jump(at: number): void {
    const i = this.parts.findIndex((x) => at >= x.from && at < x.to);
    if (this.native && this.player && i >= 0) {
      this.player.seek(this.native, i, at - this.parts[i]!.from);
      if (this.shown.state === 'paused') this.resume();
      return;
    }
    const p = this.parts[this.part];
    if (p && at >= p.from && at < p.to && this.saying?.seek(at - p.from)) {
      if (this.shown.state === 'paused') this.resume();
      return;
    }
    this.begin(at);
  }

  /** Where the reading is, in the speech text: made again first where the document changed. */
  private async here(): Promise<number> {
    if (!this.dirty) return this.word?.from ?? this.parts[this.part]?.from ?? 0;
    const pos = (this.word && toDoc(this.st, this.word.from, this.word.to)?.from) ?? this.nextPos;
    await this.rebuild();
    this.word = null;
    return toSpeech(this.st, pos);
  }

  private wordStart(at: number): number {
    return wordAt(this.st.text, at, this.lang())?.from ?? at;
  }

  /** The speech text made again from what is read, as it is. */
  private async rebuild(): Promise<void> {
    if (!this.surface) return;
    this.st = await this.surface.speech();
    this.said = sentences(this.st.text, this.lang());
    // The passages were of the text before: none is gone on with, or jumped within.
    this.parts = [];
    this.dirty = false;
  }

  private mapThrough(mapping: Mapping): void {
    this.st = mapRuns(this.st, mapping);
    this.nextPos = mapping.map(this.nextPos, 1);
    // Grown by what is written at its ends: a word added to it is within it.
    if (this.sentenceAt) this.sentenceAt = { from: mapping.map(this.sentenceAt.from, -1), to: mapping.map(this.sentenceAt.to, 1) };
    this.dirty = true;
  }

  /** Read from a place in the speech text: the passages from there, the first said at once. */
  private begin(at: number): void {
    this.saying?.stop();
    this.saying = null;
    this.native = null;
    this.parts = passages(this.st.text, this.said, at);
    this.part = 0;
    if (this.shown.state === 'paused' || this.shown.state === 'stopped') this.set({ state: 'starting' });
    if (this.handsOver()) this.hand();
    else this.say(0);
  }

  /** Whether a reading goes to the app's player (0695): one there is, with the system's voices or the host's. */
  private handsOver(): boolean {
    const id = this.shown.voice?.id ?? '';
    return !!this.player && (id.startsWith('system:') || (id.startsWith('host:') && !!this.host));
  }

  /** The passages handed to the app's player, from the first: it says them one after another, telling what it says. */
  private hand(): void {
    const player = this.player!;
    const voice = this.shown.voice!;
    const first = this.parts[0];
    if (!first) {
      this.stop();
      return;
    }
    const id = `${Date.now().toString(36)}-${++readings}`;
    this.native = id;
    this.part = 0;
    this.nextPos = toDoc(this.st, first.from, first.to)?.to ?? this.nextPos;
    const system = voice.id.startsWith('system:');
    const passages = this.parts.map((p) => this.st.text.slice(p.from, p.to));
    // The host's voice: the player asks its route for each passage itself (0811), so the reading goes on where this
    // page is suspended (a phone in the background); `want` is answered too (an older app, the host not reached).
    const own = system ? '' : voice.id.slice('host:'.length);
    const at = own.indexOf(':');
    void player
      .read({
        id,
        ...(system ? { voice: voice.id.slice('system:'.length) } : {}),
        passages,
        passage: 0,
        at: 0,
        rate: this.shown.speed,
        title: this.title(),
        ...(system ? {} : { ask: { route: SAY, bodies: this.parts.map((p, i) => ({ source: own.slice(0, at), voice: own.slice(at + 1), text: passages[i], ...this.around(p) })) } }),
      })
      .catch((e: unknown) => {
        if (this.native !== id) return;
        this.failed(e);
      });
    this.saying = {
      pause: () => player.pause(id),
      resume: () => player.resume(id),
      stop: () => player.stop(id),
      setRate: (r) => player.setRate(id, r),
      seek: () => false,
    };
    if (document.visibilityState === 'hidden') player.quiet(id, true);
  }

  /** What the app's player tells of the reading handed to it. */
  private heard(e: SpeechReadingEvent): void {
    const id = this.native;
    if (!id || e.reading !== id) return;
    switch (e.kind) {
      case 'passage': {
        const p = this.parts[e.passage];
        if (!p) return;
        // The document changed since: the passages found again from where the last one ended, and handed over anew.
        if (this.dirty && e.passage > this.part) {
          void this.anew();
          return;
        }
        this.part = e.passage;
        this.nextPos = toDoc(this.st, p.from, p.to)?.to ?? this.nextPos;
        return;
      }
      case 'word': {
        const p = this.parts[e.passage];
        if (!p || (this.dirty && e.passage > this.part)) return;
        if (this.shown.state === 'starting') this.set({ state: 'playing' });
        this.part = e.passage;
        this.mark(p.from + e.from, p.from + e.to);
        return;
      }
      case 'want':
        this.give(id, e.passage);
        return;
      case 'state':
        if (this.shown.state !== 'stopped') this.set({ state: e.state });
        return;
      case 'end':
        this.stop();
        return;
      case 'error':
        this.failed(new Error(e.message));
        return;
    }
  }

  /** A passage of the host's voice the app's player wants: said by the host, given to it (or why it could not be). */
  private give(id: string, i: number): void {
    const p = this.parts[i];
    const voice = this.shown.voice;
    if (!p || !voice || !this.host || !this.player) return;
    const text = this.st.text.slice(p.from, p.to);
    const key = `${voice.id}\n${text}`;
    let said = this.given.get(key);
    if (said) this.given.delete(key);
    else {
      const own = voice.id.slice('host:'.length);
      const at = own.indexOf(':');
      said = this.host(SAY, { body: { source: own.slice(0, at), voice: own.slice(at + 1), text, ...this.around(p) } });
      said.catch(() => this.given.delete(key));
    }
    this.given.set(key, said);
    while (this.given.size > KEEP_GIVEN) this.given.delete(this.given.keys().next().value!);
    const player = this.player;
    said.then(
      (s) => player.give(id, i, s),
      (e: unknown) => player.give(id, i, { failed: e instanceof Error ? e.message : String(e) }),
    );
  }

  /** The document changed: the passages found again in it as it is now, from where the last one said ended. */
  private async anew(): Promise<void> {
    const mine = this.starts;
    await this.rebuild();
    if (mine !== this.starts) return;
    const at = toSpeech(this.st, this.nextPos);
    if (!this.st.text.slice(at).trim()) {
      this.stop();
      return;
    }
    this.begin(at);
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
        void this.onward(i);
      },
      error: (e) => {
        if (this.saying !== saying) return;
        this.failed(e);
      },
    }, this.around(p));
    this.saying = saying;
    // The next passage made while this one is said: asked for after it, so that this one comes first.
    const next = this.parts[i + 1];
    if (next) this.source.prepare(voice, this.st.text.slice(next.from, next.to), this.around(next));
  }

  /** A passage said: the next, or, where the document changed, the passages found again from where it ended. */
  private async onward(i: number): Promise<void> {
    if (!this.dirty) {
      this.say(i + 1);
      return;
    }
    await this.anew();
  }

  /** The word being said, and its sentence, marked. */
  private mark(from: number, to: number): void {
    const surface = this.surface;
    if (!surface) return;
    this.word = { from, to };
    const s = this.said.find((x) => x.to > from && x.from <= from);
    const sentence = s ? toDoc(this.st, s.from, s.to) : null;
    const word = toDoc(this.st, from, to);
    this.sentenceAt = sentence;
    surface.mark(sentence, word);
    // The reading come to the cursor the person put: they are where it is, and the page follows it again.
    if (this.shown.away && sentence && surface instanceof EditorSurface) {
      const pos = surface.view.state.selection.from;
      if (pos >= sentence.from && pos <= sentence.to) this.set({ away: false, following: true });
    }
    if (word && this.shown.following) surface.follow(word.from, false);
  }

  /** The person scrolling what is read themselves: it stops following until they ask it to again. */
  private watchScrolling(surface: Surface): void {
    const el = surface.scroller();
    if (!el) return;
    const away = () => {
      if (this.shown.following && this.shown.state !== 'stopped') this.set({ following: false });
    };
    const keys = (e: KeyboardEvent) => {
      if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key) && !(surface instanceof EditorSurface && surface.view.hasFocus())) away();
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

/** Marks as they fit the document: each within it and not empty, else none. */
function fit(state: EditorState, m: Marked): Marked {
  const size = state.doc.content.size;
  const ok = (r: Range | null): Range | null => (r && r.from >= 0 && r.to <= size && r.to > r.from ? r : null);
  const sentence = ok(m.sentence);
  const word = ok(m.word);
  return sentence || word ? { sentence, word } : NONE;
}

function mapRange(r: Range | null, mapping: Mapping): Range | null {
  return r && { from: mapping.map(r.from, 1), to: mapping.map(r.to, -1) };
}

// The marks are painted over the text (0790): CSS highlights, which change nothing of the text, its spans or its
// shaping, so its lines break as they did. Marks as spans (inline decorations) split the text's runs, and a run split
// is shaped apart (WebKit kerns no pair across it): words wider or narrower by a fraction, the line breaking elsewhere
// as the word moved along. The page has one of each highlight: the editor marking holds them.

const SENTENCE_MARK = 'read-aloud-sentence';
const WORD_MARK = 'read-aloud-word';
/** The editor whose marks are painted. */
let painter: EditorView | null = null;

/** Whether this page paints highlights (CSS Custom Highlight API). */
function painted(): boolean {
  return typeof CSS !== 'undefined' && !!CSS.highlights && typeof Highlight !== 'undefined';
}

/** A stretch of an editor's document as a range of its page. */
function domRange(view: EditorView, r: Range): globalThis.Range | null {
  try {
    const a = view.domAtPos(r.from, 1);
    const b = view.domAtPos(r.to, -1);
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    return range;
  } catch {
    return null;
  }
}

/** An editor's marks painted again, as the page shows its document now (it may have drawn the text anew). */
function paint(view: EditorView, m: Marked, prev: Marked): void {
  if (!painted()) return;
  if (m === NONE) {
    if (prev !== NONE) unpaint(view);
    return;
  }
  painter = view;
  for (const [name, r, priority] of [[SENTENCE_MARK, m.sentence, 0], [WORD_MARK, m.word, 1]] as const) {
    const range = r && domRange(view, r);
    if (!range) {
      CSS.highlights.delete(name);
      continue;
    }
    const h = new Highlight(range);
    h.priority = priority;
    CSS.highlights.set(name, h);
  }
}

/** An editor's marks taken away, where they are its. */
function unpaint(view: EditorView): void {
  if (painter !== view || !painted()) return;
  painter = null;
  CSS.highlights.delete(SENTENCE_MARK);
  CSS.highlights.delete(WORD_MARK);
}

/** The marks as spans, where the page cannot paint them. */
function decorations(state: EditorState, m: Marked): DecorationSet {
  const decos: Decoration[] = [];
  if (m.sentence) decos.push(Decoration.inline(m.sentence.from, m.sentence.to, { class: SENTENCE_MARK }));
  if (m.word) decos.push(Decoration.inline(m.word.from, m.word.to, { class: WORD_MARK }));
  return DecorationSet.create(state.doc, decos);
}

/** The page's one reader. */
export const reader = new Reader();
