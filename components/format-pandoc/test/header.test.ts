// A document's header changed by its fields (0096): only those named, the rest
// of the header and the document as they were.
import { describe, expect, it } from 'vitest';
import { Schema } from 'prosemirror-model';
import { pandocMarkdown } from '../src/index.js';
import { pandocHeader, pandocHeaderBlock, withHeaderFields } from '../src/header.js';

describe('header fields set in a document’s text', () => {
  it('sets and takes away fields, keeping the rest of the header, its comments, and the text', () => {
    const doc = '---\ntitle: The harbour # kept\nstatus: Draft\n---\n\nBoats.\n';
    expect(withHeaderFields(doc, { synopsis: 'They arrive.', status: 'Done' })).toBe('---\ntitle: The harbour # kept\nstatus: Done\nsynopsis: They arrive.\n---\n\nBoats.\n');
    expect(withHeaderFields(doc, { status: null })).toBe('---\ntitle: The harbour # kept\n---\n\nBoats.\n');
    expect(withHeaderFields(doc, { status: 'Draft' })).toBe(doc);
  });

  it('makes a header where there is none, and takes it away when it is left with no fields', () => {
    expect(withHeaderFields('Just text.\n', { label: 'Scene' })).toBe('---\nlabel: Scene\n---\n\nJust text.\n');
    expect(withHeaderFields('---\nlabel: Scene\n---\n\nJust text.\n', { label: '' })).toBe('Just text.\n');
  });

  it("renames a field Kuraa keeps for itself where it is, written by its name now (0207)", () => {
    const doc = '---\ntitle: The Storm\ndocument-id: k7f3q2ab # its id\nstatus: Draft\n---\n\nRain.\n';
    expect(withHeaderFields(doc, { 'document-id': null, 'kuraa-document-id': 'zz99yy88' })).toBe('---\ntitle: The Storm\nkuraa-document-id: zz99yy88\nstatus: Draft\n---\n\nRain.\n');
    // Where the header has it by its name now already, that is set and the name before taken away.
    expect(withHeaderFields('---\ndocument-id: a\nkuraa-document-id: b\n---\n', { 'document-id': null, 'kuraa-document-id': 'c' })).toBe('---\nkuraa-document-id: c\n---\n');
    // Taken away by both names.
    expect(withHeaderFields(doc, { 'kuraa-document-id': null, 'document-id': null })).toBe('---\ntitle: The Storm\nstatus: Draft\n---\n\nRain.\n');
    // Only a field taken away by its name before is renamed: written by both, each is set.
    expect(withHeaderFields('---\ndocument-id: a\n---\n', { 'kuraa-document-id': 'b' })).toBe('---\ndocument-id: a\nkuraa-document-id: b\n---\n');
  });

  it('keeps Windows line ends, and refuses a header that does not parse', () => {
    expect(withHeaderFields('---\r\ntitle: A\r\n---\r\nText\r\n', { status: 'Done' })).toBe('---\r\ntitle: A\r\nstatus: Done\r\n---\r\nText\r\n');
    expect(() => withHeaderFields('---\ntitle: [unclosed\n---\nText\n', { status: 'x' })).toThrow(/not valid YAML/);
  });

  it('reads the fields by name: none where there is no header, null where it cannot be read as fields (0123)', () => {
    expect(pandocHeader.read('---\ntitle: The harbour\ntarget-words: 1200\nkeywords: [a, b]\n---\n\nText.\n')).toEqual({ title: 'The harbour', 'target-words': 1200, keywords: ['a', 'b'] });
    expect(pandocHeader.read('No header.\n')).toEqual({});
    expect(pandocHeader.read('---\n---\nText\n')).toEqual({});
    expect(pandocHeader.read('---\ntitle: [unclosed\n---\n')).toBeNull();
    expect(pandocHeader.read('---\n- a list\n---\n')).toBeNull();
    expect(pandocHeader.write).toBe(withHeaderFields);
  });
});

describe('a document’s body apart from its header (header.body, header.withBody: format contract 1.3)', () => {
  it('gives the text after the header, the blank lines after it taken away; the whole text where there is none', () => {
    expect(pandocHeader.body!('---\ntitle: The harbour\n---\n\nBoats.\n')).toBe('Boats.\n');
    expect(pandocHeader.body!('﻿---  \r\ntitle: x\r\n...\r\n\r\nBoats.\r\n')).toBe('Boats.\r\n');
    expect(pandocHeader.body!('Just text.\n')).toBe('Just text.\n');
    expect(pandocHeader.body!('---\ntitle: x\n---')).toBe('');
  });

  it('puts a body after the header as written, a blank line between; the body alone where there is none', () => {
    const doc = '---\ntitle: The harbour # kept\nkuraa-reference-note: zotero://n/1\n---\n\nBoats.\n';
    expect(pandocHeader.withBody!(doc, 'Ships.\n')).toBe('---\ntitle: The harbour # kept\nkuraa-reference-note: zotero://n/1\n---\n\nShips.\n');
    expect(pandocHeader.withBody!('---\r\ntitle: x\r\n---\r\nOld.\r\n', 'New.\r\n')).toBe('---\r\ntitle: x\r\n---\r\n\r\nNew.\r\n');
    expect(pandocHeader.withBody!('---\ntitle: x\n---', 'New.\n')).toBe('---\ntitle: x\n---\n\nNew.\n');
    expect(pandocHeader.withBody!('Old.\n', 'New.\n')).toBe('New.\n');
    expect(pandocHeader.body!(pandocHeader.withBody!(doc, 'Ships.\n'))).toBe('Ships.\n');
  });
});

// 0902: the title is typed in a field of its own, which took none of the text's smart punctuation: “zero words".
describe('a quotation mark typed in the title', () => {
  const schema = new Schema({ nodes: { doc: { content: 'block+' }, front_matter: { group: 'block', content: 'text*' }, text: {} } });
  const block = pandocHeaderBlock(schema);

  it('is made the document language’s, opening or closing by what comes before it, as in the text', () => {
    expect(block.typed!('Saying ', '"', null)).toBe('“');
    expect(block.typed!('Saying “zero words', '"', 'en')).toBe('”');
    expect(block.typed!('Saying ', '"', 'de')).toBe('„');
    expect(block.typed!('Mateo', "'", 'en')).toBe('’');
  });

  it('leaves any other character, and a quotation mark in Markdown not yet text, as typed', () => {
    expect(block.typed!('Saying ', 'a', 'en')).toBeNull();
    expect(block.typed!('Saying `code', '"', 'en')).toBeNull();
  });
});

describe('what someone rendering a document themselves gives Pandoc (1157)', () => {
  it('is the workspace’s bibliography, then the header’s own files, each as a shell reads it', () => {
    const byHand = pandocMarkdown.header!.byHand!;
    expect(byHand({}, '../.kuraa/references.json')).toBe('--citeproc --bibliography=../.kuraa/references.json');
    expect(byHand({ bibliography: ['own.bib', "Ana's works.bib"] }, '.kuraa/references.json')).toBe("--citeproc --bibliography=.kuraa/references.json --bibliography=own.bib --bibliography='Ana'\\''s works.bib'");
  });
});
