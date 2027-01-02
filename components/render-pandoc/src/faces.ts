// Kuraa's own fonts in a PDF (1159): a style or a header that names one (`mainfont: Literata`) has it in Typst too. Kuraa
// draws pages with them as WOFF2, which Typst does not read, so each is fetched as its makers' TrueType or OpenType
// (sources.json's `faces`), all at once, when a PDF first names one; a render is given only those it names.
import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { FOLDERS, sources } from './fetch.js';
import { cacheDir } from './where.js';

interface Face {
  /** The name Typst knows it by, where it is not the one a writer gives. */
  as?: string;
  files: string[][];
}
const FACES = new Map(Object.entries(sources.faces.families as Record<string, Face>).map(([name, f]) => [name.toLowerCase(), f]));

/** What downloads them, and what a render that lacks them says. */
export const FACES_TOOL = 'kuraa-fonts';
export const NEEDS_FACES = `This PDF is set in one of Kuraa’s fonts, a one-time download (${Math.round(sources.faces.bytes / 1_000_000)} MB).`;

export const isFace = (name: string): boolean => FACES.has(name.trim().toLowerCase());
/** The name Typst knows a font by. */
export const typstName = (name: string): string => FACES.get(name.trim().toLowerCase())?.as ?? name;

/** Whether they are on this device. */
export const facesHere = (): boolean => existsSync(join(cacheDir(), FOLDERS.faces, '.kuraa-fetched'));

/** The files of these fonts copied into `to`, which Typst is given with its own. */
export async function copyFaces(names: readonly string[], to: string): Promise<void> {
  const files = new Set(names.flatMap((n) => FACES.get(n.trim().toLowerCase())?.files.map(([file]) => file!) ?? []));
  if (files.size) await mkdir(to, { recursive: true });
  await Promise.all([...files].map((f) => copyFile(join(cacheDir(), FOLDERS.faces, f), join(to, f))));
}
