// What is added to the workspace as it is, and what is opened outside the app (0831 R10e): a file's bytes, images and
// files added, and a file opened in this computer's own app, written out first or shown in its folder (0301, 0469,
// 0527, 0768). The host's writing.ts and open-files.ts answer them, the page's hostApi.ts asks them.
import type { ImageDetail } from '@kuraa-writer/kernel/images';
import { BYTES, coreRoute, wire } from './route.js';

/** Who added something, where the bytes are the body: a name, and an email for credit, in the query. */
export interface AddedBy {
  by?: string;
  email?: string;
}

/** An image kept beside a document (0109): its path, its address from the document, its size, and what of it was taken out (0108). */
export interface AddedImage {
  path: string;
  src: string;
  size: number;
  removed: ImageDetail[];
}

/** An image kept in a folder as a file of its own (0209). */
export interface AddedFolderImage {
  path: string;
  size: number;
  removed: ImageDetail[];
  /** The same image was in the folder already under this name: nothing was added. */
  existed: boolean;
}

/** Files kept in a folder (0297, 0301): each added (or there already), and each left out, with why. */
export interface AddedFiles {
  added: { from: string; path: string; size: number; existed: boolean }[];
  skipped: { path: string; why: string }[];
}

/** How a file would be opened in this computer's own app: in its app, or its folder shown (one that would run). */
export type OpenHow = 'app' | 'folder';

export const WRITING = {
  /** A workspace file as it is (an image to show), with its type. */
  raw: coreRoute({ method: 'GET', path: '/api/raw', query: wire<{ path: string }>(), reply: BYTES }),
  /** An image kept beside a document (201), its bytes the body. */
  image: coreRoute({ method: 'POST', path: '/api/images', query: wire<{ doc: string; name: string } & AddedBy>(), body: BYTES, reply: wire<AddedImage>() }),
  /** A file of any kind kept with a document, as one of its own (0109, 1111; 201), its bytes the body. */
  ownFile: coreRoute({ method: 'POST', path: '/api/own-files', query: wire<{ doc: string; name: string } & AddedBy>(), body: BYTES, reply: wire<{ path: string; src: string }>() }),
  /** An image kept in a folder ('' the top) as a file of its own (201; 200 where it was there already). */
  folderImage: coreRoute({ method: 'POST', path: '/api/folder-images', query: wire<{ folder: string; name: string } & AddedBy>(), body: BYTES, reply: wire<AddedFolderImage>() }),
  /**
   * Files of any kind kept in a folder ('' the top) as they are, in one commit (201 where one was added; else 200):
   * a line saying each one's path and size (and `folders`, empty ones to make), then their bytes.
   */
  folderFiles: coreRoute({ method: 'POST', path: '/api/folder-files', query: wire<{ folder: string } & AddedBy>(), body: BYTES, reply: wire<AddedFiles>() }),
} as const;

export const OPENING = {
  /**
   * A copy of a file that is not the workspace's (1152: a PDF of a library), its bytes the body, kept on this computer to
   * be opened in an app: what it is opened by (`copy`), in `path`'s place.
   */
  copy: coreRoute({ method: 'POST', path: '/api/open-copy', query: wire<{ name: string }>(), body: BYTES, reply: wire<{ copy: string }>() }),
  /** How a file would be opened (404 where the host opens no files); with `apps`, the apps that open it too (0527), or every app installed (`all`, 1131). */
  how: coreRoute({
    method: 'GET',
    path: '/api/open-file',
    query: wire<{ path?: string; copy?: string; apps?: '1' | 'all' }>(),
    reply: wire<{ how: OpenHow; apps?: { id: string; name: string; default: boolean }[]; chooser?: boolean; others?: boolean }>(),
  }),
  /** A file opened so; with `app`, in that one of the apps listed (or `chooser`, the system's own Open with dialog). */
  open: coreRoute({ method: 'POST', path: '/api/open-file', query: wire<{ path?: string; copy?: string; app?: string }>(), reply: wire<{ how: OpenHow }>() }),
  /** A text open here written to its file now (204), before its file is handed to another app (0527). */
  writeOpen: coreRoute({ method: 'POST', path: '/api/write-open', query: wire<{ path: string }>() }),
  /** A file or folder dragged out of the page into another app (0469): where it is on this computer. */
  dragOut: coreRoute({ method: 'POST', path: '/api/drag-out', query: wire<{ path: string }>(), reply: wire<{ path: string }>() }),
  /** A file, a folder or the whole workspace ('') shown in this computer's file manager (204, 0768). */
  reveal: coreRoute({ method: 'POST', path: '/api/reveal', query: wire<{ path: string }>() }),
} as const;
