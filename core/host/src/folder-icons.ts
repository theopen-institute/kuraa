// A folder's icon (1131): for a folder without text of its own (one with text is drawn by its text's, 0413), an emoji or
// one of the app's icons by name, as a document's header has it. One line in a file of the folder's own, `.kuraa-icon`,
// beside its order (0093) and kept as that is: it moves with its folder, is read by those who read the folder, and goes
// when the folder goes.
import { documentIcon, iconValue } from '@kuraa-writer/kernel/icons';
import { NotAllowed } from './base/errors.js';
import { spaceForFolderFile, writeFolderFiles, type OrderHost } from './order.js';
import type { WorkspaceFiles } from './workspace-files.js';

export const FOLDER_ICON_FILE = '.kuraa-icon';

/** What git leaves around two icons chosen apart (a line's conflict): passed over, the first of them shown. */
const CONFLICT = /^(<{7}|={7}|>{7}|\|{7})/;

/** The icon a folder's file says, as a header would have it; null for none. */
export function iconIn(text: string): string | null {
  const icon = documentIcon(text.split(/\r?\n/).find((l) => l.trim() && !CONFLICT.test(l)));
  return icon && iconValue(icon);
}

/** The icons of the folders among `paths` that have one, by folder. */
export async function readFolderIcons(files: Pick<WorkspaceFiles, 'read'>, paths: readonly string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const p of paths) {
    if (!p.endsWith(`/${FOLDER_ICON_FILE}`)) continue;
    const icon = await files.read(p).then((b) => iconIn(b.toString('utf8')), () => null);
    if (icon) out[p.slice(0, -FOLDER_ICON_FILE.length - 1)] = icon;
  }
  return out;
}

/** A folder's icon set (null: none, its file removed) and committed; refused (NotAllowed) where this person may not change the folder. */
export async function writeFolderIcon(host: OrderHost, folder: string, icon: string | null): Promise<string | null> {
  const path = `${folder}/${FOLDER_ICON_FILE}`;
  if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change the icon of ${folder}/`);
  const text = icon === null ? null : `${icon}\n`;
  return writeFolderFiles(host, [{ path, text, ...(await spaceForFolderFile(host, path)) }], `Icon of ${folder}/`);
}
