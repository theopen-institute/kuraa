// What a page offers of the platform's services by itself (0369, step 3): only what a web standard really does, never
// a stand-in. An app's own (its report, `window.kuraaPlatform`) comes first; this where it gives none.
//
//   save    the page's download (`<a download>`): a browser's downloads; the desktop app asks where with its save
//           dialog, the iOS app offers it in the share sheet (Save to Files…), each catching it
//   share   `navigator.share`, where the browser has it (Safari, Chromium on Windows, ChromeOS and Android); none else
//   open    an address in a window of its own (`window.open`): a browser's tab; the desktop app and the iOS app open
//           it in the system's browser (or its own app). A file in another app: none (saved instead)
import { bytesOf, type FileBytes, type OpenService, type PlatformFile, type PlatformServices, type SaveService, type Shared, type ShareService } from '@kuraa/feature-kit/platform';

/** A file's bytes as a Blob, of its type. */
async function blobOf(f: PlatformFile): Promise<Blob> {
  if (typeof Blob !== 'undefined' && (f.data as FileBytes) instanceof Blob) return f.type && (f.data as Blob).type !== f.type ? new Blob([f.data as Blob], { type: f.type }) : (f.data as Blob);
  return new Blob([(await bytesOf(f.data)) as Uint8Array<ArrayBuffer>], { type: f.type ?? '' });
}

/** Its own name, never a path. */
const nameOf = (name: string) => name.slice(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1) || 'Download';

export const webSave: SaveService = {
  async save(f) {
    const url = URL.createObjectURL(await blobOf(f));
    const a = document.createElement('a');
    a.href = url;
    a.download = nameOf(f.name);
    document.body.append(a);
    a.click();
    a.remove();
    // Long enough for a save dialog to be answered before the bytes go.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

/** What the browser's share is given: its own Files, from ours. */
const shareData = async (what: Shared): Promise<ShareData> => ({
  ...(what.title !== undefined ? { title: what.title } : {}),
  ...(what.text !== undefined ? { text: what.text } : {}),
  ...(what.url !== undefined ? { url: what.url } : {}),
  ...(what.files?.length ? { files: await Promise.all(what.files.map(async (f) => new File([await blobOf(f)], nameOf(f.name), { type: f.type ?? '' }))) } : {}),
});

/** The browser's share, where it has one. */
export function webShare(nav: Navigator | undefined = typeof navigator === 'undefined' ? undefined : navigator): ShareService | null {
  if (!nav || typeof nav.share !== 'function') return null;
  return {
    can(what) {
      if (!what.files?.length) return true;
      // Whether it shares files of these kinds: asked with empty ones of each name and type.
      if (typeof nav.canShare !== 'function') return false;
      try {
        return nav.canShare({ files: what.files.map((f) => new File([], nameOf(f.name), { type: f.type ?? '' })) });
      } catch {
        return false;
      }
    },
    async share(what) {
      try {
        await nav.share(await shareData(what));
        return true;
      } catch (e) {
        // The person closed it without sharing.
        if (e instanceof DOMException && e.name === 'AbortError') return false;
        throw e;
      }
    },
  };
}

export const webOpen: OpenService = {
  link(url) {
    window.open(url, '_blank', 'noopener');
  },
};

/** What the page offers by itself. */
export function webPlatform(): Partial<PlatformServices> {
  const share = webShare();
  return { save: webSave, open: webOpen, ...(share ? { share } : {}) };
}
