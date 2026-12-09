// Your workspaces opened in this browser (decision 0583). In a browser signed in to a server, the seat cannot read the
// list in your settings (sealed with your settings key, 0376, 0454). Your computers seal that key to this browser as
// to any computer of yours, once it has said its box key (made from its present key, 0174, opened by your passkey):
// the page opens the key, then the list, here. The seat is given only the names and where each is, to list as it
// lists your computers' answer (0467); and, as you copy one, that one's entry. Where nothing is sealed to this browser
// yet (no computer of yours has been on since it said its box), your computers are asked, as before.
import type { HubApi, SealedForBrowser, YourWorkspace, YoursNow } from './hubApi.js';

/** What opens your settings' sealed part in this browser: the shell's (the web page's present key). */
export interface YoursOpener {
  presentBox(): Promise<{ key: string; box: string; proof: string }>;
  openSettingsKey(sealedFor: Record<string, string>): Promise<string | null>;
}

let opener: YoursOpener | null = null;

/** The shell's opener, where this page is a browser signed in to a server with a key of its person's. */
export function useYoursOpener(o: YoursOpener | null): void {
  opener = o;
}

/** A holder not heard from in a fortnight is left out where another has been (0464). */
const STALE_MS = 14 * 24 * 60 * 60 * 1000;

const utf8 = (s: string) => new TextEncoder().encode(s);
const fromHex = (h: string) => new Uint8Array(h.match(/../g)!.map((b) => parseInt(b, 16)));
const fromBase64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** What was sealed as `name` with the settings key (`v2.<iv>.<tag>.<sealed>`, the host's sealing.ts), or null where it does not open. */
export async function unsealSetting(key: CryptoKey, text: string, name: string): Promise<unknown> {
  const [v, iv, tag, sealed] = text.split('.');
  if (v !== 'v2' || !iv || !tag || sealed === undefined) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64url(iv), additionalData: utf8(name) }, key, new Uint8Array([...fromBase64url(sealed), ...fromBase64url(tag)]));
    return JSON.parse(new TextDecoder().decode(plain)) as unknown;
  } catch {
    return null;
  }
}

/** The settings key, as WebCrypto takes it. */
export const settingsKey = (hexKey: string): Promise<CryptoKey> => crypto.subtle.importKey('raw', fromHex(hexKey), 'AES-GCM', false, ['decrypt']);

/** A workspace opened here: as offered, and what the seat copies it by (its entry, and your computers holding it, the latest first). */
export interface OpenedYours extends YourWorkspace {
  entry: { src: { workspace: unknown; from: { key: string; name: string }; name: string }; also: { key: string; name: string }[] };
}

const isWorkspace = (v: unknown, id: string): v is { workspace: { id: string }; name: string } => {
  const x = v as { workspace?: { id?: unknown }; name?: unknown } | null;
  return !!x && typeof x.name === 'string' && !!x.workspace && typeof x.workspace === 'object' && x.workspace.id === id;
};

/**
 * Your workspaces as your settings list them, opened with the settings key: those the seat does not hold (`held`), not
 * deleted, held by a computer of yours (named as it said, the latest to say so first). As the host's `offered`, but for
 * what only it knows (which of your computers are connected now, and which your identity removed: those it takes off
 * the list itself).
 */
export async function openYours(key: CryptoKey, stored: SealedForBrowser['workspaces'], held: readonly string[], now = Date.now()): Promise<OpenedYours[]> {
  const out: OpenedYours[] = [];
  for (const [id, s] of Object.entries(stored)) {
    if (held.includes(id) || !s.sealed) continue;
    const entry = await unsealSetting(key, s.sealed, `workspace:${id}`);
    if (!isWorkspace(entry, id)) continue;
    let holders: { key: string; name: string; at: number }[] = [];
    for (const h of s.holders) {
      if (!h.sealed) continue;
      const says = (await unsealSetting(key, h.sealed, `holder:${id}/${h.key}`)) as { name?: unknown } | null;
      if (says && typeof says.name === 'string') holders.push({ key: h.key, name: says.name, at: h.at });
    }
    const fresh = holders.filter((h) => now - h.at < STALE_MS);
    if (fresh.length) holders = fresh;
    holders.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1));
    if (!holders.length) continue;
    const [first, ...also] = holders.map(({ key: k, name }) => ({ key: k, name }));
    out.push({ id, name: entry.name, on: holders.map((h) => h.name), entry: { src: { workspace: entry.workspace, from: first!, name: entry.name }, also } });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : 1));
}

/** The workspaces last opened here, by id: what each is copied by, given the seat only as it is copied. */
const opened = new Map<string, OpenedYours['entry']>();

/** What a workspace opened here is copied by, if it was. */
export const openedEntry = (id: string): OpenedYours['entry'] | undefined => opened.get(id);

/**
 * Your workspaces opened in this browser and listed by its seat (0583): this browser's box key said in your settings
 * first where it is not yet (asking your passkey, as the key is opened). Null where nothing is sealed to this browser
 * yet, or no opener is here: your computers are to be asked, as before.
 */
export async function openYoursHere(h: HubApi): Promise<YoursNow | null> {
  const o = opener;
  if (!o) return null;
  const sealed = await h.youSealed();
  const said = await o.presentBox();
  if (sealed.boxes[said.key] !== said.box) await h.sayBox(said);
  const mine = sealed.sealedFor[said.key];
  if (!sealed.current || !mine || mine.id !== sealed.current) return null;
  const hexKey = await o.openSettingsKey({ [said.key]: mine.sealed });
  if (!hexKey) return null;
  const list = await openYours(await settingsKey(hexKey), sealed.workspaces, sealed.held);
  opened.clear();
  for (const w of list) opened.set(w.id, w.entry);
  return h.giveOpened(list);
}
