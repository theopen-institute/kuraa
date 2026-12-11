// Your workspaces opened in this browser (decision 0583). In a browser signed in to a server, the seat cannot read the
// list in your settings (sealed with your settings key, 0376, 0454). Your computers seal that key to this browser as
// to any computer of yours, once it has said its box key (made from its present key, 0174, opened by your passkey):
// the page opens the key, then the list, here. The seat is given only the names and where each is, to list as it
// lists your computers' answer (0467); and, as you copy one, that one's entry. Where nothing is sealed to this browser
// yet (no computer of yours has been on since it said its box), your computers are asked, as before.
//
// And the other way: the workspaces the seat holds (joined there by a link, or copied there: a seat makes none), sealed
// here with the key as a computer of yours seals what it holds (the host's `noting`), for the seat to say in your
// settings, which it cannot open; so your computers offer them. As the list is opened here, and quietly (no passkey
// asked) as a workspace is added here.
//
// And a credential your computers share (0587), opened here as you ask, for the seat to keep for that server only: as
// if you had typed it there.
import type { HubApi, SealedForBrowser, YourWorkspace, YoursNow } from './hubApi.js';

/** What opens your settings' sealed part in this browser: the shell's (the web page's present key), and the seat's hub. */
export interface YoursOpener {
  presentBox(quiet?: boolean): Promise<{ key: string; box: string; proof: string } | null>;
  openSettingsKey(sealedFor: Record<string, string>, quiet?: boolean): Promise<string | null>;
  /** The seat's hub, for what is opened outside its list of workspaces (a credential, 0587). */
  hub?: () => HubApi | null;
}

let opener: YoursOpener | null = null;

/** The shell's opener, where this page is a browser signed in to a server with a key of its person's. */
export function useYoursOpener(o: YoursOpener | null): void {
  opener = o;
}

/** Whether this browser can open your settings' sealed part: signed in to a server, with a key of its person's. */
export const opensHere = (): boolean => !!opener?.hub;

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

const base64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** `value` sealed as `name` with the settings key, as the host's sealing.ts seals it (`v2.<iv>.<tag>.<sealed>`). */
export async function sealSetting(key: CryptoKey, value: unknown, name: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(name) }, key, utf8(JSON.stringify(value))));
  return ['v2', base64url(iv), base64url(out.subarray(out.length - 16)), base64url(out.subarray(0, out.length - 16))].join('.');
}

/** The settings key, as WebCrypto takes it. */
export const settingsKey = (hexKey: string): Promise<CryptoKey> => crypto.subtle.importKey('raw', fromHex(hexKey), 'AES-GCM', false, ['encrypt', 'decrypt']);

/** How often a holder says again that it holds a workspace (0464): once a day. */
const HOLDER_REFRESH_MS = 24 * 60 * 60 * 1000;

/** The same workspace, as far as a copy goes (the host's `sameEntry`): its records are sealed again only as the rest changes. */
const sameEntry = (a: { workspace: Record<string, unknown>; name: string }, b: { workspace: Record<string, unknown>; name: string }) =>
  a.name === b.name && (['secret', 'branch', 'genesis', 'forkedFrom'] as const).every((k) => a.workspace[k] === b.workspace[k]);

/**
 * What to say in your settings of the workspaces the seat holds (`holding`), sealed with the settings key: an entry
 * where there is none or it differs, and the seat as a holder where it is not yet, differs, or said so a day ago; none
 * for one your settings say was deleted (0545). Null where all is said. As the host's `noting`, for a seat: one you are
 * out of is left to your computers to mark.
 */
export async function noting(key: CryptoKey, stored: SealedForBrowser['workspaces'], holding: SealedForBrowser['holding'], now = Date.now()): Promise<{ workspaces: Record<string, string>; holders: { id: string; key: string; sealed: string }[] } | null> {
  const workspaces: Record<string, string> = {};
  const holders: { id: string; key: string; sealed: string }[] = [];
  for (const h of holding) {
    const id = h.workspace.id;
    const s = stored[id];
    const entry = s?.sealed ? ((await unsealSetting(key, s.sealed, `workspace:${id}`)) as { deleted?: unknown } | null) : null;
    if (entry && typeof entry.deleted === 'number') continue;
    const mine = { workspace: h.workspace as Record<string, unknown>, name: h.name };
    if (!isWorkspace(entry, id) || !sameEntry(entry as never, mine)) workspaces[id] = await sealSetting(key, { workspace: h.workspace, name: h.name }, `workspace:${id}`);
    const was = s?.holders.find((x) => x.key === h.key);
    const says = was?.sealed ? ((await unsealSetting(key, was.sealed, `holder:${id}/${h.key}`)) as { name?: unknown; signer?: unknown } | null) : null;
    if (!was || !says || says.name !== h.device || (says.signer ?? undefined) !== h.signer || now - was.at >= HOLDER_REFRESH_MS) {
      holders.push({ id, key: h.key, sealed: await sealSetting(key, { name: h.device, ...(h.signer ? { signer: h.signer } : {}) }, `holder:${id}/${h.key}`) });
    }
  }
  return Object.keys(workspaces).length || holders.length ? { workspaces, holders } : null;
}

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
const openedEntries = new Map<string, OpenedYours['entry']>();

/**
 * What a workspace is copied by, opened here: as last opened in this page, else opened now (0649: the seat's list kept
 * from before this page, or before the seat last started, so nothing opened here yet), which asks your passkey as the
 * list does. Undefined where this browser cannot open it: the seat asks your computers instead (0467).
 */
export async function openedEntryNow(h: HubApi, id: string): Promise<OpenedYours['entry'] | undefined> {
  if (openedEntries.has(id) || !opener) return openedEntries.get(id);
  try {
    await openYoursHere(h);
  } catch (e) {
    console.warn('[kuraa] your workspaces could not be opened here: your other devices are asked', e);
  }
  return openedEntries.get(id);
}

/**
 * Your workspaces opened in this browser and listed by its seat (0583): this browser's box key said in your settings
 * first where it is not yet (asking your passkey, as the key is opened). Null where nothing is sealed to this browser
 * yet, or no opener is here: your computers are to be asked, as before.
 */
export async function openYoursHere(h: HubApi): Promise<YoursNow | null> {
  const opened = await openHere(h, false);
  if (!opened) return null;
  const list = await openYours(opened.key, opened.sealed.workspaces, opened.sealed.held);
  openedEntries.clear();
  for (const w of list) openedEntries.set(w.id, w.entry);
  return h.giveOpened(list);
}

/**
 * The settings key opened here, with what the seat gave (its box key said first where it is not yet), and what the
 * seat holds said in your settings where it is not yet (`noting`). `quiet`: only where no passkey is needed for it.
 * Null where nothing is sealed to this browser yet, no opener is here, or (quiet) a passkey would be needed.
 */
async function openHere(h: HubApi, quiet: boolean, credential?: string): Promise<{ key: CryptoKey; sealed: SealedForBrowser } | null> {
  const o = opener;
  if (!o) return null;
  const sealed = await h.youSealed(credential);
  const said = await o.presentBox(quiet);
  if (!said) return null;
  if (sealed.boxes[said.key] !== said.box) await h.sayBox(said);
  const mine = sealed.sealedFor[said.key];
  if (!sealed.current || !mine || mine.id !== sealed.current) return null;
  const hexKey = await o.openSettingsKey({ [said.key]: mine.sealed }, quiet);
  if (!hexKey) return null;
  const key = await settingsKey(hexKey);
  const change = await noting(key, sealed.workspaces, sealed.holding);
  if (change) await h.noteHeld(change);
  return { key, sealed };
}

/**
 * The workspaces this seat holds said in your settings (0583), as a workspace is added here: only where your passkey
 * opened this browser's key lately (founding or copying it asked for it), so nothing more is asked of you. Else they
 * are said as you next open your workspaces here.
 */
export async function noteHereQuietly(h: HubApi): Promise<void> {
  await openHere(h, true);
}

/**
 * A credential your computers share (0587), opened in this browser with your settings key (asking your passkey, as the
 * key is opened): what the seat is to keep of it. Null where nothing is sealed to this browser yet, or they share none
 * that opens.
 */
export async function sharedCredential(name: string): Promise<{ credential: string; account: { name: string } } | null> {
  const h = opener?.hub?.();
  const opened = h ? await openHere(h, false, name) : null;
  const sealed = opened?.sealed.credential;
  if (!opened || !sealed) return null;
  const v = (await unsealSetting(opened.key, sealed, name)) as { credential?: unknown; account?: { name?: unknown } } | null;
  return v && typeof v.credential === 'string' && v.account && typeof v.account.name === 'string' ? { credential: v.credential, account: v.account as { name: string } } : null;
}
