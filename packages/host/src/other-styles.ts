// The export styles of the person's other workspaces on this computer (0471, step 4), for a host part to offer and
// copy (WorkspaceContext.otherWorkspaces: Preview's, which may `workspaces.styles`): each workspace's .kuraa/styles/ as
// it last committed it, read only, a style's version its folder's tree (the same while the style is), never its
// working files. Only a hub that is the person's own gives them (a server's workspaces are other people's). Your own
// styles (step 5) are read the same way from your settings' store, whose `styles/` holds them.

import type { OtherWorkspaceFiles, OtherWorkspaces, OtherWorkspaceStyle, OtherWorkspaceStyleFiles } from '@kuraa-writer/host-kit';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HttpError } from './errors.js';
import { readPlain } from './feature-disk.js';
import type { HostPorts } from './host-ports.js';
import { workspaceKey, workspaceKeys } from './imports.js';
import type { WorkspacesHere } from './workspaces-here.js';

/** What another workspace's styles are read from, and yours kept in (0792 R1: its port). */
type StylesHost = Pick<HostPorts, 'dir' | 'features' | 'git' | 'refFor' | 'replaceFolder' | 'resolvePath'>;

const STYLES = '.kuraa/styles';
/** Where your own styles are in your settings' store (0471, step 5). */
export const YOUR_STYLES = 'styles';
const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** The most a style may hold, as a style file may (64 files, 32 MB). */
const MOST = { files: 64, bytes: 32 * 1024 * 1024 };

/** A workspace's last commit, on its own branch. */
const lastCommit = (host: StylesHost, folder: string) => host.git.resolve(host.refFor(`${folder}.yml`)).catch(() => null);

/**
 * A workspace's styles as it last committed them: each its id, its version, and its style.yml's text. `yours`: your
 * settings' store, whose `styles/` are your own styles.
 */
export async function stylesOf(host: StylesHost, name: string, o: { yours?: boolean } = {}): Promise<OtherWorkspaceStyle[]> {
  const folder = o.yours ? YOUR_STYLES : STYLES;
  const key = await workspaceKey(host);
  const commit = await lastCommit(host, folder);
  if (!key || !commit) return [];
  const out: OtherWorkspaceStyle[] = [];
  for (const e of await host.git.list(`${commit}:${folder}`, { mayFail: true })) {
    if (e.type !== 'tree' || !STYLE_ID.test(e.path)) continue;
    const yml = await host.git.fileAt(commit, `${folder}/${e.path}/style.yml`);
    if (yml) out.push({ workspace: key, name, id: e.path, version: e.oid, yml: yml.toString('utf8'), ...(o.yours ? { yours: true } : {}) });
  }
  return out;
}

/** A style's files in a workspace as it last committed them, and its version; null where it has no such style, or one larger than a style may be. */
export async function styleFilesOf(host: StylesHost, id: string, o: { yours?: boolean } = {}): Promise<OtherWorkspaceStyleFiles | null> {
  if (!STYLE_ID.test(id)) return null;
  const within = o.yours ? YOUR_STYLES : STYLES;
  const commit = await lastCommit(host, within);
  if (!commit) return null;
  const folder = `${within}/${id}`;
  const top = (await host.git.list(`${commit}:${within}`, { mayFail: true })).find((e) => e.type === 'tree' && e.path === id);
  if (!top) return null;
  const blobs = (await host.git.list(`${commit}:${folder}`, { recursive: true, sizes: true, mayFail: true })).filter((e) => e.type === 'blob');
  if (blobs.length > MOST.files || blobs.reduce((n, e) => n + (e.size ?? 0), 0) > MOST.bytes) return null;
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const e of blobs) {
    const data = await host.git.read(e.oid);
    files.push({ name: e.path, bytes: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) });
  }
  return { version: top.oid, files };
}

/**
 * One of your own styles kept in your settings' store (0471, step 5), in one commit: its files as given, in place of
 * those it had where `replacing`, else under its id where you have none by it, else under one with a number after it.
 * Its key, id there, and version now.
 */
export async function keepYourStyle(host: StylesHost, s: { id: string; files: { name: string; bytes: Uint8Array }[]; replacing: boolean }): Promise<{ workspace: string; id: string; version: string }> {
  if (!STYLE_ID.test(s.id)) throw new HttpError(400, `${s.id} is not a style's id`);
  if (!s.files.some((f) => f.name === 'style.yml')) throw new HttpError(400, 'A style has its style.yml');
  if (s.files.length > MOST.files || s.files.reduce((n, f) => n + f.bytes.length, 0) > MOST.bytes) throw new HttpError(413, 'It is larger than a style may be (64 files, 32 MB)');
  for (const f of s.files) if (!/^[A-Za-z0-9_][A-Za-z0-9._ -]{0,120}(?:\/[A-Za-z0-9_][A-Za-z0-9._ -]{0,120}){0,3}$/.test(f.name)) throw new HttpError(400, `${f.name} is not a name for a style's file`);
  let id = s.id;
  if (!s.replacing) for (let n = 2; existsSync(join(host.dir, YOUR_STYLES, id)); n++) id = `${s.id.slice(0, 60)}-${n}`;
  const folder = `${YOUR_STYLES}/${id}`;
  await host.replaceFolder(folder, s.files.map((f) => ({ path: `${folder}/${f.name}`, bytes: f.bytes })), { message: `Keep the style ${id} as one of yours`, by: null });
  const key = await workspaceKey(host);
  const version = (await styleFilesOf(host, id, { yours: true }))?.version;
  if (!key || !version) throw new HttpError(500, 'Your style was kept, and cannot be read back');
  return { workspace: key, id, version };
}

/** One of your own styles taken away from your settings' store, in one commit; whether it was there. */
export async function removeYourStyle(host: StylesHost, id: string): Promise<boolean> {
  if (!STYLE_ID.test(id) || !existsSync(join(host.dir, YOUR_STYLES, id))) return false;
  await host.replaceFolder(`${YOUR_STYLES}/${id}`, [], { message: `Remove the style ${id} from yours`, by: null });
  return true;
}

/** What the hub gives a workspace's host parts of its others: `ownFiles` by the feature asking (each part's context names its own). */
export type OtherWorkspacesHere = Omit<OtherWorkspaces, 'ownFiles'> & { ownFiles(feature: string): Promise<OtherWorkspaceFiles[]> };

/** Files that make no sense to read whole as a part's declared file: larger than this, left out. */
const MOST_OWN_FILE = 8 * 1024 * 1024;

/**
 * A feature's declared files (`files`, as each workspace's own settings for it name them) in the hub's other open
 * workspaces (0798), on the disk, read only: those that are there and are text, each workspace with its keys and name.
 */
export async function ownFilesOf(here: WorkspacesHere, id: string, feature: string): Promise<OtherWorkspaceFiles[]> {
  const out: OtherWorkspaceFiles[] = [];
  for (const o of here.others(id)) {
    try {
      const files: { path: string; text: string }[] = [];
      for (const path of o.host.features.declaredFiles(feature)) {
        const text = await readPlain(o.host.resolvePath(path), MOST_OWN_FILE).catch(() => null);
        if (text !== null) files.push({ path, text });
      }
      if (files.length) out.push({ keys: await workspaceKeys(o.host), name: o.name, files });
    } catch {
      // One that cannot be read (closing, say) is passed over.
    }
  }
  return out;
}

/**
 * What a workspace's host parts may read of the hub's others (0471, step 4: `WorkspaceContext.otherWorkspaces`), on the
 * person's workspaces here (0629): their export styles, as each last committed them, and your own (step 5) in your
 * settings' store, where `yours` gives the host keeping it (told, `kept`, once one is kept or taken away).
 */
export function otherStylesOver(here: WorkspacesHere, id: string, yours: { host(): StylesHost | null; kept(): void }): OtherWorkspacesHere {
  const keeping = () => {
    const h = yours.host();
    if (!h) throw new HttpError(404, 'Your settings are not kept by this host: your own styles are kept with them');
    return h;
  };
  return {
    styles: async () => {
      const h = yours.host();
      const theirs = (await Promise.all(here.others(id).map((o) => stylesOf(o.host, o.name).catch(() => [])))).flat();
      return [...(h ? await stylesOf(h, 'your styles', { yours: true }).catch(() => []) : []), ...theirs];
    },
    styleFiles: async (workspace, styleId) => {
      const h = yours.host();
      if (h && (await workspaceKeys(h)).includes(workspace)) return styleFilesOf(h, styleId, { yours: true });
      for (const o of here.others(id)) if ((await workspaceKeys(o.host)).includes(workspace)) return styleFilesOf(o.host, styleId);
      return null;
    },
    keepsYours: async () => !!yours.host(),
    ownFiles: (feature) => ownFilesOf(here, id, feature),
    keepYours: async (style) => {
      const kept = await keepYourStyle(keeping(), style);
      yours.kept();
      return kept;
    },
    removeYours: async (styleId) => {
      if (await removeYourStyle(keeping(), styleId)) yours.kept();
    },
  };
}
