import * as _kuraa_writer_format_kit from '../format-kit/index.js';
import { DocumentType, HeaderFormContext, HeaderForm } from '../format-kit/index.js';
import { EditorContext, NodeLook, HelpItem, FormatEditor } from '../prosemirror-kit/index.js';
import { Schema, NodeType, Attrs } from 'prosemirror-model';
import { Command } from 'prosemirror-state';
import { InputRule } from 'prosemirror-inputrules';

interface PandocEditorExtension {
    /**
     * A fence line typed then Enter or a space: ```` ``` ````, ```` ```lang ````, ```` ```{…} ````.
     * Return the block to make for `info`, or null for Pandoc's code block.
     */
    fence?(info: string, schema: Schema): {
        type: NodeType;
        attrs: Attrs;
    } | null;
    /** The block that runs code in a language, where the extension has one (its editor module's `chunkFor`, 0510). */
    chunkFor?(language: string, schema: Schema): {
        type: NodeType;
        attrs: Attrs;
    } | null;
    /** More key bindings, taking precedence over Pandoc's. */
    keys?(schema: Schema, ctx: EditorContext): Record<string, Command>;
    /** More typing cues, tried before Pandoc's. */
    rules?(schema: Schema): InputRule[];
    /**
     * How the editor draws its own nodes (its code blocks and chips), after Pandoc's (one with the same name replaces
     * Pandoc's): the look of 0002's hints, its type's `semantics` saying what they mean.
     */
    views?: Record<string, NodeLook>;
    /** What its cues and keys do, for the Markdown and shortcuts sheet (each of its keys should be here). */
    help?: HelpItem[];
}
/** Insert a node at the cursor, putting the cursor inside it if it holds text. */
declare const insertNode: (type: NodeType | undefined, attrs?: Attrs) => Command;
/**
 * How the editor draws Pandoc's code blocks and chips (0002's hints' look, 0428 §1): what they mean, a block's language
 * and its run, is the type's `semantics.code`. Footnotes, inline notes and their references are drawn by the editor
 * module (./notes.ts); the header's block is kept out of the page by the editor (0428 §2).
 */
declare const pandocViews: Record<string, NodeLook>;
/** A Pandoc markdown editor, optionally extended (R Markdown adds its chunks). */
declare function createPandocEditor(ext?: PandocEditorExtension): FormatEditor;
declare const pandocEditor: FormatEditor;

/** `format-pandoc.page` 1.x, a service point: format-pandoc's page service, which its page half offers (`FormatPage.services`). @since format-pandoc.page 1.0 */
declare const PANDOC_PAGE: _kuraa_writer_format_kit.ServiceToken<PandocPage>;
/**
 * format-pandoc's page service (`format-pandoc.page` 1.0): what its page half draws for a type built on Pandoc's
 * Markdown, so that the type's own page half gives them without a copy of format-pandoc's code. What it draws is
 * format-pandoc's, under its own classes and styled by its `styles`; the header's form is feature-ui's, in Pandoc's words (0766).
 * @since format-pandoc.page 1.0
 */
interface PandocPage {
    /**
     * The header's form (Settings › Document) for a document of this type, of its header's fields (Pandoc's, and the
     * type's own after them), drawn into `element` against the open document's header: a format's `headerForm`.
     */
    headerForm(type: DocumentType, element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
    /**
     * The Source view's look of Pandoc's Markdown (a CodeMirror `Extension`, the page's, or a promise of one, as it comes
     * since 0996): a format's `source`.
     */
    source(): unknown;
}

export { PANDOC_PAGE, createPandocEditor, insertNode, pandocEditor, pandocViews };
export type { PandocEditorExtension, PandocPage };
