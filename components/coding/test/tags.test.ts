import { describe, expect, it } from 'vitest';
import { codeForTag, distinctLabels, labelOf, tagKey, tagsOfLine } from '../src/tags.js';

const labels = (text: string) => tagsOfLine(text)?.map((t) => t.label) ?? null;

describe('tags written in the text (0584)', () => {
  it('reads a line of one tag, its underscores as spaces', () => {
    expect(labels('#longing')).toEqual(['longing']);
    expect(labels('#coping_strategy')).toEqual(['coping strategy']);
    expect(labels('#self-expression')).toEqual(['self-expression']);
    expect(labels('#joyful childhood memories ')).toEqual(['joyful childhood memories']);
  });

  it('reads several on a line, by each # that begins one, spaces and commas between', () => {
    expect(labels('#Social media and daily routine #Rahar Presence #Beloved Locality & Home  #Gendered Obligation ')).toEqual([
      'Social media and daily routine',
      'Rahar Presence',
      'Beloved Locality & Home',
      'Gendered Obligation',
    ]);
    expect(labels('#Social media and tiktok craze, #ma pani famous bhaihalchu')).toEqual(['Social media and tiktok craze', 'ma pani famous bhaihalchu']);
    expect(labels('#a #b,#c')).toEqual(['a', 'b', 'c']);
  });

  it('leaves out the punctuation that ends the line, and keeps a # inside a word', () => {
    expect(labels('#Helping each other out…..')).toEqual(['Helping each other out']);
    expect(labels('#learning C# basics')).toEqual(['learning C# basics']);
  });

  it('says where each tag is in the line, its # to its last character', () => {
    const text = '  #Rahar Presence #Gendered Obligation ';
    expect(tagsOfLine(text)!.map((t) => text.slice(t.from, t.to))).toEqual(['#Rahar Presence', '#Gendered Obligation']);
  });

  it('takes nothing else for tags', () => {
    expect(tagsOfLine('# A heading')).toBeNull();
    expect(tagsOfLine('## Notes')).toBeNull();
    expect(tagsOfLine('#1 on the list')).toBeNull();
    expect(tagsOfLine('Some text with #a tag in it')).toBeNull();
    expect(tagsOfLine('')).toBeNull();
    expect(tagsOfLine('#')).toBeNull();
  });

  it('finds the code a tag names, whatever its case or how its words are joined', () => {
    expect(labelOf('coping__strategy')).toBe('coping strategy');
    expect(tagKey('Coping_Strategy')).toBe(tagKey('coping strategy'));
    const codes = [{ id: 'a', label: 'Public spaces' }, { id: 'b', label: 'self-expression' }];
    expect(codeForTag(codes, 'public spaces')?.id).toBe('a');
    expect(codeForTag(codes, 'self expression')?.id).toBe('b');
    expect(codeForTag(codes, 'public space')).toBeUndefined();
  });

  it('names each code once, as first written', () => {
    expect(distinctLabels([{ label: 'longing' }, { label: 'Longing' }, { label: 'self care' }])).toEqual(['longing', 'self care']);
  });
});
