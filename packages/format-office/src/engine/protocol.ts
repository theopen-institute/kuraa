// What a view needs of LibreOffice (decision 0219), whatever runs it: the host first (HostOfficeEngine, LibreOffice in
// a worker of the host), the page later. Plain data both ways, so the same shapes cross a worker's messages, the
// host's routes and, one day, a worker of the page. Places and sizes are in twips (1/1440 inch), as LibreOfficeKit
// has them; at 100% a CSS pixel is 15 twips.

/** Twips in a CSS pixel at 100%. */
export const TWIPS_PER_PX = 15;
/** A tile's side, in device pixels: the page asks for tiles this size, each covering `tileTwips` of the document. */
export const TILE_PX = 256;

/** What LibreOffice says a document is. */
export type OfficeKind = 'text' | 'spreadsheet' | 'presentation' | 'drawing' | 'other';
export const KINDS: OfficeKind[] = ['text', 'spreadsheet', 'presentation', 'drawing'];

export interface OfficeDocumentInfo {
  kind: OfficeKind;
  /** Its parts (a presentation's slides, a spreadsheet's sheets; a text document has one), and the one shown. */
  parts: number;
  part: number;
  /** Each part's name (a sheet's, a slide's), in order; none for a text document. */
  partNames: string[];
  /** Its size, in twips, at the part shown. */
  width: number;
  height: number;
  /** Whether it has changes not yet saved. */
  modified: boolean;
}

/** A tile: `tileTwips` square of the document at column `col`, row `row` of the part, painted TILE_PX square. */
export interface TileRequest {
  part: number;
  col: number;
  row: number;
  tileTwips: number;
}

/** Keys, as LibreOffice takes them: a character (or 0) and a key code with its modifiers (LibreOffice's KEY_*). */
export interface KeyInput {
  kind: 'key';
  type: 'down' | 'up';
  charCode: number;
  keyCode: number;
}

/** The mouse, in twips of the part shown. */
export interface MouseInput {
  kind: 'mouse';
  type: 'down' | 'up' | 'move';
  x: number;
  y: number;
  count: number;
  /** LibreOffice's: 1 left, 2 middle, 4 right. */
  buttons: number;
  /** LibreOffice's modifiers (KEY_SHIFT, KEY_MOD1, KEY_MOD2, KEY_MOD3). */
  modifier: number;
}

/** A `.uno:` command (`.uno:Bold`), with its arguments as LibreOfficeKit takes them (JSON). */
export interface CommandInput {
  kind: 'command';
  command: string;
  args?: { [name: string]: { type: string; value: unknown } };
}

/** Text put in at the cursor, as typed (an input method's, or pasted as text). */
export interface TextInput {
  kind: 'text';
  text: string;
}

/** Another part shown (a slide, a sheet). */
export interface PartInput {
  kind: 'part';
  part: number;
}

/** What the page has in sight, in twips of the part shown (a spreadsheet grows as it is scrolled). */
export interface AreaInput {
  kind: 'area';
  x: number;
  y: number;
  w: number;
  h: number;
}

export type OfficeInput = KeyInput | MouseInput | CommandInput | TextInput | PartInput | AreaInput;

/** A whole part drawn small (a slide's thumbnail): its pixels, RGBA, `width` by `height`. */
export interface Thumbnail {
  width: number;
  height: number;
  rgba: Uint8Array;
}

/** A spreadsheet's headers over an area: each row's and column's far edge (twips, from the sheet's start) and its label. */
export interface Headers {
  rows: { size: number; text: string }[];
  columns: { size: number; text: string }[];
}

/** LibreOffice's JSON for a spreadsheet's headers (.uno:ViewRowColumnHeaders), as Headers. */
export function headersOf(json: unknown): Headers {
  const list = (v: unknown) =>
    (Array.isArray(v) ? v : [])
      .map((e) => ({ size: Number((e as { size?: unknown }).size), text: String((e as { text?: unknown }).text ?? '') }))
      .filter((e) => Number.isFinite(e.size));
  const j = (json ?? {}) as { rows?: unknown; columns?: unknown };
  return { rows: list(j.rows), columns: list(j.columns) };
}

/** What LibreOffice told a view (its callbacks), by LibreOfficeKit's type. */
export interface OfficeEvent {
  /** Counted up for each view: the page asks for what came after the last it had. */
  n: number;
  type: number;
  payload: string;
}

/** LibreOfficeKit's callback types the views use (LibreOfficeKitEnums.h). */
export const LOK = {
  INVALIDATE_TILES: 0,
  INVALIDATE_VISIBLE_CURSOR: 1,
  TEXT_SELECTION: 2,
  TEXT_SELECTION_START: 3,
  TEXT_SELECTION_END: 4,
  CURSOR_VISIBLE: 5,
  GRAPHIC_SELECTION: 6,
  HYPERLINK_CLICKED: 7,
  STATE_CHANGED: 8,
  DOCUMENT_SIZE_CHANGED: 13,
  SET_PART: 14,
  UNO_COMMAND_RESULT: 16,
  CELL_CURSOR: 17,
  MOUSE_POINTER: 18,
  CELL_FORMULA: 19,
  ERROR: 22,
  INVALIDATE_VIEW_CURSOR: 24,
  TEXT_VIEW_SELECTION: 25,
  VIEW_CURSOR_VISIBLE: 28,
  INVALIDATE_HEADER: 33,
  CELL_ADDRESS: 34,
  INVALIDATE_SHEET_GEOMETRY: 50,
} as const;

/** LibreOffice's key codes (css.awt.Key) and modifiers (vcl/keycodes.hxx), for the keys a browser names. */
export const KEY = {
  SHIFT: 0x1000,
  MOD1: 0x2000,
  MOD2: 0x4000,
  MOD3: 0x8000,
  NUM0: 256,
  A: 512,
  F1: 768,
  DOWN: 1024,
  UP: 1025,
  LEFT: 1026,
  RIGHT: 1027,
  HOME: 1028,
  END: 1029,
  PAGEUP: 1030,
  PAGEDOWN: 1031,
  RETURN: 1280,
  ESCAPE: 1281,
  TAB: 1282,
  BACKSPACE: 1283,
  SPACE: 1284,
  INSERT: 1285,
  DELETE: 1286,
} as const;

const NAMED: { [key: string]: number } = {
  ArrowDown: KEY.DOWN, ArrowUp: KEY.UP, ArrowLeft: KEY.LEFT, ArrowRight: KEY.RIGHT,
  Home: KEY.HOME, End: KEY.END, PageUp: KEY.PAGEUP, PageDown: KEY.PAGEDOWN,
  Enter: KEY.RETURN, Escape: KEY.ESCAPE, Tab: KEY.TAB, Backspace: KEY.BACKSPACE, Insert: KEY.INSERT, Delete: KEY.DELETE,
};

/**
 * A browser's key event as LibreOffice takes it, or null for one it need not hear (a modifier alone, a key an input
 * method is composing with). `mac`: ⌘ is LibreOffice's MOD1 (its shortcuts' Ctrl) and Ctrl its MOD3, as on a Mac.
 */
export function keyInput(e: { key: string; code: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean; isComposing?: boolean }, type: 'down' | 'up', mac: boolean): KeyInput | null {
  if (e.isComposing || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Process', 'Unidentified'].includes(e.key)) return null;
  let modifier = 0;
  if (e.shiftKey) modifier |= KEY.SHIFT;
  if (mac ? e.metaKey : e.ctrlKey) modifier |= KEY.MOD1;
  if (e.altKey) modifier |= KEY.MOD2;
  if (mac && e.ctrlKey) modifier |= KEY.MOD3;
  let code = NAMED[e.key] ?? 0;
  let char = 0;
  if (!code) {
    // F1…F12, letters and digits by where they are on the keyboard (so ⌘B is B whatever the layout makes it).
    const f = /^F([0-9]{1,2})$/.exec(e.key);
    if (f) code = KEY.F1 + Number(f[1]) - 1;
    else if (/^Key[A-Z]$/.test(e.code)) code = KEY.A + e.code.charCodeAt(3) - 65;
    else if (/^Digit[0-9]$/.test(e.code)) code = KEY.NUM0 + e.code.charCodeAt(5) - 48;
    else if (e.key === ' ') code = KEY.SPACE;
  }
  // A character typed: what the key makes, unless a shortcut is being pressed (⌘B makes no "b").
  if ([...e.key].length === 1 && !(modifier & (KEY.MOD1 | KEY.MOD3))) char = e.key.codePointAt(0)!;
  if (e.key === 'Enter') char = 13;
  if (e.key === 'Tab') char = 9;
  if (!code && !char) return null;
  return { kind: 'key', type, charCode: char, keyCode: code | modifier };
}

/** A rectangle in twips, as LibreOfficeKit says them ("x, y, w, h"); null for EMPTY or what is not one. */
export function rectangle(payload: string): { x: number; y: number; w: number; h: number } | null {
  const n = payload.split(',').map((s) => Number(s.trim()));
  if (n.length < 4 || n.slice(0, 4).some((v) => !Number.isFinite(v))) return null;
  return { x: n[0]!, y: n[1]!, w: n[2]!, h: n[3]! };
}

/** Rectangles in twips, as a selection says them ("x, y, w, h; x, y, w, h"). */
export function rectangles(payload: string): { x: number; y: number; w: number; h: number }[] {
  return payload.split(';').map(rectangle).filter((r): r is NonNullable<typeof r> => !!r);
}

/**
 * Whatever runs LibreOffice for the views: a document opened by path for a viewer, painted, given input and saved.
 * The host's (HostOfficeEngine) is the first; the page's would answer the same.
 */
export interface OfficeEngine {
  /** Open a file's bytes as a document, with a first view: its id, the view's, and how it stands. */
  load(name: string, bytes: Uint8Array): Promise<{ doc: number; view: number; info: OfficeDocumentInfo }>;
  /** Another view of an open document (another person, another tab). */
  createView(doc: number): Promise<number>;
  destroyView(doc: number, view: number): Promise<void>;
  info(doc: number, view: number): Promise<OfficeDocumentInfo>;
  /** A tile, painted: TILE_PX square, its pixels as RGBA; of the part asked for, whichever the view shows. */
  tile(doc: number, view: number, t: TileRequest): Promise<Uint8Array>;
  /** A whole part drawn small, `width` pixels wide (a slide's thumbnail). */
  thumbnail(doc: number, view: number, part: number, width: number): Promise<Thumbnail>;
  /** A spreadsheet's row and column headers over an area of the part shown, in twips. */
  headers(doc: number, view: number, area: { x: number; y: number; w: number; h: number }): Promise<Headers>;
  input(doc: number, view: number, input: OfficeInput[]): Promise<void>;
  /** The text selected, as plain text. */
  selection(doc: number, view: number): Promise<string>;
  /** The document as a file, in a format by its extension ('docx', 'odt'). */
  save(doc: number, format: string): Promise<Uint8Array>;
  close(doc: number): Promise<void>;
  /** Be told what LibreOffice says to each view. Returns how to stop. */
  onEvent(fn: (doc: number, view: number, type: number, payload: string) => void): () => void;
  /** Stop LibreOffice. */
  shutdown(): Promise<void>;
}
