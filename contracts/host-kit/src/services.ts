// The core's services to host halves (0403 step 3), each a service point of its own, which a part asks for by its
// token (`ctx.service(WORKSPACE_INDEX_SERVICE)`): `kuraa.linked-documents`, `.workspace-index`, `.rendered`,
// `.document-types` and `.workspaces`.
import type { DocumentType } from '@kuraa-writer/kernel';
import { servicePoint, type Json, type Person } from '@kuraa-writer/feature-kit';
import type { ReadOptions } from './host.js';

/**
 * `kuraa.linked-documents` 1.x, a service point: the core's `linked-documents` service (0191, 0196 step 10): the workspace's Markdown documents whose header names a
 * link of one of `fields` (each by its name now or before 0207, `kuraa-` before it or not): each one's path, the field,
 * what it names, and its header's fields; each header read again only when its file changes.
 */
export const LINKED_DOCUMENTS_SERVICE = servicePoint<LinkedDocumentsService>('kuraa.linked-documents', 1);
/** The core's `linked-documents` service (LINKED_DOCUMENTS_SERVICE). */
export interface LinkedDocumentsService {
  find(fields: string[]): Promise<{ path: string; field: string; value: string; fields: Record<string, unknown> }[]>;
}

/**
 * `kuraa.workspace-index` 1.x, a service point: the core's `workspace-index` service (0196 §7, step 14): the shared index of the workspace, each document's title,
 * id, header fields, headings and links (out, each resolved to a workspace path or a document's id; and in), kept as
 * its text changes (its file's, or its room's where it is open), so that no component parses every document for
 * itself. Every document of a type with a title that this device holds, parsed by its own type.
 */
export const WORKSPACE_INDEX_SERVICE = servicePoint<WorkspaceIndexService>('kuraa.workspace-index', 1);

/** A document as the workspace's index has it (WorkspaceIndexService). */
export interface IndexedDocument {
  path: string;
  /** Its title, as its type reads it; null where it has none. */
  title: string | null;
  /** The id it carries (`kuraa-document-id`, 0182), a link to it naming it by that; null where it carries none. */
  id: string | null;
  /** Its header's fields, as its type reads them. */
  fields: { [field: string]: Json };
  /** Its headings, in order: each one's level (1 the largest) and words. */
  headings: { level: number; text: string }[];
  /** What it links to, each once: the address as written, and where it goes, a document by its id or a workspace path (null where neither: the web). */
  links: { href: string; id: string | null; path: string | null }[];
  /** The workspace's files it shows, its pictures and what else is put in it as one is, by path, each once. Absent from an older core. @since kuraa.workspace-index 1.1 */
  shows?: string[];
}

/** The core's `workspace-index` service (WORKSPACE_INDEX_SERVICE). */
export interface WorkspaceIndexService {
  /** Every document indexed, as it is now. */
  documents(): Promise<IndexedDocument[]>;
  /** One document as it is now; null where it is not one indexed. */
  document(path: string): Promise<IndexedDocument | null>;
  /** The documents that link to one: by its path, or by the id it carries. */
  linksTo(path: string): Promise<IndexedDocument[]>;
}

/**
 * `kuraa.rendered` 1.x, a service point: the core's `rendered` service (0427 §5): what the core renders, as a feature sends it on (to a
 * tablet: the Devices feature), and the workspace as such a file says where it came from. A workspace part's alone: a
 * person part has none (null).
 */
export const RENDERED_SERVICE = servicePoint<RenderedService>('kuraa.rendered', 1);

/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). */
export interface PdfOrigin {
  /** The workspace, by its first commit: the same in every copy of it, shared or not. */
  workspace: string;
  /** What it is called, for people reading the PDF's properties. */
  name: string;
  /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
  path: string;
  /** The commit it was rendered at (null: none yet). */
  commit: string | null;
  /** When it was asked for (ISO 8601), as when it is sent. */
  sent: string;
}

/** A document's latest render as a PDF, as `RenderedService.pdf` gives it. */
export interface RenderedPdf {
  /** The PDF, as it was rendered. */
  pdf: Uint8Array;
  /** The document's title (its header's, else its file's name; a folder compiled, by its name), to name it elsewhere. */
  title: string;
  /** The workspace's name, for a folder of its own elsewhere. */
  workspace: string;
  /** Where it came from, to be written into it where it goes. */
  origin: PdfOrigin;
}

/** The core's `rendered` service (RENDERED_SERVICE). */
export interface RenderedService {
  /**
   * The PDF a document is sent as (0242): its latest render as a PDF (a folder compiled: its path ending in `/`, the
   * top level `/`), as it was rendered, with its title, the workspace's name and its origin (`sent` now). Rejects, in
   * words, where there is none (not rendered as a PDF yet).
   */
  pdf(path: string): Promise<RenderedPdf>;
  /** This workspace as a PDF's origin names it (its first commit); null before anything is committed. */
  workspace(): Promise<string | null>;
}

/**
 * `kuraa.document-types` 1.x, a service point: the core's service of document types on the host (0426 H6; `kuraa.document-types` 1.0 since 0434 §5, apart from the
 * page's `kuraa.formats`): a document type by its id, as this host has it among its formats (the same copy the core
 * reads and writes documents with), for a part that reads or writes text in that type without importing the format
 * (references-zotero's notes, as Pandoc Markdown). Given to every part, a person part's too.
 */
export const DOCUMENT_TYPES_SERVICE = servicePoint<DocumentTypesService>('kuraa.document-types', 1);

/** The core's service of document types on the host (DOCUMENT_TYPES_SERVICE). */
export interface DocumentTypesService {
  /** The document type by its id (`pandoc-markdown`): its `schema`, `parse` and `serialize`; null where this host has none such. */
  type(id: string): DocumentType | null;
}

/**
 * `kuraa.workspaces` 1.x, a service point: the person's workspaces on this device (0629), the hub's, for a part that
 * works across them (the system's search). A person part's alone: a workspace part has none (null), and neither has a
 * host that is not its person's own (a server's, a server device's). Reading and writing go through the same checks as the
 * workspace's own host: its paths resolved within it, never through a link, what this device's person may change.
 */
export const WORKSPACES_SERVICE = servicePoint<WorkspacesService>('kuraa.workspaces', 1);

/** A workspace on this device, as `kuraa.workspaces` lists it. */
export interface WorkspaceHere {
  /** Its id on this device's list: what the device's services open it by (`kuraa://open?workspace=…`). */
  id: string;
  /** What it is called here. */
  name: string;
  /**
   * Its keys, the same on all its devices (0415): its own ID where it has one, then `root-` and the start of its first
   * commit. None while it is not open here, or has nothing committed yet.
   */
  keys: string[];
  /** Whether it is open here now: only an open one's files are read or written. */
  open: boolean;
}

/** A document as `kuraa.workspaces` lists it: as the workspace's index has it, and what it was read as. */
export interface WorkspaceDocument extends IndexedDocument {
  /** What it was last read as (its file's size and time, or its room's text): another once it has changed. */
  stamp: string;
}

/**
 * What happened to the person's workspaces on this device (`WorkspacesService.on`): one opened, closed (the app
 * closing, or it is opened again), renamed, or taken off the list; or the person left the device (`left`: signed out,
 * or another signed in), so that what a part gave the device's own services of theirs is taken out.
 */
export type WorkspacesChange =
  | { kind: 'opened' | 'closed' | 'removed'; workspace: string }
  | { kind: 'renamed'; workspace: string; name: string }
  | { kind: 'left' };

/** The core's `workspaces` service (WORKSPACES_SERVICE). */
export interface WorkspacesService {
  /** Every workspace on this device's list, open or not, in the list's order. */
  list(): Promise<WorkspaceHere[]>;
  /**
   * Told of each change, until the part closes; a `left` is waited for (a while at most) before the person's things on
   * the device are let go of. Returns how to stop.
   */
  on(fn: (change: WorkspacesChange) => void | Promise<void>): () => void;
  /**
   * The documents of an open workspace, as its index has them now (`kuraa.workspace-index`), each with its stamp.
   * Rejects, in words, for one not open here.
   * @may workspaces.read
   */
  documents(workspace: string): Promise<WorkspaceDocument[]>;
  /**
   * A file's text in an open workspace, as its own host's parts read it (`WorkspaceContext.read`): null for what is not
   * a file of text there. `live`: a document's as its room has it now, where it is open. Rejects for a workspace not
   * open here.
   * @may workspaces.read
   */
  read(workspace: string, path: string, o?: ReadOptions & { live?: boolean }): Promise<string | null>;
  /**
   * A document's words in an open workspace, as its type reads them (its text without its markup, a paragraph a line),
   * as its room has it now where it is open; '' for one too large to read; null for what is not a document there.
   * Rejects for a workspace not open here.
   * @may workspaces.read
   */
  words(workspace: string, path: string): Promise<string | null>;
  /**
   * A file of an open workspace changed as its own host's parts change one (`WorkspaceContext.edit`): what this
   * device's person may change there, never the repository's nor the core's own files; committed there with `message`,
   * credited to `by`. Whether it changed.
   * @may workspaces.edit
   */
  edit(workspace: string, path: string, change: (text: string | null) => string | null, o: { message: string; by?: Person | null }): Promise<boolean>;
}
