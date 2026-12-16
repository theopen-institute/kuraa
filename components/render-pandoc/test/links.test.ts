// Links the host resolved before a render (0182), in pandoc's tree: to a section of a book, or their words alone; an
// autolink read as the text given (a document's title); every other link as it was.
import { describe, expect, it } from 'vitest';
import { resolveLinks } from '../src/links.js';

const str = (s: string) => ({ t: 'Str', c: s });
const space = { t: 'Space' };
const link = (inlines: unknown[], url: string, classes: string[] = []) => ({ t: 'Link', c: [['', classes, []], inlines, [url, '']] });
const para = (...inlines: unknown[]) => ({ t: 'Para', c: inlines });

describe('links resolved in the tree', () => {
  it('sends a link to its section, an autolink reading as the title given', () => {
    const tree = { blocks: [para(str('See'), space, link([str('doc:a1')], 'doc:a1', ['uri']), space, link([str('the'), space, str('storm')], 'doc:a1'))] };
    const { resolved } = resolveLinks(tree, { 'doc:a1': { to: '#kuraa-document-1', text: 'The Storm' } });
    expect(resolved).toBe(2);
    expect(tree.blocks[0]!.c).toEqual([
      str('See'), space,
      link([str('The'), space, str('Storm')], '#kuraa-document-1', ['uri']), space,
      link([str('the'), space, str('storm')], '#kuraa-document-1'),
    ]);
  });

  it('puts the words alone in the place of one that goes nowhere, an autolink its title', () => {
    const tree = { blocks: [para(link([str('doc:b2')], 'doc:b2', ['uri']), str(','), space, link([{ t: 'Emph', c: [str('harbour')] }], 'doc:b2'), str('.'))] };
    resolveLinks(tree, { 'doc:b2': { to: null, text: 'The Harbour' } });
    expect(tree.blocks[0]!.c).toEqual([str('The'), space, str('Harbour'), str(','), space, { t: 'Emph', c: [str('harbour')] }, str('.')]);
  });

  it('leaves every other link as it was, and an autolink whose document was not found as written', () => {
    const web = link([str('a site')], 'https://example.org');
    const lost = link([str('doc:zz')], 'doc:zz', ['uri']);
    const tree = { blocks: [para(web, space, lost)] };
    const before = JSON.stringify(tree);
    expect(resolveLinks(tree, {}).resolved).toBe(0);
    expect(JSON.stringify(tree)).toBe(before);
    resolveLinks(tree, { 'doc:zz': { to: null, text: null } });
    expect(tree.blocks[0]!.c).toEqual([web, space, str('doc:zz')]);
  });

  it('takes an autolink pandoc read as raw HTML (a scheme it does not know) as the link it is', () => {
    const tree = { blocks: [para(str('See'), space, { t: 'RawInline', c: ['html', '<doc:a1>'] }, space, { t: 'RawInline', c: ['html', '<b>'] })] };
    expect(resolveLinks(tree, { 'doc:a1': { to: '#kuraa-document-1', text: 'The Storm' } }).resolved).toBe(1);
    expect(tree.blocks[0]!.c).toEqual([str('See'), space, link([str('The'), space, str('Storm')], '#kuraa-document-1', ['uri']), space, { t: 'RawInline', c: ['html', '<b>'] }]);
  });

  it('finds links in notes, lists and tables alike', () => {
    const tree = { blocks: [{ t: 'BulletList', c: [[para({ t: 'Note', c: [para(link([str('doc:a1')], 'doc:a1', ['uri']))] })]] }] };
    expect(resolveLinks(tree, { 'doc:a1': { to: null, text: 'Storm' } }).resolved).toBe(1);
    expect(JSON.stringify(tree)).toContain('"Storm"');
    expect(JSON.stringify(tree)).not.toContain('doc:a1');
  });
});
