// What a component fetches when it is first needed, and keeps once per computer (0135: pandoc, Typst; 0219: LibreOffice;
// 0254: Kokoro's model): declared by a renderer or a format service (run-kit's `downloads`), and by a feature's host
// part (`HostFeature.downloads`, 0427 §5). The core lists each with the tools (Settings › Components), fetches it when
// asked, one download of each at a time for the whole computer, and removes it; a feature's parts read how one stands
// and start it (`ctx.download(id)`). Plain data: no Node, no DOM.

/**
 * Something a component fetches when it is first needed (0135), kept once per computer.
 * @since kuraa.host.downloads 1.0
 */
export interface Download {
  /**
   * A short id: 'pandoc'. A render's `needs` names it; the same id is one download, whoever declares it. A component
   * from elsewhere names its own under its publisher, as its feature's id is (`acme.model`), and may take no other's
   * (1000 K10).
   */
  id: string;
  /** Its name, as people know it: 'pandoc'. */
  label: string;
  /** A sentence on what it is for (the Components panel). */
  description: string;
  version: string;
  /** Roughly how much it downloads, in bytes. */
  downloadBytes: number;
  /** Whether it is on this computer: its size there and when it came, or null. */
  present(): Promise<{ size: number; at: string } | null>;
  /** Fetch it (checked), saying how far it has come, in plain words. */
  fetch(o: { progress(message: string): void; signal?: AbortSignal }): Promise<void>;
  /** Remove what was fetched (a copy something else carries stays). */
  remove(): Promise<void>;
  /**
   * Where one of its files that pages may load is on this computer, while it is (0475: a block renderer's library,
   * loaded as a script from the page's own origin): its whole path, or null (not one it serves, or not here). The host
   * serves such a file at `downloads/<id>/<file>` beside the page, to anyone who asks for it, without the workspace's
   * token: only what is public anyway (a library's code), never anything of the person's. A file's name is plain: letters,
   * digits, `.`, `-`, `_`, ending `.js`, `.mjs`, `.css`, `.wasm` or `.json`. A download that is `data` serves no code
   * (`.js`, `.mjs`, `.wasm`: 1000 K10), whatever this answers.
   * @since kuraa.host.downloads 1.1
   */
  served?(file: string): Promise<string | null>;
  /**
   * Whether it is data alone, nothing in it run as code (0812: Kokoro's model, its voices, misaki's dictionaries): fetched
   * even on a device where code may not be (an iPhone app, which may download no code), where the rest is refused.
   * @since kuraa.host.downloads 1.2
   */
  data?: boolean;
}

/**
 * A file's name as a download serves one to pages (`Download.served`): plain, of a kind a page loads.
 * @since kuraa.host.downloads 1.1
 */
export const SERVED_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(?:js|mjs|css|wasm|json)$/;

/**
 * A download's id (`Download.id`, as a feature declares one): lowercase words, digits and dashes, after its publisher's
 * name and a dot for a component from elsewhere (`acme.model`, as `FEATURE_ID`; 1000 K10), which kuraa.host.downloads
 * takes since 1.3.
 * @since kuraa.host.downloads 1.0
 */
export const DOWNLOAD_ID = /^(?:[a-z][a-z0-9-]{0,40}\.)?[a-z0-9][a-z0-9-]{0,60}$/;

/**
 * How a download stands on this computer (`GivenDownload.state`).
 * @since kuraa.host.downloads 1.0
 */
export interface DownloadState {
  /** `absent`: not on this computer; `downloading` or `removing`: under way; `ready`: on this computer. */
  state: 'absent' | 'downloading' | 'removing' | 'ready';
  /** How far one under way has come, in plain words; null where none is. */
  progress: string | null;
  /** Why the last try to fetch it failed; null where none did. */
  error: string | null;
  /** Why nothing is fetched on this device (a phone's: 0221 step 8), where it is not here; null where it may be. */
  unavailable: string | null;
  /** Roughly how much it fetches, in bytes (its `downloadBytes`): what a part says it would download. */
  bytes: number;
}

/**
 * One of its downloads as a feature's part has it (`ctx.download(id)`): how it stands, and fetching it.
 * @since kuraa.host.downloads 1.0
 */
export interface GivenDownload {
  readonly id: string;
  /** How it stands on this computer now. */
  state(): Promise<DownloadState>;
  /**
   * Fetch it, or join its download under way (one at a time for the whole computer, whoever asked): resolves once it
   * is on this computer, rejects, saying why, where it could not be (refused on this device, failed, being removed).
   */
  fetch(): Promise<void>;
}
