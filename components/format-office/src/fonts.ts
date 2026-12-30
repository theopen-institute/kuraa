// Fonts for LibreOffice beyond those it brings (decision 0765). A document names its fonts; each that LibreOffice
// lacks is looked for on this computer (its own fonts and those programs installed), then among Google Fonts' open
// fonts (fetched once per computer and kept in the cache beside LibreOffice, 0219), and handed to the engine, which
// gives them to LibreOffice (host-engine.ts: before it starts, or carried in while it runs). A font found nowhere is
// drawn as LibreOffice draws it now, in one of its own.
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { officeParts } from './zip.js';

/** A font file and the family it was found under. */
export interface FontFile {
  path: string;
  family: string;
}

// ---- the fonts a document names ---------------------------------------------------------------------------------

/** The XML parts of an office file whose fonts are named (Word's, Excel's, PowerPoint's and OpenDocument's). */
const NAMING = /^(word\/(fontTable|styles|document|numbering|theme\/theme\d*)|xl\/(styles|theme\/theme\d*)|ppt\/(theme\/theme\d*|slides\/slide\d+|slideMasters\/slideMaster\d+|slideLayouts\/slideLayout\d+)|content|styles)\.xml$/;
/**
 * Where a part names a font: Word's run fonts (and its font table's fonts), DrawingML's typefaces for Latin, East
 * Asian and complex scripts (not a theme's long list of a font for each script), Excel's font names, OpenDocument's
 * font faces.
 */
const NAMED: { part: RegExp; element: RegExp; attribute: RegExp }[] = [
  { part: /^word\/fontTable\.xml$/, element: /<w:font\b([^>]*)>/g, attribute: /\bw:name="([^"]{1,64})"/g },
  { part: /^word\//, element: /<w:rFonts\b([^>]*)>/g, attribute: /\bw:(?:ascii|hAnsi|cs|eastAsia)="([^"]{1,64})"/g },
  { part: /^(word|xl|ppt)\//, element: /<a:(?:latin|ea|cs|sym)\b([^>]*)>/g, attribute: /\btypeface="([^"]{1,64})"/g },
  { part: /^xl\/styles\.xml$/, element: /<name\b([^>]*)>/g, attribute: /\bval="([^"]{1,64})"/g },
  { part: /^(content|styles)\.xml$/, element: /<style:font-face\b([^>]*)>/g, attribute: /\bsvg:font-family="([^"]{1,64})"/g },
];

const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e]!);

/** The font families an office file (a zip: Word, Excel, PowerPoint, OpenDocument) names, as it names them. */
export function familiesNamed(bytes: Uint8Array): string[] {
  let parts: Record<string, Uint8Array>;
  try {
    parts = officeParts(bytes, (name, size) => NAMING.test(name) && size < 32 * 1024 * 1024);
  } catch {
    return []; // not a zip (an old binary .doc, .xls, .ppt), or one past the bounds (0972): its fonts are not read
  }
  const found = new Set<string>();
  for (const [name, data] of Object.entries(parts)) {
    const xml = Buffer.from(data).toString('utf8');
    for (const n of NAMED) {
      if (!n.part.test(name)) continue;
      for (const e of xml.matchAll(n.element)) {
        for (const a of e[1]!.matchAll(n.attribute)) {
          const family = unescape(a[1]!).trim().replace(/^'(.*)'$/, '$1');
          // A theme's font (+mj-lt, +mn-ea) is named by the theme itself.
          if (family && !family.startsWith('+')) found.add(family);
        }
      }
    }
  }
  return [...found];
}

// ---- a font file's family names ---------------------------------------------------------------------------------

const decodeUtf16be = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode((b[i]! << 8) | b[i + 1]!);
  return s;
};

/**
 * The family names of a TrueType or OpenType font (each face of a collection): its 'name' table's family (1) and
 * typographic family (16). `read(at, n)`: n bytes from where it starts.
 */
export function sfntFamilies(read: (at: number, n: number) => Uint8Array): string[] {
  const head = read(0, 12);
  if (head.length < 12) return [];
  const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = String.fromCharCode(...head.subarray(0, 4));
  let faces = [0];
  if (tag === 'ttcf') {
    const n = Math.min(dv(head).getUint32(8), 64);
    const offs = read(12, n * 4);
    faces = Array.from({ length: Math.floor(offs.length / 4) }, (_, i) => dv(offs).getUint32(i * 4));
  } else if (!(tag === '\0\x01\0\0' || tag === 'OTTO' || tag === 'true')) return [];
  const names = new Set<string>();
  for (const base of faces) {
    const t = read(base, 12);
    if (t.length < 12) continue;
    const numTables = Math.min(dv(t).getUint16(4), 128);
    const dir = read(base + 12, numTables * 16);
    for (let i = 0; i + 16 <= dir.length; i += 16) {
      if (String.fromCharCode(...dir.subarray(i, i + 4)) !== 'name') continue;
      const at = dv(dir).getUint32(i + 8), length = Math.min(dv(dir).getUint32(i + 12), 256 * 1024);
      const nt = read(at, length);
      if (nt.length < 6) break;
      const count = dv(nt).getUint16(2), strings = dv(nt).getUint16(4);
      for (let r = 6; r + 12 <= nt.length && r < 6 + count * 12; r += 12) {
        const platform = dv(nt).getUint16(r), encoding = dv(nt).getUint16(r + 2), id = dv(nt).getUint16(r + 6);
        if (id !== 1 && id !== 16) continue;
        const len = dv(nt).getUint16(r + 8), off = dv(nt).getUint16(r + 10);
        const raw = nt.subarray(strings + off, strings + off + len);
        const s = platform === 3 || platform === 0 ? decodeUtf16be(raw) : platform === 1 && encoding === 0 ? Buffer.from(raw).toString('latin1') : '';
        if (s.trim()) names.add(s.trim());
      }
      break;
    }
  }
  return [...names];
}

/** A font file's family names, read from where it lies. */
function fileFamilies(path: string, start = 0): string[] {
  let fd: number | null = null;
  try {
    fd = openSync(path, 'r');
    const f = fd;
    return sfntFamilies((at, n) => {
      const b = Buffer.alloc(n);
      return b.subarray(0, readSync(f, b, 0, n, start + at));
    });
  } catch {
    return [];
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

const key = (family: string) => family.toLowerCase().replace(/\s+/g, ' ').trim();

// ---- the fonts LibreOffice brings, and this computer's --------------------------------------------------------

/** The families of the fonts in LibreOffice's own package (soffice.data, where its metadata says each file lies). */
export function bundledFamilies(libreoffice: string): Set<string> {
  const out = new Set<string>();
  try {
    const meta = JSON.parse(readFileSync(join(libreoffice, 'soffice.data.js.metadata'), 'utf8')) as { files: { filename: string; start: number; end: number }[] };
    const data = join(libreoffice, 'soffice.data');
    for (const f of meta.files) {
      if (!/^\/instdir\/share\/fonts\/.*\.(ttf|otf|ttc)$/i.test(f.filename)) continue;
      for (const n of fileFamilies(data, f.start)) out.add(key(n));
    }
  } catch {
    // Unread, every font the document names is looked for.
  }
  return out;
}

/** Where this computer keeps fonts: the system's, the person's, and those programs (Office) brought. */
export function deviceFontFolders(): string[] {
  const home = homedir();
  if (process.platform === 'darwin') {
    return ['/System/Library/Fonts', '/Library/Fonts', join(home, 'Library/Fonts'),
      // Microsoft Office's fonts (Calibri, Cambria …), kept inside each of its apps.
      ...['Word', 'Excel', 'PowerPoint'].map((a) => `/Applications/Microsoft ${a}.app/Contents/Resources/DFonts`)];
  }
  if (process.platform === 'win32') {
    const win = process.env.WINDIR || 'C:\\Windows';
    return [join(win, 'Fonts'), join(process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'Microsoft', 'Windows', 'Fonts')];
  }
  return ['/usr/share/fonts', '/usr/local/share/fonts', join(home, '.local/share/fonts'), join(home, '.fonts')];
}

/** A file larger than this is not handed over (a whole CJK collection, say): LibreOffice holds each in its memory. */
const LARGEST = 40 * 1024 * 1024;

/** This computer's fonts by family (lower case): each family's files. */
export function deviceFonts(folders = deviceFontFolders()): Map<string, FontFile[]> {
  const out = new Map<string, FontFile[]>();
  const seen = new Set<string>();
  const walk = (dir: string, depth: number) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const path = join(dir, e.name);
      if (e.isDirectory() && depth < 4) walk(path, depth + 1);
      else if ((e.isFile() || e.isSymbolicLink()) && /\.(ttf|otf|ttc|otc)$/i.test(e.name) && !seen.has(path)) {
        seen.add(path);
        try {
          if (statSync(path).size > LARGEST) continue;
        } catch {
          continue;
        }
        for (const family of fileFamilies(path)) {
          const k = key(family);
          const list = out.get(k) ?? [];
          if (!list.some((f) => f.path === path)) list.push({ path, family });
          out.set(k, list);
        }
      }
    }
  };
  for (const f of folders) walk(f, 0);
  return out;
}

// ---- Google Fonts -----------------------------------------------------------------------------------------------

/** A weight a family's name may end in (Word names each weight beyond regular and bold a family of its own). */
const WEIGHTS: Record<string, number> = {
  thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, book: 400, normal: 400,
  medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900,
};

/** What to ask Google Fonts for a family named so: "Lato Light" is Lato's 300 (and its italic), "Lato" its four. */
export function googleQuery(family: string): { family: string; styles: string } {
  const words = family.trim().split(/\s+/);
  for (const n of [2, 1]) {
    if (words.length <= n) continue;
    const w = WEIGHTS[words.slice(-n).join('').toLowerCase()];
    if (w) return { family: words.slice(0, -n).join(' '), styles: `${w},${w}i` };
  }
  return { family: words.join(' '), styles: '400,400i,700,700i' };
}

/** Only Google's open fonts, never the others its API also serves (the fonts Google Docs is licensed to show). */
const OPEN_FONT = /^https:\/\/fonts\.gstatic\.com\/s\/[a-z0-9]+\/v\d+\/[A-Za-z0-9_-]+\.ttf$/;

/** The open font files Google Fonts has for a family named so, from its stylesheet (TrueType, asked for plainly). */
export function googleFontUrls(css: string): string[] {
  return [...new Set([...css.matchAll(/url\((https:[^)]+)\)\s*format\(['"]truetype['"]\)/g)].map((m) => m[1]!).filter((u) => OPEN_FONT.test(u)))];
}

/** How long this computer's fonts are known before they are looked over again (a quarter of a second, here). */
const DEVICE_FOR_MS = 10 * 60_000;
/** How long a document being opened waits for fonts from Google Fonts. */
const WAIT_MS = 4000;
/** How long a family Google Fonts did not have is not asked for again. */
const MISSING_FOR_MS = 7 * 24 * 3600_000;

interface Fetched {
  [family: string]: { files: string[]; at: number } | { missing: number };
}

// ---- the fonts a document is drawn with -------------------------------------------------------------------------

export class OfficeFonts {
  private bundled: { dir: string; families: Set<string> } | null = null;
  private device: { at: number; fonts: Map<string, FontFile[]> } | null = null;
  private fetched: Fetched | null = null;
  private readonly asking = new Map<string, Promise<FontFile[]>>();

  constructor(private readonly o: {
    /** Where LibreOffice is, for the fonts it brings. */
    libreoffice: () => string | null;
    /** Where fetched fonts are kept. */
    cache: string;
    log: (m: string) => void;
    /** This computer's font folders (deviceFontFolders). */
    folders?: string[];
    /** How long a document waits for its fonts from Google Fonts (WAIT_MS). */
    waitMs?: number;
    fetch?: typeof fetch;
  }) {}

  /**
   * The font files an office file needs beyond LibreOffice's own, found here or fetched (each family once). `fetching`:
   * whether Google Fonts may be asked (1109); where not, those fetched before are still used.
   */
  async forDocument(bytes: Uint8Array, fetching = true): Promise<FontFile[]> {
    const named = familiesNamed(bytes).slice(0, 64);
    if (!named.length) return [];
    const lo = this.o.libreoffice();
    if (lo && this.bundled?.dir !== lo) this.bundled = { dir: lo, families: bundledFamilies(lo) };
    const lacking = named.filter((f) => !this.bundled?.families.has(key(f)));
    if (!lacking.length) return [];
    // Looked over again now and then, for a font installed since.
    if (!this.device || Date.now() - this.device.at > DEVICE_FOR_MS) this.device = { at: Date.now(), fonts: deviceFonts(this.o.folders) };
    const out: FontFile[] = [];
    const online: string[] = [];
    for (const family of lacking) {
      const here = this.device.fonts.get(key(family)) ?? (await this.kept(family));
      if (here) out.push(...here);
      else online.push(family);
    }
    if (fetching && online.length) {
      // Waited for a few seconds at most: a font still coming is kept when it comes, for the next time it is opened.
      const asked = online.slice(0, 16).map((f) => this.google(f));
      const waited = await Promise.race([
        Promise.all(asked),
        new Promise<null>((resolve) => setTimeout(resolve, this.o.waitMs ?? WAIT_MS, null).unref()),
      ]);
      if (waited) for (const files of waited) out.push(...files);
      else this.o.log(`opened without waiting longer for the fonts ${online.join(', ')} from Google Fonts`);
    }
    return out;
  }

  /** A family's files from Google Fonts, fetched once (kept in the cache), or none. */
  private google(family: string): Promise<FontFile[]> {
    const k = key(family);
    let p = this.asking.get(k);
    if (!p) {
      p = this.fetchGoogle(family).finally(() => this.asking.delete(k));
      this.asking.set(k, p);
    }
    return p;
  }

  private async record(): Promise<Fetched> {
    if (this.fetched) return this.fetched;
    try {
      this.fetched = JSON.parse(await readFile(join(this.o.cache, 'google.json'), 'utf8')) as Fetched;
    } catch {
      this.fetched = {};
    }
    return this.fetched;
  }

  private async remember(k: string, entry: Fetched[string]): Promise<void> {
    const r = await this.record();
    r[k] = entry;
    await mkdir(this.o.cache, { recursive: true });
    const tmp = join(this.o.cache, `google.json.${process.pid}`);
    await writeFile(tmp, JSON.stringify(r, null, 1));
    await rename(tmp, join(this.o.cache, 'google.json'));
  }

  /** A family's files fetched from Google Fonts before, where they are still there; else null. */
  private async kept(family: string): Promise<FontFile[] | null> {
    const known = (await this.record())[key(family)];
    return known && 'files' in known && known.files.every((f) => existsSync(join(this.o.cache, f))) ? known.files.map((f) => ({ path: join(this.o.cache, f), family })) : null;
  }

  private async fetchGoogle(family: string): Promise<FontFile[]> {
    const k = key(family);
    const known = (await this.record())[k];
    if (known && 'missing' in known && Date.now() - known.missing < MISSING_FOR_MS) return [];
    const get = this.o.fetch ?? fetch;
    const q = googleQuery(family);
    try {
      // Asked for as a program, not a browser: its stylesheet then names TrueType files, which LibreOffice reads.
      const res = await get(`https://fonts.googleapis.com/css?family=${encodeURIComponent(q.family).replace(/%20/g, '+')}:${q.styles}`, {
        headers: { 'User-Agent': 'Kuraa' },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 400 || res.status === 404) {
        await this.remember(k, { missing: Date.now() });
        return [];
      }
      if (!res.ok) throw new Error(`Google Fonts said ${res.status}`);
      const urls = googleFontUrls(await res.text());
      if (!urls.length) {
        await this.remember(k, { missing: Date.now() });
        return [];
      }
      const folder = k.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'font';
      await mkdir(join(this.o.cache, folder), { recursive: true });
      const files: string[] = [];
      for (const url of urls.slice(0, 8)) {
        const r = await get(url, { signal: AbortSignal.timeout(20_000) });
        if (!r.ok) throw new Error(`Google Fonts said ${r.status} for a file of ${family}`);
        const data = new Uint8Array(await r.arrayBuffer());
        if (!sfntFamilies((at, n) => data.subarray(at, at + n)).length) throw new Error(`what Google Fonts sent for ${family} is not a font`);
        const name = join(folder, url.slice(url.lastIndexOf('/') + 1));
        const tmp = join(this.o.cache, `${name}.${process.pid}`);
        await writeFile(tmp, data);
        await rename(tmp, join(this.o.cache, name));
        files.push(name);
      }
      await this.remember(k, { files, at: Date.now() });
      this.o.log(`fetched the font ${family} from Google Fonts (${files.length} files)`);
      return files.map((f) => ({ path: join(this.o.cache, f), family }));
    } catch (e) {
      // Offline, say: asked again next time.
      this.o.log(`could not fetch the font ${family}: ${(e as Error).message}`);
      return [];
    }
  }
}
