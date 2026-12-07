// The export styles of the person's other workspaces on this computer (0471, step 4), for a host part to offer and
// copy (WorkspaceContext.otherWorkspaces: Preview's, which may `workspaces.styles`): each workspace's .kuraa/styles/ as
// it last committed it, read only, a style's version its folder's tree (the same while the style is), never its
// working files. Only a hub that is the person's own gives them (a server's workspaces are other people's).

import type { OtherWorkspaceStyle, OtherWorkspaceStyleFiles } from '@kuraa-writer/host-kit';
import type { Host } from './host.js';
import { workspaceKey } from './imports.js';

const STYLES = '.kuraa/styles';
const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** The most a style may hold, as a style file may (64 files, 32 MB). */
const MOST = { files: 64, bytes: 32 * 1024 * 1024 };

/** A workspace's last commit, on its own branch. */
const lastCommit = (host: Host) => host.git.resolve(host.refFor(`${STYLES}.yml`)).catch(() => null);

/** A workspace's styles as it last committed them: each its id, its version, and its style.yml's text. */
export async function stylesOf(host: Host, name: string): Promise<OtherWorkspaceStyle[]> {
  const key = await workspaceKey(host);
  const commit = await lastCommit(host);
  if (!key || !commit) return [];
  const out: OtherWorkspaceStyle[] = [];
  for (const e of await host.git.list(`${commit}:${STYLES}`, { mayFail: true })) {
    if (e.type !== 'tree' || !STYLE_ID.test(e.path)) continue;
    const yml = await host.git.fileAt(commit, `${STYLES}/${e.path}/style.yml`);
    if (yml) out.push({ workspace: key, name, id: e.path, version: e.oid, yml: yml.toString('utf8') });
  }
  return out;
}

/** A style's files in a workspace as it last committed them, and its version; null where it has no such style, or one larger than a style may be. */
export async function styleFilesOf(host: Host, id: string): Promise<OtherWorkspaceStyleFiles | null> {
  if (!STYLE_ID.test(id)) return null;
  const commit = await lastCommit(host);
  if (!commit) return null;
  const folder = `${STYLES}/${id}`;
  const top = (await host.git.list(`${commit}:${STYLES}`, { mayFail: true })).find((e) => e.type === 'tree' && e.path === id);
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
