// TRANSITION(1000, until 0.39): the R images a workspace may name moved from the hub's settings (rImages) into R's options (componentOptions engine-r images)
//
// Before 1000 M1, the base images a workspace may name for R besides the default were a setting of the core's
// (`rImages`, Settings › Host's textarea, --r-image). Since, they are the R engine's option (`images`, its manifest's),
// kept with the device's components' options (`componentOptions['engine-r'].images`) and drawn on R's page in Settings ›
// Components. Each image kept: added to those R's options name already, none taken away; `rImages` said no more.
import { readFile } from 'node:fs/promises';
import { absent, writeAtomic } from '../base/files.js';
import { carry } from './carry.js';

const ENGINE = 'engine-r';

/** The hub's settings as a file holds them; null where there is none, or it is not settings (the store's to say). */
async function settingsIn(file: string): Promise<Record<string, unknown> | null> {
  const text = await readFile(file, 'utf8').catch((e: unknown) => absent(e, null));
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export default carry({
  id: 'r-images-an-option',
  record: '1000',
  version: '0.37.0',
  until: '0.39',
  scope: 'device',
  what: 'moving the R images a workspace may name into R’s options (Settings › Components › R)',
  needed: async (ctx) => !!ctx.settings && !ctx.server && (await settingsIn(ctx.settings).then((s) => !!s && 'rImages' in s)),
  carry: async (ctx) => {
    const file = ctx.settings!;
    const s = await settingsIn(file);
    if (!s || !('rImages' in s)) return;
    const { rImages, ...rest } = s;
    const images = Array.isArray(rImages) ? rImages.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean) : [];
    const all = rest.componentOptions && typeof rest.componentOptions === 'object' && !Array.isArray(rest.componentOptions) ? { ...(rest.componentOptions as Record<string, Record<string, unknown>>) } : {};
    const r = { ...all[ENGINE] };
    const had = Array.isArray(r.images) ? r.images.filter((x): x is string => typeof x === 'string') : [];
    const merged = [...new Set([...had, ...images])];
    if (merged.length) all[ENGINE] = { ...r, images: merged };
    const next = Object.keys(all).length ? { ...rest, componentOptions: all } : rest;
    await writeAtomic(file, `${JSON.stringify(next, null, 2)}\n`);
  },
});
