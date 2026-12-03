// The Devices feature's contract (0146): what other components may rely on. Its client half offers the person's PDF
// links (0251, the core's until 0298) as a service in the page (`ClientFeature.services`): a feature that says it uses
// it (`uses: [PDF_LINKS_SERVICE]`) has it, while the Devices feature is in use, from `ctx.service(PDF_LINKS_SERVICE)`.

/** The PDF links, by name, as a feature asks for them (`ctx.service<PdfLinkService>(PDF_LINKS_SERVICE)`). */
export const PDF_LINKS_SERVICE = 'devices.pdf-links';

/** A PDF on a device linked to a library's file, as it stands (0251). */
export interface PdfLinkView {
  id: string;
  device: { id: string; label: string };
  /** The document on the device, and its name there. */
  document: string;
  name: string;
  source: { id: string; label: string };
  library: string;
  /** The library's item (its address) and its file's key. */
  item: string;
  file: string;
  /** in step (`at`, when last; `notWritten`, what was not and why), or stopped (`why`). */
  state: 'in-step' | 'stopped';
  why: string[];
  at: string | null;
  notWritten: string[];
  /** Its marks: written to the library, deleted there (not written again), erased here but kept there (worked on there). */
  marks: { written: number; deletedThere: number; goneHere: number };
}

/** A library's file a PDF on a device is (the same bytes), and whether marks may be written to it (0251). */
export interface PdfLinkMatch {
  source: string;
  /** What people call the source: 'Zotero'. */
  sourceLabel: string;
  library: string;
  libraryName: string;
  item: string;
  file: string;
  title: string;
  /** Why marks may not be written to the library now, in words; null where they may. */
  mayWrite: string | null;
}

/** A PDF of a library's and its place on a device: which library, item and file, and which device (and document there). */
export interface PdfLinkTarget {
  device: string;
  source: string;
  library: string;
  item: string;
  file: string;
}

/**
 * The person's PDF links (0251): a library's PDF sent clean to a device, or one there already linked, and what is
 * marked on it there written to the library as its own annotations, one way, while Kuraa runs. Each rejects, saying
 * why, where it cannot be (not paired, no key, writing marks to that library off, not the same file).
 */
export interface PdfLinkService {
  /** Every link, as it stands. */
  list(): Promise<PdfLinkView[]>;
  /** The library's PDF sent to the device as it is, into the device's folder for the library, and linked. */
  send(target: PdfLinkTarget): Promise<PdfLinkView>;
  /** A PDF on the device (`document`) linked to the library's file: only where they are the same file. */
  link(target: PdfLinkTarget & { document: string }): Promise<PdfLinkView>;
  /** What is marked on a PDF on the device written to the library once, nothing linked (0191's copy). */
  copy(target: PdfLinkTarget & { document: string }): Promise<{ written: number; notWritten: string[] }>;
  /** The library's file a PDF on the device is (by its bytes); null where none of the person's libraries has it. */
  match(device: string, document: string): Promise<PdfLinkMatch | null>;
  /** A link kept in step now (one stopped tried again). */
  keep(id: string): Promise<PdfLinkView>;
  /** A link ended; what was written stays in the library. */
  unlink(id: string): Promise<void>;
  /** Be told when links were made or ended here, or kept in step. Returns how to stop. */
  onChange(fn: () => void): () => void;
}
