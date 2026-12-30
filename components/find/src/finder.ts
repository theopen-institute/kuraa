// What the bar does (1115): finding in a document, or in all shown as one text with it (0148: the Text view's), as if they
// were one. One count over them all; next and previous go on from one document into the next, in the order shown, and
// round; each has its matches marked in its own editor (find.ts).
//
// The editors of documents far down are made only as they are read, and a book's are not all made to be found in: one
// with no editor yet is found in by its file's text, read by its type, and its editor is made as a match in it is gone
// to or replaced. Replacing all is an ordinary edit in each document, in its own room and its own undo.
import type { EditorState } from 'prosemirror-state';
import type { SearchQuery } from 'prosemirror-search';
import type { EditorView } from 'prosemirror-view';
import { findCount, goToEnd, keepInSight, letGo, mark, matchesOf, placeOf, putBack, query, replaceAll, replaceOne, setQuery, step, type Place } from './find.js';

/** The documents found in: the one the bar is over, or those shown as one text with it. */
export interface Documents {
  /** Their paths, in the order shown. */
  paths(): string[];
  /** A document's editor, while it has one. */
  view(path: string): EditorView | null;
  /** The text of a document with no editor, as an editor of it would begin (its plugins what says what is code); null where it cannot be read. */
  read(path: string): Promise<EditorState | null>;
  /** A document's editor made: whether it is there. */
  open(path: string): Promise<boolean>;
}

export class Finder {
  private query: SearchQuery = query('', false);
  /** The documents with no editor, as last read, each with how many matches it has. */
  private readonly texts = new Map<string, { state: EditorState; matches: number }>();
  /**
   * Where the cursor was as the bar opened: what is typed is looked for from there (the match found selected, as typing
   * goes there), and closing the bar puts the cursor back, until a match is gone to or replaced (null).
   */
  private origin: Place | null;
  /** Goes up with each match asked for: one waited for (its editor being made) gives way to the next, or to the bar's closing. */
  private asked = 0;
  private stopKeeping: () => void = () => undefined;

  /** `at`: the document the cursor is in, then the one of the match gone to. `changed`: told as a document's text is read. */
  constructor(private readonly documents: Documents, private at: string, private readonly changed: () => void = () => undefined) {
    const view = documents.view(at);
    this.origin = view && placeOf(view);
  }

  /** Read those with no editor: as the bar opens, and again before all are replaced. */
  async read(): Promise<void> {
    await Promise.all(this.documents.paths().filter((p) => !this.documents.view(p)).map(async (path) => {
      const state = await this.documents.read(path).catch(() => null);
      if (state) this.texts.set(path, { state, matches: matchesOf(state, this.query).length });
      else this.texts.delete(path);
      this.changed();
    }));
  }

  /** How many matches a document has, by its editor, else its text as read. */
  private matches(path: string): number {
    const view = this.documents.view(path);
    return view ? findCount(view.state).total : (this.texts.get(path)?.matches ?? 0);
  }

  /** Whether there is something to look for. */
  looking(): boolean {
    return this.query.valid;
  }

  /** How many matches in all, and which is selected (1-based; 0 if none is). */
  count(): { total: number; current: number } {
    let total = 0;
    let current = 0;
    for (const path of this.documents.paths()) {
      const view = path === this.at ? this.documents.view(path) : null;
      const here = view ? findCount(view.state).current : 0;
      if (here) current = total + here;
      total += this.matches(path);
    }
    return { total, current };
  }

  /** Whether a document may be changed, or none has yet been found not to be: replacing is offered. */
  mayReplace(): boolean {
    return this.documents.paths().some((p) => this.documents.view(p)?.editable !== false);
  }

  /** Look for `text`: marked in each document, and the match at the cursor (or after it) selected in its own. The others are gone to by `step`. */
  look(text: string, caseSensitive: boolean): void {
    this.query = query(text, caseSensitive);
    for (const path of this.documents.paths()) {
      const view = this.documents.view(path);
      if (view && path === this.at) setQuery(view, text, caseSensitive, this.origin ? Math.min(this.origin.anchor, this.origin.head) : undefined);
      else if (view) mark(view, this.query);
    }
    for (const read of this.texts.values()) read.matches = matchesOf(read.state, this.query).length;
  }

  /** A document's editor made while the bar is open: its matches marked. */
  came(path: string): void {
    const view = this.documents.view(path);
    if (view && !view.isDestroyed) mark(view, this.query);
  }

  /** Go on from the cursor in this document: the one ⌘F or ⌘G was pressed in, or that was clicked in. */
  from(path: string): void {
    if (path === this.at) return;
    const before = this.documents.view(this.at);
    this.at = path;
    this.origin = null;
    if (before) letGo(before);
  }

  /** Go to the next match (or the previous), on into the next document that has one, and round. */
  async step(dir: 1 | -1): Promise<void> {
    this.origin = null;
    const asked = ++this.asked;
    const here = this.documents.view(this.at);
    if (here && step(here, dir)) return this.shown(here);
    const paths = this.documents.paths();
    const at = paths.indexOf(this.at);
    // From where it is on, to it again; from the first (or the last), where it is no longer among them.
    const rest = at < 0 ? paths : [...paths.slice(at + 1), ...paths.slice(0, at + 1)];
    if (dir < 0) rest.reverse();
    // Backwards, this one is the last to be come to again too.
    if (dir < 0 && at >= 0) rest.push(rest.shift()!);
    for (const path of rest) {
      if (!this.matches(path)) continue;
      if (!this.documents.view(path) && !(await this.documents.open(path))) continue;
      if (asked !== this.asked) return;
      const view = this.documents.view(path);
      if (!view) continue;
      mark(view, this.query);
      if (!goToEnd(view, dir > 0 ? 'first' : 'last')) continue;
      this.from(path);
      return this.shown(view);
    }
  }

  /** A match gone to: kept in sight while the documents around it are drawn. */
  private shown(view: EditorView): void {
    this.stopKeeping();
    this.stopKeeping = this.documents.paths().length > 1 ? keepInSight(view) : () => undefined;
  }

  /** Replace the match selected, where one is and may be changed, then go to the next. */
  async replaceOne(replacement: string): Promise<void> {
    const view = this.documents.view(this.at);
    if (view) replaceOne(view, replacement);
    await this.step(1);
  }

  /**
   * Replace every match in every document that may be changed, once `ask` says so of how many in how many documents, the
   * editors of those without one made as they are come to. How many documents were left as they are.
   */
  async replaceAll(replacement: string, ask: (matches: number, documents: number) => Promise<boolean>): Promise<number> {
    this.origin = null;
    const { query } = this;
    await this.read();
    const found = this.documents.paths().filter((p) => this.matches(p));
    const may = found.filter((p) => this.documents.view(p)?.editable !== false);
    if (may.length && !(await ask(may.reduce((n, p) => n + this.matches(p), 0), may.length))) return 0;
    let left = found.length - may.length;
    for (const path of may) {
      if (!this.documents.view(path)) await this.documents.open(path);
      const view = this.documents.view(path);
      if (view?.editable) replaceAll(view, query, replacement);
      else left++;
    }
    return left;
  }

  /** Nothing looked for, nothing marked: the bar gone, however it went. */
  stop(): void {
    this.asked++;
    this.stopKeeping();
    for (const path of this.documents.paths()) {
      const view = this.documents.view(path);
      if (view && !view.isDestroyed) mark(view, query('', false));
    }
  }

  /** Closed by the person: the cursor back where it was, until a match was gone to, and the focus with it. */
  leave(): void {
    this.stop();
    const view = this.documents.view(this.at);
    if (!view || view.isDestroyed) return;
    if (this.origin) putBack(view, this.origin);
    view.focus();
  }
}
