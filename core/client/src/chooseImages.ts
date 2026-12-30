// The dialog that adds images (ImagesDialog.vue, 0108), asked for by a format's
// editor module (EditorUi.chooseImages) as ask.ts's questions are: mounted on
// its own over the page, resolving to the images to add as chosen, or null. And
// the one before large files are added to a folder (FilesDialog.vue, 0301).
import { createApp } from 'vue';
import type { ShownType } from '@kuraa-writer/kernel';
import type { ImageToAdd } from '@kuraa-writer/format-kit';
import ImagesDialog from './ImagesDialog.vue';
import FilesDialog from './FilesDialog.vue';

/** `types`: the shown types on, whose `clean` removes an image's details (0630). */
export function chooseImages(images: ImageToAdd[], types: readonly ShownType[], storage?: () => Promise<number | null>, o: { described?: boolean } = {}): Promise<ImageToAdd[] | null> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(ImagesDialog, {
      images,
      types,
      storage,
      // Added to a folder as files of their own (0209): nowhere keeps a description.
      described: o.described ?? true,
      onDone: (chosen: ImageToAdd[] | null) => {
        app.unmount();
        host.remove();
        resolve(chosen);
      },
    });
    app.mount(host);
  });
}

/** Files added come to this much: asked about first (0301). */
export const ASK_BYTES = 10 * 1024 * 1024;

/** The dialog before large files, or many, are added to a folder (FilesDialog.vue, 0301): whether to add them. */
export function confirmFiles(files: { path: string; size: number }[], storage?: () => Promise<number | null>): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.append(host);
    const app = createApp(FilesDialog, {
      files,
      storage,
      onDone: (add: boolean) => {
        app.unmount();
        host.remove();
        resolve(add);
      },
    });
    app.mount(host);
  });
}
