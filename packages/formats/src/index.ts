// The formats a standard host and client load: document types, and shown types
// (files shown as they are: a PDF, 0198; an image, 0209; office documents, edited by
// LibreOffice, 0219). Host and client must load the same implementations (a type's
// version is part of the room key), so both take this list; a shell or host may pass
// its own instead.
import type { FormatType } from '@kuraa/kernel';
import { pandocMarkdown } from '@kuraa/format-pandoc';
import { rmarkdown } from '@kuraa/format-rmarkdown';
import { textTypes } from '@kuraa/format-text';
import { pdfFile } from '@kuraa/format-pdf';
import { imageFile } from '@kuraa/format-image';
import { officeFile } from '@kuraa/office';

export const standardTypes: FormatType[] = [pandocMarkdown, rmarkdown, ...textTypes, pdfFile, imageFile, officeFile];
