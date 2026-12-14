// Open in… (0527): the file open in front of you handed to another app, as it is (never a copy made from it), the way
// the device has:
//
// - `apps`: the host is on this computer and opens files (`opensFiles`, 0301): Kuraa's dialog lists the apps this
//   computer has for its kind, the default first (OpenInDialog); Windows' own Open with dialog where the system lists
//   none to the host.
// - `device`: the device offers files to its other apps (`open.file`, 0369: an iPhone's or an iPad's Open In…).
// - `share`: the device shares files (`share`, a browser's or Android's share sheet, which lists the apps that take one).
// - null: none of these (a browser on another computer than the host, without a share): not offered. Export and the
//   file's own download are there.
//
// Before the file leaves through the device, the text open here is written to it (`writeOpen`), so the other app reads
// what is on the page.
import type { Platform } from '@kuraa-writer/platform-kit';
import type { HostApi } from './api.js';
import { isMac, isWindows } from './keys.js';
import { S } from './strings.js';

export type OpenInWay = 'apps' | 'device' | 'share';

/**
 * Show in Finder (File Explorer, else in its folder): a file chosen in this computer's file manager, as a file that would
 * run is shown rather than opened (0301), and as the file list's menu offers (0768).
 */
export const showInLabel = (): string => S.openElsewhere.showIn(isMac() ? 'Finder' : isWindows() ? 'File Explorer' : null);

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** How this device opens the file at `path` in another app, or null where it cannot. */
export function openInWay(path: string, opensFiles: boolean, platform: Platform): OpenInWay | null {
  if (opensFiles) return 'apps';
  if (platform.get('open')?.file) return 'device';
  const share = platform.get('share');
  if (share?.can({ files: [{ name: nameOf(path), data: new Uint8Array() }] })) return 'share';
  return null;
}

/**
 * The file handed to the device's other apps (`device`, `share`): its open text written first, then its bytes offered.
 * Resolves once an app has it or the person closed the choice; rejects where it could not be.
 */
export async function offerToDevice(api: HostApi, path: string, platform: Platform, way: 'device' | 'share'): Promise<void> {
  await api.writeOpen(path).catch(() => undefined);
  const file = { name: nameOf(path), data: await api.rawFile(path) };
  const offer = platform.get('open')?.file;
  if (way === 'device' && offer) return offer(file);
  await platform.get('share')?.share({ files: [file] });
}
