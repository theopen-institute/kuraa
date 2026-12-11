// The formats a standard host and client load: document types, and shown types
// (files shown as they are: a PDF, 0198; an image, 0209; an EPUB, 0460; office documents, edited by
// LibreOffice, 0219). Host and client must load the same implementations (a type's
// version is part of the room key), so both are given this list by the program that starts them (0634:
// the host has none of its own), which may give its own instead.
import type { FormatType } from '@kuraa-writer/kernel';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc/contract';
import { rmarkdown } from '@kuraa-writer/format-rmarkdown';
import { textTypes } from '@kuraa-writer/format-text';
import { pdfFile } from '@kuraa-writer/format-pdf';
import { imageFile } from '@kuraa-writer/format-image';
import { epubFile } from '@kuraa-writer/format-epub';
import { officeFile } from '@kuraa-writer/format-office';

export const standardTypes: FormatType[] = [pandocMarkdown, rmarkdown, ...textTypes, pdfFile, imageFile, epubFile, officeFile];
