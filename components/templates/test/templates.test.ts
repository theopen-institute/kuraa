// Templates (docs/decisions/0211-templates.md): what a folder's file says (a
// templates folder, the template its new documents begin with), which templates
// folder a file is in, a new document's text from a template's, a draft's, and
// the template named for new documents following a rename and a deletion.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { inTemplates } from '../src/contract.js';
import { fillDocument, type Fills } from '../src/fill.js';
import { choiceFor, draftFrom, followRename, fromTemplate, goneWith, readTemplatesFile, settingsFolderOf, templatesFileOf, templatesFolderOf, writeTemplatesFile } from '../src/templates.js';

describe('a folder’s file', () => {
  it('is in its folder, the top level’s at the top; only a folder’s makes a templates folder', () => {
    expect(templatesFileOf('Templates')).toBe('Templates/.kuraa-templates.yml');
    expect(templatesFileOf('')).toBe('.kuraa-templates.yml');
    expect(settingsFolderOf('.kuraa-templates.yml')).toBe('');
    expect(settingsFolderOf('novel/.kuraa-templates.yml')).toBe('novel');
    expect(settingsFolderOf('novel/scene.md')).toBeNull();
    expect(templatesFolderOf('Templates/.kuraa-templates.yml')).toBe('Templates');
    expect(templatesFolderOf('novel/kit/.kuraa-templates.yml')).toBe('novel/kit');
    expect(templatesFolderOf('.kuraa-templates.yml')).toBeNull();
    expect(templatesFolderOf('Templates/scene.md')).toBeNull();
  });

  it('says templates: true for a templates folder, and new: for the template its new documents begin with', () => {
    expect(readTemplatesFile(writeTemplatesFile({ templates: true, new: null })!)).toEqual({ templates: true, new: null, shape: null });
    expect(readTemplatesFile(writeTemplatesFile({ templates: false, new: 'Templates/scene.md' })!)).toEqual({ templates: false, new: 'Templates/scene.md', shape: null });
    expect(readTemplatesFile(writeTemplatesFile({ templates: true, new: 'Templates/scene.md' })!)).toEqual({ templates: true, new: 'Templates/scene.md', shape: null });
    // Saying nothing, it is no file at all.
    expect(writeTemplatesFile({ templates: false, new: null })).toBeNull();
  });

  it('says shape: for the shape its new documents begin with, in place of a template (0591 §2)', () => {
    expect(readTemplatesFile(writeTemplatesFile({ templates: false, new: null, shape: 'survey.visit' })!)).toEqual({ templates: false, new: null, shape: 'survey.visit' });
    // One or the other: a template named wins, written or read.
    expect(readTemplatesFile(writeTemplatesFile({ templates: true, new: 'Templates/scene.md', shape: 'survey.visit' })!)).toEqual({ templates: true, new: 'Templates/scene.md', shape: null });
    expect(readTemplatesFile('new: Templates/scene.md\nshape: survey.visit\n')).toEqual({ templates: false, new: 'Templates/scene.md', shape: null });
    expect(writeTemplatesFile({ templates: false, new: null, shape: null })).toBeNull();
  });

  it('says blank: true where its new documents are blank whatever a folder above names (1111)', async () => {
    expect(readTemplatesFile(writeTemplatesFile({ templates: false, new: null, blank: true })!)).toEqual({ templates: false, new: null, shape: null, blank: true });
    expect(readTemplatesFile(writeTemplatesFile({ templates: false, new: 'Templates/scene.md', blank: true })!)).toEqual({ templates: false, new: 'Templates/scene.md', shape: null });
    // The nearest folder with a choice, blank one of them; nothing from above a templates folder.
    const files = new Map([['', { templates: false, new: 'T/top.md' }], ['novel', { templates: false, new: 'T/scene.md' }], ['novel/notes', { templates: false, new: null, blank: true as const }], ['T', { templates: true, new: null }]]);
    const from = async (folder: string) => (await choiceFor(folder, (f) => files.get(f)))?.folder ?? null;
    expect(await Promise.all(['', 'other/deep', 'novel', 'novel/act one', 'novel/notes/old', 'T', 'T/people'].map(from))).toEqual(['', '', 'novel', 'novel', 'novel/notes', null, null]);
  });

  it('says nothing where it is empty, does not parse, or says something else', () => {
    expect(readTemplatesFile('')).toEqual({ templates: false, new: null, shape: null });
    expect(readTemplatesFile('templates: false\n')).toEqual({ templates: false, new: null, shape: null });
    expect(readTemplatesFile('{ not yaml')).toEqual({ templates: false, new: null, shape: null });
    expect(readTemplatesFile('templates: yes please\nnew: 3\n')).toEqual({ templates: false, new: null, shape: null });
  });
});

describe('a templates folder', () => {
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

const FILLS: Fills = { date: '2026-12-30', name: 'Ana Lima', folder: 'Coast' };

describe('a document from a template', () => {
  const TEMPLATE = '---\ntitle: Character\nlabel: Person\nstatus: To do\nkeywords: [cast]\n---\n\n## Wants\n\n## Fears\n';

  it('is the template’s text with the title given, its other fields kept', () => {
    const made = fromTemplate(pandocMarkdown, TEMPLATE, 'Ana Lima', FILLS);
    expect(pandocMarkdown.header!.title!.read(made)).toBe('Ana Lima');
    expect(pandocMarkdown.header!.read(made)).toMatchObject({ label: 'Person', status: 'To do', keywords: ['cast'] });
    expect(made).toContain('## Wants\n\n## Fears');
  });

  it('is given a header where the template has none', () => {
    const made = fromTemplate(pandocMarkdown, 'Just the text.\n', 'Arrival', FILLS);
    expect(pandocMarkdown.header!.title!.read(made)).toBe('Arrival');
    expect(made).toContain('Just the text.');
  });

  it('begins a draft with no title, for the person to type it', () => {
    const begun = draftFrom(pandocMarkdown, TEMPLATE, FILLS);
    expect(pandocMarkdown.header!.title!.read(begun)).toBeNull();
    expect(pandocMarkdown.header!.read(begun)).toEqual({ label: 'Person', status: 'To do', keywords: ['cast'] });
    expect(begun).toContain('## Wants\n\n## Fears');
    expect(draftFrom(pandocMarkdown, 'Only text.\n', FILLS)).toContain('Only text.');
  });
});

describe('the words a template fills in', () => {
  const fill = (text: string, fills = FILLS) => fillDocument(pandocMarkdown, text, fills);

  it('are the date, the name and the folder, anywhere in what it says, the rest as it was', () => {
    expect(fill('# {{date}}\n\nBy **{{name}}**, in {{folder}}: {{weather}}.\n\n* a list\n\n| Who |\n|---|\n| {{name}} |\n'))
      .toBe('# 2026-12-30\n\nBy **Ana Lima**, in Coast: {{weather}}.\n\n* a list\n\n| Who |\n|---|\n| Ana Lima |\n');
    // A template typed in the editor: its file has the words as typed.
    const { schema } = pandocMarkdown;
    expect(fill(pandocMarkdown.serialize(schema.node('doc', null, [schema.node('paragraph', null, [schema.text('On {{date}}')])])))).toContain('On 2026-12-30');
  });

  it('are left where they are not known, and in code, whose braces are its own', () => {
    const text = 'By {{name}}, `{{name}}`.\n\n```r\ngroup_by({{name}})\n```\n\n{{< meta date >}}\n';
    expect(fill(text)).toBe(text.replace('{{name}}', 'Ana Lima'));
    expect(fill(text, { ...FILLS, name: '' })).toBe(text);
  });

  it('are written as text is: escaped in Markdown, quoted in a header', () => {
    const made = fill('---\ntitle: "{{folder}}"\nauthor: ["{{name}}"]\ndate: {{date}}\nstatus: To do # mine\n---\n\n{{folder}} by {{name}}\n', { ...FILLS, name: 'Ana "A": Lima', folder: 'Drafts *old*' });
    expect(pandocMarkdown.header!.read(made)).toEqual({ title: 'Drafts *old*', author: ['Ana "A": Lima'], date: '2026-12-30', status: 'To do' });
    expect(made).toContain('status: To do # mine');
    expect(pandocMarkdown.parse(pandocMarkdown.header!.body(made)).doc.textContent).toBe('Drafts *old* by Ana "A": Lima');
  });

  it('name a new document where they are in the template’s title', () => {
    expect(pandocMarkdown.header!.title!.read(draftFrom(pandocMarkdown, '---\ntitle: Journal {{date}}\n---\n\nToday.\n', FILLS))).toBe('Journal 2026-12-30');
    expect(pandocMarkdown.header!.title!.read(draftFrom(pandocMarkdown, '---\ntitle: Journal {{date}}\n---\n\nToday.\n', { ...FILLS, date: '' }))).toBeNull();
  });
});

describe('the template named for new documents', () => {
  it('follows it when it, or a folder it is in, is renamed or moved', () => {
    expect(followRename('Templates/scene.md', 'Templates/scene.md', 'Templates/a-scene.md')).toBe('Templates/a-scene.md');
    expect(followRename('Templates/people/hero.md', 'Templates', 'Kit')).toBe('Kit/people/hero.md');
    expect(followRename('Templates/scene.md', 'Templates/scenes', 'x')).toBe('Templates/scene.md');
    expect(followRename('Templates-old/scene.md', 'Templates', 'Kit')).toBe('Templates-old/scene.md');
  });

  it('goes when it, or a folder it is in, is deleted', () => {
    expect(goneWith('Templates/scene.md', 'Templates/scene.md')).toBe(true);
    expect(goneWith('Templates/scene.md', 'Templates')).toBe(true);
    expect(goneWith('Templates/scene.md', 'Templates/sc')).toBe(false);
  });
});
