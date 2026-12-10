// The workspace's choices as its files say them (0087, 0189, 0417 §7): .kuraa/features.json, each feature's entry (on or
// off, its settings) and the workspace's slots (`$slots`), and the companion suffixes .kuraa/companions.json records;
// each read as it is, a file that is not JSON said in the log and left for whoever reads it to keep what it last read.
// Out of features.ts (0613 2F).
import { COMPANION_SUFFIX, COMPANIONS_FILE, FEATURE_ID, FEATURES_FILE, type FeatureSettings } from '@kuraa-writer/host-kit';
import type { WorkspaceSlot } from '@kuraa-writer/feature-kit';
import { readPlain } from './feature-disk.js';
import type { FeaturePort } from './features.js';

/** One entry of .kuraa/features.json. */
export type Entry = { on?: boolean } & FeatureSettings;

/** Each feature's entry in .kuraa/features.json, by its id: what is not one (the slots, `$slots`) passed over. */
export const entriesOf = (raw: Record<string, unknown>): Record<string, Entry> =>
  Object.fromEntries(Object.entries(raw).filter(([id, e]) => FEATURE_ID.test(id) && isObject(e))) as Record<string, Entry>;

/** What each of a workspace's slots does, in words, for the commit that chooses it (0417 §7). */
export const SLOT_WORDS: { readonly [slot in WorkspaceSlot]: string } = {
  citing: 'citing',
  search: 'the workspace’s search',
  openLink: 'following links',
  folderText: 'a folder’s text',
  compileFolder: 'compiling folders',
  sendBack: 'sending back what is beside an import',
  draftText: 'a new document’s text',
  renderLinks: 'links in what is rendered',
};

export const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * What .kuraa/features.json says, whole ({} where there is none): each feature's entry by its id, and the workspace's
 * slots (`$slots`); null where it is not JSON, said in the log.
 */
export async function readRaw(port: Pick<FeaturePort, 'resolvePath' | 'log'>): Promise<Record<string, unknown> | null> {
  const text = await readPlain(port.resolvePath(FEATURES_FILE));
  if (text === null) return {};
  try {
    const v = JSON.parse(text) as unknown;
    if (!isObject(v)) throw new Error('not an object');
    return v;
  } catch {
    port.log(`${FEATURES_FILE} is not valid JSON: features stay as they were last read until it is mended`);
    return null;
  }
}

/** The suffixes .kuraa/companions.json records ([] where there is none); null where it is not JSON. */
export async function readRecorded(port: Pick<FeaturePort, 'resolvePath' | 'log'>): Promise<string[] | null> {
  const text = await readPlain(port.resolvePath(COMPANIONS_FILE));
  if (text === null) return [];
  try {
    const v = JSON.parse(text) as { suffixes?: unknown };
    return Array.isArray(v.suffixes) ? v.suffixes.filter((s): s is string => typeof s === 'string' && COMPANION_SUFFIX.test(s)) : [];
  } catch {
    port.log(`${COMPANIONS_FILE} is not valid JSON: the suffixes last read are kept until it is mended`);
    return null;
  }
}
