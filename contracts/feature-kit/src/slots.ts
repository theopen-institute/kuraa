// Slots (0417 §7): the points that take one contribution at a time, and which is chosen. Kuraa's own is used where
// nothing is chosen, or the one chosen is not in use; a slot with one candidate shows no choice. A workspace's slots are
// chosen in Settings › Components' Workspace tab and kept with it, in its .kuraa/features.json (under `$slots`), so everyone in it has
// the same; a device's (navigation, its pop-up menus) in its Device tab, kept on the device.
//
// Plain data: no Node, no DOM, so that both halves and the host read the same names.

/**
 * A workspace's slots, by name: the page's providers (`citing`, `search`, `openLink` and `folderText`: `shell.citing`,
 * `shell.search`, `shell.open-link`, `shell.folder-text`, 0434 §5) and the host's one-answer points (`kuraa.compile-folder`, `kuraa.send-back`, `kuraa.draft-text`,
 * `kuraa.render-links`; `folderText` is `kuraa.folder-text` too, one choice for both halves, as one feature says which
 * file is a folder's text on both, and `draftText` is `shell.new-document` too, a new document's kind).
 */
export const WORKSPACE_SLOTS = ['citing', 'search', 'openLink', 'folderText', 'compileFolder', 'sendBack', 'draftText', 'renderLinks'] as const;
export type WorkspaceSlot = (typeof WORKSPACE_SLOTS)[number];

/** A device's slots: the navigation region (by a surface's id), and the page's menus drawn another way (`popupMenus`). */
export const DEVICE_SLOTS = ['navigation', 'popupMenus'] as const;
export type DeviceSlot = (typeof DEVICE_SLOTS)[number];

/** The host's one-answer points (0417 §5), each a workspace's slot. */
export const HOST_SLOT_POINTS: { readonly [slot in WorkspaceSlot]?: string } = Object.freeze({
  compileFolder: 'kuraa.compile-folder',
  sendBack: 'kuraa.send-back',
  draftText: 'kuraa.draft-text',
  renderLinks: 'kuraa.render-links',
  folderText: 'kuraa.folder-text',
});

/**
 * What is chosen for each slot: a feature's id (for `navigation`, a surface's id). A slot not named is Kuraa's own: the
 * first in use, in the order the host lists features, where Kuraa's own come first.
 */
export type SlotChoices = { [slot: string]: string };

/** Where a workspace's choices are kept in its .kuraa/features.json: a key no feature's id can be. */
export const SLOTS_KEY = '$slots';

/** Whether a name is a workspace's slot. */
export const isWorkspaceSlot = (name: string): name is WorkspaceSlot => (WORKSPACE_SLOTS as readonly string[]).includes(name);
/** Whether a name is a device's slot. */
export const isDeviceSlot = (name: string): name is DeviceSlot => (DEVICE_SLOTS as readonly string[]).includes(name);

/** Choices as kept: each a slot's name and a string, the rest passed over. */
export function slotChoicesOf(v: unknown, slot: (name: string) => boolean): SlotChoices {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([k, x]) => slot(k) && typeof x === 'string' && x !== '')) as SlotChoices;
}

/**
 * The one of several candidates a slot uses (0417 §7): the one chosen, where it is among them; else the first (Kuraa's
 * own, listed first). `id` says what a candidate's choice names it by.
 */
export function chosenOf<T>(candidates: readonly T[], chosen: string | undefined, id: (c: T) => string): T | undefined {
  return (chosen !== undefined ? candidates.find((c) => id(c) === chosen) : undefined) ?? candidates[0];
}
