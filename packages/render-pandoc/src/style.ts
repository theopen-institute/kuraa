// Export styles (decision 0471): how a document looks to its readers, in every format, kept in the workspace as data.
//
//   .kuraa/styles/<id>/style.yml    a style: its settings for every format at its top, each format's own under
//                                   `format:` (the shape a header has, Quarto's); the files it names beside it
//   .kuraa/styles.yml               `default: <id>`, the workspace's default style
//
// A render takes the style its document's header names (`style: <id>`, or the path of a style's YAML file, relative to
// the document), else the workspace's default. What the style says is checked here as it is read, as a theme is
// (0212): a style is shared, so a setting Kuraa does not know, or a value that is not one, is left out, saying so.
// Its settings are given to pandoc as its templates' variables where the header has none of its own (styleVariables),
// so the header always wins, a setting at a time.
import { posix } from 'node:path';
import { parse } from 'yaml';
import type { RenderFormat } from '@kuraa-writer/run-kit';

/** Where a workspace's styles are, each a folder (its id its name) with its `style.yml`. */
export const STYLES_DIR = '.kuraa/styles';
/** The file naming the workspace's default style. */
export const STYLES_FILE = '.kuraa/styles.yml';
/** A style's own file, in its folder. */
export const STYLE_FILE = 'style.yml';
/** What a header or a book names for no style, whatever the workspace's default: pandoc's own look. */
export const NO_STYLE = 'none';

/** A style's settings, checked, for one format: each pandoc's own variable, as that format's template reads it. */
export interface StyleSettings {
  mainfont?: string;
  monofont?: string;
  /** In points. */
  fontsize?: number;
  linestretch?: number;
  papersize?: string;
  /** Each side's length (`2.5cm`): `top`, `bottom`, `left`, `right`, or `x`, `y` for both of a pair. */
  margin?: Record<string, string>;
  columns?: number;
  /** Typst's numbering pattern for the pages (`1`, `i`, `1 / 1`). */
  pageNumbering?: string;
  toc?: boolean;
  numbered?: boolean;
}

/** A style as one format takes it: its settings and the files it names (workspace paths), and what was left out. */
export interface Style {
  /** Its id (its folder's name), or null for a style named by its path. */
  id: string | null;
  /** Its name for people: its `name`, else its id, else its file's name. */
  name: string;
  settings: StyleSettings;
  /** Stylesheets, for HTML and EPUB. */
  css: string[];
  /** A Word template, for Word. */
  referenceDoc: string | null;
  /** A Typst template (a file exporting `conf`, as pandoc's own), for a PDF. */
  template: string | null;
  /** Font files it brings. */
  fonts: string[];
  /** What was left out of it, each in words. */
  left: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** A style's id: a folder's name, lower case, digits and dashes. */
export const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Where the style a header names is (a workspace path), from the document's folder (a workspace path, '' the top); null if it names none that can be. */
export function stylePath(named: unknown, docFolder: string): { id: string | null; path: string } | null {
  if (typeof named !== 'string' || !named.trim()) return null;
  const ref = named.trim();
  if (STYLE_ID.test(ref)) return { id: ref, path: `${STYLES_DIR}/${ref}/${STYLE_FILE}` };
  if (!/\.ya?ml$/i.test(ref) || ref.includes('\\')) return null;
  const path = posix.normalize(ref.startsWith('/') ? ref.slice(1) : posix.join(docFolder, ref));
  return path.startsWith('../') || path === '..' ? null : { id: null, path };
}

/** The workspace's default style's id, from `.kuraa/styles.yml`'s text; null where it names none. */
export function defaultStyle(text: string | null): string | null {
  if (!text) return null;
  try {
    const v: unknown = parse(text);
    const id = isObj(v) && typeof v.default === 'string' ? v.default.trim() : '';
    return STYLE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The settings every format may be given, and those Kuraa knows for one format alone. */
const SHARED = ['mainfont', 'monofont', 'fontsize', 'linestretch', 'papersize', 'margin', 'columns', 'page-numbering', 'toc', 'number-sections'];
const OWN: Record<RenderFormat, string[]> = { html: ['css'], epub: ['css'], docx: ['reference-doc'], pdf: ['template'] };
const ABOUT = ['name', 'description', 'fonts', 'format'];

/** A family's name: letters, digits, spaces and a few marks; nothing that could end a string or a rule. */
const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .'&+_-]{0,79}$/u;
const LENGTH = /^(\d{1,4}(?:\.\d{1,3})?)(pt|mm|cm|in)$/;
const SIDES = ['top', 'bottom', 'left', 'right', 'x', 'y'];

const fileOf = (v: unknown): string | null => (typeof v === 'string' && v.trim() && !v.includes('\\') && !/^[a-z][a-z0-9+.-]*:/i.test(v.trim()) ? v.trim() : null);
const filesOf = (v: unknown): string[] | null => {
  const list = Array.isArray(v) ? v : [v];
  const out = list.map(fileOf);
  return out.every((f): f is string => !!f) ? out : null;
};

/** One setting checked: its value as Kuraa keeps it, or why not. */
function check(key: string, v: unknown): { value: unknown } | { problem: string } {
  const bad = (what: string) => ({ problem: `${key} is not ${what}` });
  switch (key) {
    case 'mainfont':
    case 'monofont':
      return typeof v === 'string' && FONT_NAME.test(v.trim()) ? { value: v.trim() } : bad('the name of a font');
    case 'fontsize': {
      const pt = typeof v === 'number' ? v : typeof v === 'string' ? /^(\d{1,3}(?:\.\d{1,2})?)\s*(?:pt)?$/.exec(v.trim())?.[1] : undefined;
      const n = Number(pt);
      return pt !== undefined && n >= 5 && n <= 72 ? { value: n } : bad('a size in points between 5pt and 72pt');
    }
    case 'linestretch': {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
      return n >= 0.5 && n <= 4 ? { value: n } : bad('a number between 0.5 and 4');
    }
    case 'papersize':
      return typeof v === 'string' && /^[a-z0-9-]{2,24}$/i.test(v.trim()) ? { value: v.trim().toLowerCase() } : bad('a paper size (a4, us-letter …)');
    case 'margin': {
      if (typeof v === 'string' && LENGTH.test(v.trim())) return { value: { x: v.trim(), y: v.trim() } };
      if (!isObj(v)) return bad('a length (2.5cm) or one for each side');
      const out: Record<string, string> = {};
      for (const [side, len] of Object.entries(v)) {
        if (!SIDES.includes(side) || typeof len !== 'string' || !LENGTH.test(len.trim())) return bad('a length for each of top, bottom, left, right, x or y (2.5cm, 1in, 72pt)');
        out[side] = len.trim();
      }
      return Object.keys(out).length ? { value: out } : bad('a length');
    }
    case 'columns':
      return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 4 ? { value: v } : bad('a number of columns from 1 to 4');
    case 'page-numbering':
      return typeof v === 'string' && /^[^"\\\n]{1,16}$/.test(v) ? { value: v } : typeof v === 'number' && v === 1 ? { value: '1' } : bad('a page numbering (1, i, 1 / 1)');
    case 'toc':
    case 'number-sections':
      return typeof v === 'boolean' ? { value: v } : bad('true or false');
    case 'css': {
      const f = filesOf(v);
      return f ? { value: f } : bad('a stylesheet, or a list of them, beside the style');
    }
    case 'reference-doc':
    case 'template':
      return fileOf(v) ? { value: fileOf(v) } : bad('a file beside the style');
    default:
      return { problem: `${key} is not a setting a style has` };
  }
}

/**
 * A style's YAML (`text`, from `path`, a workspace path) as `format` takes it: its top level, then the format's own
 * (`format: { pdf: … }`), checked a setting at a time; the files it names made workspace paths, from its folder.
 */
export function readStyle(text: string, format: RenderFormat, at: { id: string | null; path: string }): Style | { problem: string } {
  let v: unknown;
  try {
    v = parse(text);
  } catch (e) {
    return { problem: `it is not YAML that reads (${(e as Error).message.split('\n')[0]})` };
  }
  if (!isObj(v)) return { problem: 'it has no settings' };
  const left: string[] = [];
  const said = new Map<string, unknown>();
  const take = (o: Obj, own: readonly string[]) => {
    for (const [key, value] of Object.entries(o)) {
      if (ABOUT.includes(key) && o === v) continue;
      if (!SHARED.includes(key) && !own.includes(key)) {
        // A setting of another format's, at the top: for that format alone.
        if (o === v && Object.values(OWN).some((keys) => keys.includes(key))) continue;
        left.push(`${key} is not a setting a style has`);
        continue;
      }
      const c = check(key, value);
      if ('problem' in c) left.push(c.problem);
      else said.set(key, c.value);
    }
  };
  take(v, OWN[format] ?? []);
  const formats = isObj(v.format) ? v.format : {};
  if (isObj(formats[format])) take(formats[format] as Obj, OWN[format] ?? []);

  const folder = posix.dirname(at.path) === '.' ? '' : posix.dirname(at.path);
  const beside = (f: string) => {
    const p = posix.normalize(posix.join(folder, f));
    return p.startsWith('../') || p === '..' ? null : p;
  };
  const besideAll = (fs: string[], what: string) => fs.flatMap((f) => {
    const p = beside(f);
    if (!p) left.push(`${what} ${f} is outside the workspace`);
    return p ? [p] : [];
  });
  const fonts = v.fonts === undefined ? [] : filesOf(v.fonts);
  if (fonts === null) left.push('fonts is not a list of font files beside the style');
  const settings: StyleSettings = {};
  const get = <T>(key: string) => said.get(key) as T | undefined;
  if (said.has('mainfont')) settings.mainfont = get('mainfont');
  if (said.has('monofont')) settings.monofont = get('monofont');
  if (said.has('fontsize')) settings.fontsize = get('fontsize');
  if (said.has('linestretch')) settings.linestretch = get('linestretch');
  if (said.has('papersize')) settings.papersize = get('papersize');
  if (said.has('margin')) settings.margin = get('margin');
  if (said.has('columns')) settings.columns = get('columns');
  if (said.has('page-numbering')) settings.pageNumbering = get('page-numbering');
  if (said.has('toc')) settings.toc = get('toc');
  if (said.has('number-sections')) settings.numbered = get('number-sections');
  const template = get<string>('template');
  const referenceDoc = get<string>('reference-doc');
  const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 80) : at.id ?? posix.basename(at.path).replace(/\.ya?ml$/i, '');
  return {
    id: at.id,
    name,
    settings,
    css: besideAll(get<string[]>('css') ?? [], 'The stylesheet'),
    referenceDoc: referenceDoc ? besideAll([referenceDoc], 'The Word template')[0] ?? null : null,
    template: template ? besideAll([template], 'The Typst template')[0] ?? null : null,
    fonts: besideAll(fonts ?? [], 'The font'),
    left,
  };
}

// --- Into the document: pandoc's variables, as its templates read them ---

/** A family's name as CSS takes it, its kind's after it. */
const cssFamily = (name: string, kind: 'serif' | 'monospace') => `"${name}", ${kind}`;

/** Each side's length from a margin: top, bottom, left, right (x and y each a pair's). */
function sides(m: Record<string, string>): Record<'top' | 'bottom' | 'left' | 'right', string | undefined> {
  return { top: m.top ?? m.y, bottom: m.bottom ?? m.y, left: m.left ?? m.x, right: m.right ?? m.x };
}

/**
 * The style's settings as `format`'s template reads them, each only where the document's header (`meta`, pandoc's
 * JSON) gives none of its own: pandoc's variables (`--variable`, taken as written, where metadata would be written as
 * the format's text: a `_` in a font's name escaped inside Typst's string), and a PDF's margin, a map, put into `meta`
 * (its lengths checked, nothing in them to escape).
 */
export function styleVariables(meta: Record<string, unknown>, s: StyleSettings, format: RenderFormat): string[] {
  const has = (...keys: string[]) => keys.some((k) => k in meta);
  const args: string[] = [];
  const v = (key: string, value: string) => args.push(`--variable=${key}:${value}`);
  if (format === 'pdf') {
    if (s.mainfont && !has('mainfont')) v('mainfont', s.mainfont);
    if (s.monofont && !has('monofont', 'codefont')) v('codefont', s.monofont);
    if (s.fontsize && !has('fontsize')) v('fontsize', `${s.fontsize}pt`);
    if (s.linestretch && !has('linestretch')) v('linestretch', String(s.linestretch));
    if (s.papersize && !has('papersize')) v('papersize', s.papersize);
    if (s.columns && !has('columns')) v('columns', String(s.columns));
    if (s.pageNumbering && !has('page-numbering')) v('page-numbering', s.pageNumbering);
    if (s.margin && !has('margin')) meta.margin = { t: 'MetaMap', c: Object.fromEntries(Object.entries(s.margin).map(([k, len]) => [k, { t: 'MetaString', c: len }])) };
  } else if (format === 'html') {
    if (s.mainfont && !has('mainfont')) v('mainfont', cssFamily(s.mainfont, 'serif'));
    if (s.monofont && !has('monofont')) v('monofont', cssFamily(s.monofont, 'monospace'));
    if (s.fontsize && !has('fontsize')) v('fontsize', `${s.fontsize}pt`);
    if (s.linestretch && !has('linestretch')) v('linestretch', String(s.linestretch));
    if (s.margin && !has('margin-top', 'margin-bottom', 'margin-left', 'margin-right')) {
      for (const [side, len] of Object.entries(sides(s.margin))) if (len) v(`margin-${side}`, len);
    }
  }
  return args;
}

/** The style's settings as CSS, for an EPUB, whose template reads none of pandoc's variables. */
export function styleCss(s: StyleSettings): string {
  const rules: string[] = [];
  const body: string[] = [];
  if (s.mainfont) body.push(`font-family: ${cssFamily(s.mainfont, 'serif')};`);
  if (s.fontsize) body.push(`font-size: ${s.fontsize}pt;`);
  if (s.linestretch) body.push(`line-height: ${s.linestretch};`);
  if (body.length) rules.push(`html {\n  ${body.join('\n  ')}\n}`);
  if (s.monofont) rules.push(`code, pre {\n  font-family: ${cssFamily(s.monofont, 'monospace')};\n}`);
  return rules.join('\n');
}

/** What a font file says of itself, for `@font-face`: its family, weight and style. */
export interface FontFace {
  family: string;
  weight: number;
  style: 'normal' | 'italic';
}

/** `@font-face` rules for fonts at these URLs. */
export function fontFaces(fonts: readonly { url: string; face: FontFace }[]): string {
  return fonts.map(({ url, face }) => `@font-face {\n  font-family: "${face.family.replace(/["\\]/g, '')}";\n  font-weight: ${face.weight};\n  font-style: ${face.style};\n  src: url("${url}");\n}`).join('\n');
}
