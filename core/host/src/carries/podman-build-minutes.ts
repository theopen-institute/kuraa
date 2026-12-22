// TRANSITION(1000, until 0.39): Podman's longest build kept in ms (componentOptions env-podman buildTimeoutMs) kept in minutes (buildMinutes)
//
// 1000 M1 first gave the longest an environment's build may take as `buildTimeoutMs`, and Podman's page drew it in ms; the
// owner settled on minutes (2026-12-21). The value kept means the same after: its ms in minutes, a part of one kept, the
// least now a minute. One set in minutes already is left.
import { readFile } from 'node:fs/promises';
import { absent, writeAtomic } from '../base/files.js';
import { carry } from './carry.js';

const ENVIRONMENT = 'env-podman';

type Kept = Record<string, unknown> & { componentOptions: Record<string, Record<string, unknown>> };

/** The hub's settings, where they keep Podman's longest build in ms; null where they do not (or are not settings: the store's to say). */
async function inMs(file: string): Promise<Kept | null> {
  const text = await readFile(file, 'utf8').catch((e: unknown) => absent(e, null));
  if (text === null) return null;
  try {
    const v = JSON.parse(text) as Partial<Kept> | null;
    const mine = v?.componentOptions?.[ENVIRONMENT];
    return mine && typeof mine === 'object' && 'buildTimeoutMs' in mine ? (v as Kept) : null;
  } catch {
    return null;
  }
}

export default carry({
  id: 'podman-build-minutes',
  record: '1000',
  version: '0.37.0',
  until: '0.39',
  scope: 'device',
  what: 'keeping the longest build of an environment (Settings › Components › Podman) in minutes',
  needed: async (ctx) => !!ctx.settings && !ctx.server && (await inMs(ctx.settings)) !== null,
  carry: async (ctx) => {
    const s = await inMs(ctx.settings!);
    if (!s) return;
    const { buildTimeoutMs: ms, ...rest } = s.componentOptions[ENVIRONMENT]!;
    const mine = 'buildMinutes' in rest || typeof ms !== 'number' ? rest : { ...rest, buildMinutes: Math.max(1, ms / 60_000) };
    const { [ENVIRONMENT]: _was, ...others } = s.componentOptions;
    const all = Object.keys(mine).length ? { ...others, [ENVIRONMENT]: mine } : others;
    const { componentOptions: _, ...settings } = s;
    await writeAtomic(ctx.settings!, `${JSON.stringify(Object.keys(all).length ? { ...settings, componentOptions: all } : settings, null, 2)}\n`);
  },
});
