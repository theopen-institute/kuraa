// The programs a render page runs (0300), as the hub serves them to it (the core's RENDER_TOOLS_PATH), given as the
// renderer's `page` (0426 H7: the host imports no renderer): what this host has of
// pandoc.wasm, typst.ts and Typst's fonts (where.ts: on an iPhone, the copies the app carries). Nothing else is served
// there, and nothing of anyone's: these are the programs as published.
//
//   tools.json   {programs: ['pandoc', 'typst'], fonts: [names]}: what there is
//   pandoc.wasm  pandoc
//   typst.wasm   Typst's compiler
//   typst.js     its glue, as a module sealed for the page (typst.ts: pageGlueOf)
//   fonts/NAME   one of Typst's fonts
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { RendererPage, RenderPageFile } from '@kuraa-writer/run-kit';
import { pageGlueOf } from './typst.js';
import { pandocWasm, typstParts } from './where.js';

const FONT = /^[\w.-]+\.(otf|ttf|ttc)$/i;
const fontType = (name: string) => (/\.otf$/i.test(name) ? 'font/otf' : /\.ttc$/i.test(name) ? 'font/collection' : 'font/ttf');

/** The programs this host has for the page: what it will say it has, once it has connected. */
export function renderPagePrograms(): string[] {
  return [...(pandocWasm() ? ['pandoc'] : []), ...(typstParts() ? ['typst'] : [])];
}

/** What the page may have, by name; null for anything else. */
export async function renderPageTool(name: string): Promise<RenderPageFile | null> {
  const pandoc = pandocWasm();
  const typst = typstParts();
  const fonts = typst ? (await readdir(typst.fonts).catch(() => [] as string[])).filter((n) => FONT.test(n)).sort() : [];
  if (name === 'tools.json') return { text: JSON.stringify({ programs: renderPagePrograms(), fonts }), type: 'application/json' };
  if (name === 'pandoc.wasm') return pandoc ? { file: pandoc, type: 'application/wasm' } : null;
  if (!typst) return null;
  if (name === 'typst.wasm') return { file: typst.module, type: 'application/wasm' };
  if (name === 'typst.js') return { text: await pageGlueOf(typst.glue), type: 'text/javascript' };
  const font = /^fonts\/(.+)$/.exec(name)?.[1];
  if (font && fonts.includes(font)) return { file: join(typst.fonts, font), type: fontType(font) };
  return null;
}

/** The renderer's page (kuraa.run.renderers 1.0, 0426 H7): its programs and their files. */
export const pandocPage: RendererPage = { programs: renderPagePrograms, file: renderPageTool };
