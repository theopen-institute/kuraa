// The formats a standard host and client load: document types, and shown types
// (0198: files shown as they are, a PDF). Host and client must load the same
// implementations (a type's version is part of the room key), so both take this
// list; a shell or host may pass its own instead.
import type { FormatType } from '@kuraa/kernel';
import { pandocMarkdown } from '@kuraa/format-pandoc';
import { rmarkdown } from '@kuraa/format-rmarkdown';
import { textTypes } from '@kuraa/format-text';
import { pdfFile } from '@kuraa/format-pdf';

export const standardTypes: FormatType[] = [pandocMarkdown, rmarkdown, ...textTypes, pdfFile];
