// Templates (docs/decisions/0200-templates.md): what makes a folder a templates
// folder, which one a file is in, and a new document's text from a template's.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown } from '@kuraa/format-pandoc';
import { fromTemplate, inTemplates, readTemplatesFile, templatesFileOf, templatesFolderOf, writeTemplatesFile } from '../src/contract.js';

describe('a templates folder', () => {
  it('is a folder with its file, never the top level', () => {
    expect(templatesFileOf('Templates')).toBe('Templates/.kuraa-templates.yml');
    expect(templatesFolderOf('Templates/.kuraa-templates.yml')).toBe('Templates');
    expect(templatesFolderOf('novel/kit/.kuraa-templates.yml')).toBe('novel/kit');
    expect(templatesFolderOf('.kuraa-templates.yml')).toBeNull();
    expect(templatesFolderOf('Templates/scene.md')).toBeNull();
  });

  it('is one unless its file says templates: false', () => {
    expect(readTemplatesFile(writeTemplatesFile())).toEqual({ templates: true });
    expect(readTemplatesFile('')).toEqual({ templates: true });
    expect(readTemplatesFile('templates: false\n')).toEqual({ templates: false });
    expect(readTemplatesFile('{ not yaml')).toEqual({ templates: true });
  });

  it('holds what is in it and in its folders, the innermost named', () => {
    const folders = ['Templates', 'Templates/people', 'novel/kit'];
    expect(inTemplates('Templates/scene.md', folders)).toBe('Templates');
    expect(inTemplates('Templates/people/hero.md', folders)).toBe('Templates/people');
    expect(inTemplates('Templates/places/', folders)).toBe('Templates');
    expect(inTemplates('novel/kit/a.md', folders)).toBe('novel/kit');
    expect(inTemplates('Templates-old/a.md', folders)).toBeNull();
    expect(inTemplates('Templates', folders)).toBeNull();
  });
});

describe('a document from a template', () => {
  it('is the template’s text with the title given, its other fields kept', () => {
    const template = '---\ntitle: Character\nlabel: Person\nstatus: To do\nkeywords: [cast]\n---\n\n## Wants\n\n## Fears\n';
    const made = fromTemplate(pandocMarkdown.title!, template, 'Ana Lima');
    expect(pandocMarkdown.title!.read(made)).toBe('Ana Lima');
    expect(pandocMarkdown.header!.read(made)).toMatchObject({ label: 'Person', status: 'To do', keywords: ['cast'] });
    expect(made).toContain('## Wants\n\n## Fears');
  });

  it('is given a header where the template has none', () => {
    const made = fromTemplate(pandocMarkdown.title!, 'Just the text.\n', 'Arrival');
    expect(pandocMarkdown.title!.read(made)).toBe('Arrival');
    expect(made).toContain('Just the text.');
  });
});
