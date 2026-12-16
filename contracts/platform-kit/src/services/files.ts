// Files handed to the device (0369, step 3): their bytes, as several of the platform's points take and give them (save,
// share, open, pick). A file for each point since 0792 R7; the kit's entry gives them all.

/** Bytes, as a page or a host has them: a `Blob` is one (anything with `arrayBuffer()`), so is a `Uint8Array`. */
export interface FileBytes {
  readonly size: number;
  readonly type: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** A file handed to the device: its name (never a path), its media type if known, its bytes. */
export interface PlatformFile {
  name: string;
  type?: string;
  data: Uint8Array | FileBytes;
}
