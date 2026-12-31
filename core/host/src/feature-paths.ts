// The paths a feature names (0189), as the host takes them: worked out as they will be written, never the repository's
// nor the core's own files, and matched against the names and paths a feature declares it writes (0090, 0586). Out of
// features.ts (0613 2F).
import { posix } from 'node:path';
import { WORKSPACE_BIBLIOGRAPHY } from '@kuraa-writer/kernel';
import { COMPANIONS_FILE, FEATURES_FILE, ORDER_FILE } from '@kuraa-writer/host-kit';
import { FOLDER_ICON_FILE } from './folder-icons.js';
import { HttpError } from './base/errors.js';
import { FORMAT_FILE } from './workspaceFormat.js';

/**
 * The core's own files in .kuraa/ (0189): what is on, its suffixes, what the workspace's files must be read by, its
 * name, what runs, its bibliography. No feature writes one, whatever it declares or a name of its matches.
 */
const CORE_FILES = [FEATURES_FILE, COMPANIONS_FILE, FORMAT_FILE, '.kuraa/workspace.json', '.kuraa/run.json', WORKSPACE_BIBLIOGRAPHY];

/**
 * A path a feature gives, as the host takes it (resolvePath): slashes forward, none first, `.` and `..` worked out, so
 * what is checked is what is written (0189: `x/../.kuraa/features.json` is .kuraa/features.json). Null where it leaves
 * the workspace, or names none of its files.
 */
export function featurePath(path: string): string | null {
  const p = posix.normalize(path.replace(/\\/g, '/').replace(/^\/+/, '')).replace(/\/+$/, '');
  return p === '' || p === '.' || p === '..' || p.startsWith('../') ? null : p;
}

/** A path as a folder whose names ignore case, or drop dots and spaces at their end (macOS, Windows), takes it. */
export const asStored = (path: string) => path.split('/').map((part) => part.toLowerCase().replace(/[. ]+$/, '')).join('/');
export const CORE_STORED = new Set(CORE_FILES.map(asStored));
const FOLDERS_OWN = new Set([ORDER_FILE, FOLDER_ICON_FILE].map(asStored));
/** Whether a file, as it is stored, is one the core keeps about its folder, wherever that is: its order, its icon. */
export const isFoldersOwn = (stored: string): boolean => FOLDERS_OWN.has(stored.slice(stored.lastIndexOf('/') + 1));

/**
 * Whether a path, as featurePath gives it, is one of the core's own files (0189), however its case or the dots and
 * spaces at its end: what no part renames, deletes, writes or adds (1000 K4: `ctx.create` too), whatever its manifest
 * says. A folder's order is not one: an import adds it.
 */
export const isCoreFile = (path: string): boolean => CORE_STORED.has(asStored(path));

/**
 * A path a part changes any file at (`WorkspaceContext.edit`, `kuraa.workspaces`' `edit`), as the host will write it
 * (featurePath): never the repository's nor the core's own files (0613 L2: its list of components, run.json, a folder's
 * order), but for the workspace's bibliography, which citing is there to change (0196). Thrown, in words, for one it
 * may not change; `label`, who asks.
 */
export function editablePath(given: string, label: string): string {
  const path = featurePath(given);
  if (path === null) throw new HttpError(400, `${given} is not a file in the workspace`);
  const stored = asStored(path);
  const core = (CORE_STORED.has(stored) && stored !== asStored(WORKSPACE_BIBLIOGRAPHY)) || isFoldersOwn(stored);
  if (/^\.git(\/|$)/.test(stored) || core) throw new HttpError(403, `${label} may not change ${path}`);
  return path;
}

/** A file's name against a name a feature writes, where `*` is any characters but `/` (0090). */
export function nameMatches(pattern: string, name: string): boolean {
  if (!pattern.includes('*')) return pattern === name;
  const re = new RegExp(`^${pattern.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`);
  return re.test(name);
}

/** A workspace path against one a feature declares it keeps (`files`): each part by nameMatches (0586: `.kuraa/shapes/*.yml`). */
export function pathMatches(pattern: string, path: string): boolean {
  if (!pattern.includes('*')) return pattern === path;
  const want = pattern.split('/');
  const got = path.split('/');
  return want.length === got.length && want.every((p, i) => nameMatches(p, got[i]!));
}
