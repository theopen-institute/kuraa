// The order Kuraa's own components are given in (0841), made from their manifests (1000 M5): each says which it comes
// after (`after`), and no list is kept. The host lists components in the order it is given their manifests, and what
// they contribute follows that order: Settings' sections, the menus, the inspector's sections, the editor's plugins
// (whose keymaps come first), a slot's first provider.
import { manifests } from '../made/manifests.js';
import type { OwnManifest } from './manifest.js';

/**
 * These components' ids in their order: each right after the one it names, with what comes after it in turn; several
 * naming the same one in the order given (their folders'). One that names none, nor is named, stands after those that
 * do. That each names one there is, and none itself through others, is checked as the lists are made
 * (dev/scripts/own-components.mjs).
 */
export function orderOf(list: readonly Pick<OwnManifest, 'id' | 'after'>[]): string[] {
  const out: string[] = [];
  const following = (id: string) => list.filter((m) => m.after === id);
  const put = (id: string) => {
    if (out.includes(id)) return;
    out.push(id);
    for (const m of following(id)) put(m.id);
  };
  const first = list.filter((m) => m.after === undefined);
  for (const m of first) if (following(m.id).length) put(m.id);
  for (const m of [...first, ...list]) put(m.id);
  return out;
}

/** Kuraa's own components' order. */
export const ORDER: readonly string[] = orderOf(manifests.map((m) => m.manifest));

const place = new Map(ORDER.map((id, i) => [id, i]));

/** A list of Kuraa's own components in their order; any other after them, as they came. */
export function placed<T>(list: readonly T[], idOf: (item: T) => string): T[] {
  const at = (item: T) => place.get(idOf(item)) ?? ORDER.length;
  return list.map((item, i) => ({ item, i })).sort((a, b) => at(a.item) - at(b.item) || a.i - b.i).map(({ item }) => item);
}
