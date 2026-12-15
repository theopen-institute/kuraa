import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { OpenDocumentFields, SurfaceDocument } from '../page-kit/index.js';

/**
 * What a section is given of where it is drawn. A document's section is drawn
 * again for each document opened, so `path()` is the one it was drawn for while
 * it is shown; `onDocument` tells it of that document's edits.
 */
interface InspectorHere {
    /** The open document's path; null in a workspace's section with none open. */
    path(): string | null;
    /** The open document's header (its front matter), where its format has one and it is ready. */
    header(): OpenDocumentFields | null;
    /** The open document's live view, while it is ready. */
    view: SurfaceDocument['view'];
    /** Be told when the open document is edited, or its state changes. Returns how to stop. */
    onDocument(fn: () => void): () => void;
}
/** A section of the inspector, contributed by a component (or the inspector's own). */
interface InspectorSection {
    /** Its id among the component's sections. */
    id: string;
    /** Its heading. */
    label: string;
    /** About the open document (shown while one is open, drawn again for each), or the workspace (always shown). */
    about: 'document' | 'workspace';
    /**
     * Where it goes among the others: lower first. The inspector's own: notes 40,
     * project notes 90, history 80. Absent: 50. Equal: in the order components are listed.
     */
    order?: number;
    /** Drawn shut until opened, the first time it is shown on a device; afterwards as it was left there. */
    shut?: boolean;
    /**
     * Whether it is shown for this document (a set's fields, only in a set);
     * absent: for every document. Asked as the document is opened.
     */
    shows?(path: string): boolean;
    /** Draw it into `element`; returns how to take it down. */
    mount(element: HTMLElement, here: InspectorHere): () => void;
}
/** `inspector.sections` 1.x, a contribution point: the inspector's sections (0210): a component contributes one with `contribute(SECTIONS, …)`. */
declare const SECTIONS: _kuraa_writer_feature_kit.ContributionPoint<InspectorSection>;
/** A document's notes (0210): a file of its own (0109), `chapter.md.files/notes.md`. */
declare const notesOf: (document: string) => string;
/** The workspace's notes (0210): one file at its top, hidden in the file tree as every `.kuraa-` file is. */
declare const PROJECT_NOTES = ".kuraa-notes.md";

export { PROJECT_NOTES, SECTIONS, notesOf };
export type { InspectorHere, InspectorSection };
