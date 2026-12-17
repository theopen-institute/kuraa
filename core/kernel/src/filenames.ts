// Filenames made from titles. A document is known by its title; its filename
// is made from it once, to be safe everywhere the file goes: every common file
// system (case-insensitive macOS and Windows, case-sensitive Linux and git),
// URLs, shells, LaTeX and R, and git history.
//
// - Lowercase, so two names never differ only in case (which case-insensitive
//   file systems cannot hold, and git then sees as two files).
// - ASCII letters and digits, words joined by hyphens: accents are dropped
//   (é → e, ß → ss), since macOS and Linux store accented names differently
//   (NFD and NFC) and git treats the two as different files; spaces and
//   punctuation would need quoting in shells and URLs; underscores are special
//   in LaTeX.
// - At most 60 characters, cut at a word, well inside every system's limits
//   (eCryptfs' 143 bytes; Windows' 260-character paths).
// - Never a name Windows reserves (con, nul, com1, …), never starting with a
//   dot (hidden) or a hyphen (read as an option).
// - Unique in its folder whatever the extension (notes.md and notes.Rmd would
//   both render to notes.html): a number is added, notes-2.
// - Other scripts written in Latin letters first (any-ascii: Война и мир →
//   voyna-i-mir, 東京 → dongjing; 0158), so a title in any script names its file.
// - A title with no letters or digits at all (or only emoji) gets "untitled".
import anyAscii from 'any-ascii';
import { formatRelative, type Locale } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';

const MAX = 60;
const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
const SPECIAL: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ı: 'i', ŋ: 'n', '&': ' and ' };

/** The filename stem for a title: 'Tidal energy: a study' → 'tidal-energy-a-study'. @since feature-kit 5.0 */
export function slugify(title: string): string {
  let s = title.toLowerCase().replace(/[ßæœøđðþłıŋ&]/g, (c) => SPECIAL[c] ?? c);
  // Accents off Latin letters; other scripts' marks kept for any-ascii, whose letters they may be part of (й → y).
  s = s.normalize('NFKD').replace(/(\p{Script=Latin})[̀-ͯ]+/gu, '$1');
  // What is left of other scripts, in Latin letters (lowercased again: Chinese comes capitalised by syllable); emoji
  // dropped, which it would name (:grinning:).
  if (/[^\x00-\x7f]/.test(s)) s = anyAscii(s.normalize('NFC').replace(/\p{Extended_Pictographic}/gu, ' ')).toLowerCase();
  // Apostrophes join a word (don't → dont); anything else that is not a letter or digit separates.
  s = s.replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > MAX) {
    const cut = s.slice(0, MAX + 1);
    s = cut.includes('-') ? cut.slice(0, cut.lastIndexOf('-')) : s.slice(0, MAX);
  }
  if (!s) s = 'untitled';
  if (RESERVED.test(s)) s += '-doc';
  return s;
}

const stemOf = (path: string) => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
};
const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

/**
 * A path for a document with this title, in `folder` ('' or 'notes/'): its
 * slug and extension, with a number added if the folder has one by that name
 * (`except`: the document's own path, when renaming it).
 * @since feature-kit 5.0
 */
export function pathForTitle(title: string, extension: string, folder: string, taken: string[], except?: string): string {
  const used = new Set(taken.filter((p) => p !== except && folderOf(p).toLowerCase() === folder.toLowerCase()).map(stemOf));
  const base = slugify(title);
  let stem = base;
  for (let n = 2; used.has(stem); n++) stem = `${base}-${n}`;
  return `${folder}${stem}${extension}`;
}

/**
 * A folder's name from a title, as people read it (a folder's name is its
 * heading in a book: 0093), made safe everywhere: none of < > : " \ | ? * / or
 * control characters, not ending in a dot or space, not starting with a dot,
 * never a name Windows reserves; at most 80 characters, cut at a word;
 * "Untitled" if nothing is left. Unique among `taken` (names in the same
 * folder, case aside), with a number added.
 * @since feature-kit 5.0
 */
export function folderName(title: string, taken: Iterable<string> = []): string {
  let s = title.normalize('NFC').replace(/[<>:"\\|?*/\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > 80) s = s.slice(0, 80).replace(/\s+\S*$/, '') || s.slice(0, 80);
  s = s.replace(/^[.\s]+/, '').replace(/[.\s]+$/, '');
  if (!s) s = 'Untitled';
  if (RESERVED.test(s.toLowerCase())) s += ' folder';
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  let name = s;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${s} ${n}`;
  return name;
}

/**
 * When a new document was made, in the name New file gives it until it has a title (0270):
 * `untitled-20261203t1623z-ab12c.md`, the moment in UTC, to the minute (ISO 8601's basic form, lowercase, as
 * filenames are). Read back on every device the file reaches, and gone with the name once the title names the file.
 */
export function createdStamp(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${at.getUTCFullYear()}${two(at.getUTCMonth() + 1)}${two(at.getUTCDate())}t${two(at.getUTCHours())}${two(at.getUTCMinutes())}z`;
}

const STAMPED = /^untitled-(\d{4})(\d{2})(\d{2})t(\d{2})(\d{2})z-[a-z0-9]{5}(?:-\d+)?\.[^./]+$/;

/** When a document was made, if its name is one New file gave it with the moment in it (0270); else null. */
export function createdAt(path: string): Date | null {
  const m = STAMPED.exec(path.slice(path.lastIndexOf('/') + 1));
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return at.getUTCMonth() === mo - 1 && at.getUTCDate() === d && h < 24 && mi < 60 ? at : null;
}

// The words for a moment, by how far it is from now (0273): date-fns' formatRelative picks which kind of day it is,
// and these say it. Literal words are quoted, as date-fns' patterns want them; an hour on the hour has no ':00'.
const timeOf = (at: Date) => (at.getMinutes() ? 'h:mmaaa' : 'haaa');
const SAYS: Locale = {
  ...enUS,
  formatRelative: (token, at, now) => {
    const time = timeOf(at);
    switch (token) {
      case 'today':
        return `'Today', ${time}`;
      case 'yesterday':
        return `'Yesterday', ${time}`;
      case 'tomorrow':
        return `'Tomorrow', ${time}`;
      // Two to six days ago: in this week, its day alone ('Tuesday'); in the week before, 'Last Friday'.
      case 'lastWeek':
        return at.getDay() < now.getDay() ? `EEEE, ${time}` : `'Last' EEEE, ${time}`;
      // Another device's clock a little ahead.
      case 'nextWeek':
        return `EEEE, ${time}`;
      default:
        return at.getFullYear() === now.getFullYear() ? `MMMM do, ${time}` : `MMMM do, yyyy, ${time}`;
    }
  },
};

/**
 * A moment as it is said, in local time, by how far it is from `now` (0273): 'Today, 4:23pm', 'Yesterday, 2:30pm',
 * 'Tuesday, 11am' (this week), 'Last Friday, 9am', 'June 23rd, 4:23pm', 'June 23rd, 2025, 4:23pm'.
 */
export const spokenDate = (at: Date, now: Date = new Date()): string => formatRelative(at, now, { locale: SAYS });

/** What a document without a title is called until it has one (0270): when it was made, where its name says so. @since feature-kit 5.0 */
export const untitledName = (path: string, now: Date = new Date()): string | null => {
  const at = createdAt(path);
  return at ? spokenDate(at, now) : null;
};

/**
 * A note's title in a notes workspace (0878): its file's name without its extension, as the notes app has it
 * (0601: one note to a file, its title the file's name). Not a kit's: the core's own.
 */
export const noteTitle = (path: string): string => {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

/**
 * A note's file name for its title (0878), as the notes app makes it: the title as typed, its spaces made one, less
 * what a file name cannot hold (`/` and `:` made `-`), and its extension. Not a slug (0022): the title is the name,
 * on every device, as the notes app keeps it.
 */
export const noteFileName = (title: string, extension: string): string => `${title.replace(/\s+/g, ' ').trim().replace(/[/:]/g, '-')}${extension}`;
