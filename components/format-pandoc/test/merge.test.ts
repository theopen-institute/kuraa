// Merging documents by blocks and words; conflicts kept as conflict blocks.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diff3, hunksBy, matchesBy, mergeLines, type MergeSide } from '@kuraa-writer/kernel';
import { conflictBlock, countConflicts, pandocMarkdown } from '../src/index.js';
import { parseDocument } from 'yaml';

const sides: [MergeSide, MergeSide] = [{ by: 'Ada', commit: '3f2c1e0aaaa' }, { by: 'Bo', commit: '9a41d7bbbbb' }];
const merge = (o: string, a: string, b: string) => pandocMarkdown.merge!(o, a, b, sides);
const doc = (...paras: string[]) => `${paras.join('\n\n')}\n`;

describe('diff3', () => {
  it('takes changes from either side and reports overlapping ones', () => {
    expect(diff3([1, 2, 3], [1, 9, 3], [1, 2, 3, 4])).toEqual([{ ok: [1, 9, 3, 4] }]);
    expect(diff3([1, 2, 3], [1, 8, 3], [1, 9, 3])).toEqual([{ ok: [1] }, { conflict: { base: [2], a: [8], b: [9] } }, { ok: [3] }]);
    expect(diff3([1, 2], [1, 7, 2], [1, 7, 2])).toEqual([{ ok: [1, 7, 2] }]);
  });

  it('merges lines as git does, with markers for conflicts', () => {
    expect(mergeLines('a\nb\nc\n', 'A\nb\nc\n', 'a\nb\nC\n', sides)).toEqual({ text: 'A\nb\nC\n', conflicts: 0 });
    expect(mergeLines('a\n', 'x\n', 'y\n', sides)).toEqual({ text: '<<<<<<< Ada (3f2c1e0)\nx\n||||||| original\na\n=======\ny\n>>>>>>> Bo (9a41d7b)\n', conflicts: 1 });
  });

  it('tells items apart by a key, and says where one side changed the base (0247)', () => {
    const o = [{ k: 'a' }, { k: 'b' }, { k: 'c' }];
    const x = [{ k: 'a' }, { k: 'B' }, { k: 'c' }, { k: 'd' }];
    expect(diff3(o, x, [{ k: 'a' }, { k: 'b' }, { k: 'c' }], (v) => v.k).map((c) => ('ok' in c ? c.ok.map((v) => v.k) : 'conflict'))).toEqual([['a', 'B', 'c', 'd']]);
    expect([...matchesBy(o, x, (v) => v.k)]).toEqual([0, -1, 2]);
    expect(hunksBy(o, x, (v) => v.k)).toEqual([{ base: [1, 1], other: [1, 1] }, { base: [3, 0], other: [3, 1] }]);
  });

  it('merges long files quickly, changed far apart on both sides', () => {
    // Too long for the table of common subsequences (it would need gigabytes), and
    // long unchanged runs once overflowed the stack.
    const lines = Array.from({ length: 300_000 }, (_, i) => `${i},value ${i}\n`);
    const a = ['first\n', ...lines.slice(1, -1), 'last\n'].join('');
    const b = [...lines.slice(0, 150_000), 'middle\n', ...lines.slice(150_000)].join('');
    const merged = mergeLines(lines.join(''), a, b, sides);
    expect(merged.conflicts).toBe(0);
    expect(merged.text).toBe(['first\n', ...lines.slice(1, 150_000), 'middle\n', ...lines.slice(150_000, -1), 'last\n'].join(''));
  });
});

describe('merging documents', () => {
  const base = doc('# Notes', 'One.', 'Two.', 'Three.', 'Four.');

  it('merges changes to different paragraphs, and to different words of one', () => {
    expect(merge(base, doc('# Notes', 'One!', 'Two.', 'Three.', 'Four.'), doc('# Notes', 'One.', 'Two.', 'Three.', 'Four!'))).toEqual({
      text: doc('# Notes', 'One!', 'Two.', 'Three.', 'Four!'), conflicts: 0,
    });
    const p = 'The samples were collected in spring. They were dried.';
    expect(merge(doc(p), doc(p.replace('spring', 'early spring')), doc(p.replace('dried', 'frozen'))).text)
      .toBe(doc('The samples were collected in early spring. They were frozen.'));
  });

  it('merges two changes to one paragraph written without spaces, not as a conflict (0158)', () => {
    // Both in one sentence, between the same punctuation.
    const p = '潮の満ち引きを一年間測った。';
    expect(merge(doc(p), doc(p.replace('一年間', '二年間')), doc(p.replace('測った', '記録した')))).toEqual({
      text: doc('潮の満ち引きを二年間記録した。'), conflicts: 0,
    });
    const t = 'เราวัดน้ำขึ้นน้ำลงหนึ่งปี';
    expect(merge(doc(t), doc(t.replace('หนึ่ง', 'สอง')), doc(`ทีม${t}`)).text).toBe(doc('ทีมเราวัดน้ำขึ้นน้ำลงสองปี'));
  });

  it('keeps both versions in a conflict block when the same words changed differently', () => {
    const r = merge(base, doc('# Notes', 'One.', 'Two, said Ada.', 'Three.', 'Four.'), doc('# Notes', 'One.', 'Two, said Bo.', 'Three.', 'Four!'));
    expect(r.conflicts).toBe(1);
    expect(r.text).toBe(doc(
      '# Notes', 'One.',
      ':::: {.conflict}\n::: {.version by="Ada" commit="3f2c1e0"}\nTwo, said Ada.\n:::\n\n::: {.version by="Bo" commit="9a41d7b"}\nTwo, said Bo.\n:::\n\n::: {.original}\nTwo.\n:::\n::::',
      'Three.', 'Four!',
    ));
    // The conflict block is a document Pandoc and the editor read: a div of the two versions and what they started from.
    const parsed = pandocMarkdown.parse(r.text);
    const block = parsed.doc.child(2);
    expect(block.type.name).toBe('fenced_div');
    expect(block.childCount).toBe(3);
    expect(block.child(1).textContent).toBe('Two, said Bo.');
    expect(block.child(2).textContent).toBe('Two.');
    expect(countConflicts(r.text)).toBe(1);
  });

  it('keeps blocks both sides put in at one place, beside each other, the same whichever side is first (0892)', () => {
    expect(merge(doc('One.'), doc('One.', 'Bo’s.'), doc('One.', 'Ada’s.'))).toEqual({ text: doc('One.', 'Ada’s.', 'Bo’s.'), conflicts: 0 });
    expect(merge(doc('One.'), doc('One.', 'Ada’s.'), doc('One.', 'Bo’s.'))).toEqual({ text: doc('One.', 'Ada’s.', 'Bo’s.'), conflicts: 0 });
    // What both put in alike comes once, what each alone put in beside it.
    expect(merge(doc('One.'), doc('One.', 'Both.', 'Ada’s.'), doc('One.', 'Both.', 'Bo’s.')).text).toBe(doc('One.', 'Both.', 'Ada’s.', 'Bo’s.'));
    // A paragraph both changed, merged by its words, with what each put in after it.
    const o = '---\ntitle: Study\n---\n\nHere is some text\n\nI can connect and type this is \n';
    const ada = '---\ntitle: Study\n---\n\nHere is some text\n\nI can connect and type this is\n\n```dagitty\ndag {\nx -> y\n}\n```\n\n```{r}\nc(1, 2) * 4\n```\n';
    const bo = '---\ntitle: Study\n---\n\nHere is some text\n\nI can connect and type\n\n# Trolley bus\n\n```dagitty\n```\n';
    const want = '---\ntitle: Study\n---\n\nHere is some text\n\nI can connect and type\n\n# Trolley bus\n\n```dagitty\n```\n\n```dagitty\ndag {\nx -> y\n}\n```\n\n```{r}\nc(1, 2) * 4\n```\n';
    expect(merge(o, ada, bo)).toEqual({ text: want, conflicts: 0 });
    expect(pandocMarkdown.merge!(o, bo, ada, [sides[1], sides[0]])).toEqual({ text: want, conflicts: 0 });
    // Where the paragraph's words clash, the place stays a conflict, as before.
    expect(merge(o, ada.replace('type this is', 'type that was'), bo.replace('I can connect and type\n', 'I cannot type\n')).conflicts).toBe(1);
  });

  it('has once a block both sides put in that one of them typed on in, the longer, whichever side is first (1142)', () => {
    const both = (a: string, b: string) => {
      const r = merge(doc('One.'), a, b);
      expect(pandocMarkdown.merge!(doc('One.'), b, a, [sides[1], sides[0]])).toEqual(r);
      expect(r.conflicts).toBe(0);
      return r.text;
    };
    // As the people sim had it: typed on in on one side, more put in after it on the other.
    const said = 'Nobody in the village spoke.';
    expect(both(doc('One.', 'Both.', `${said}Our survey agreed.`), doc('One.', 'Both.', said, 'Everyone left.', 'It rained.'))).toBe(doc('One.', 'Both.', `${said}Our survey agreed.`, 'Everyone left.', 'It rained.'));
    // Caught half typed.
    expect(both(doc('One.', 'The council counted few', 'Ada’s.'), doc('One.', 'The council counted fewer herons.'))).toBe(doc('One.', 'The council counted fewer herons.', 'Ada’s.'));
    // A word or two alike is chance: both kept.
    expect(both(doc('One.', 'Yes.'), doc('One.', 'Yes. And we said so.'))).toBe(doc('One.', 'Yes.', 'Yes. And we said so.'));
  });

  it('has once a passage both sides put in where one of them deleted or changed what is beside it (1161)', () => {
    const o = doc('One.', 'Everyone we asked would not speak about the bridge.');
    const put = ['Our survey counted fewer herons each year.', 'The second interview agreed about the date.'];
    const both = (a: string, b: string, want: string) => {
      expect(merge(o, a, b)).toEqual({ text: want, conflicts: 0 });
      expect(pandocMarkdown.merge!(o, b, a, [sides[1], sides[0]])).toEqual({ text: want, conflicts: 0 });
    };
    const bridge = 'Everyone we asked would not speak about the bridge.';
    // As the people sim had it: one session's words committed by both devices, then one deletes the paragraph before.
    both(doc('One.', bridge, ...put), doc('One.', ...put), doc('One.', ...put));
    both(doc('One.', ...put, bridge), doc('One.', ...put), doc('One.', ...put));
    // Put in something else there, or after it, on the one side or the other.
    both(doc('One.', bridge, ...put, 'Ada’s.'), doc('One.', 'Bo’s.', ...put), doc('One.', 'Bo’s.', ...put, 'Ada’s.'));
    // Changed on one side, deleted on the other: kept, changed, and the passage once.
    both(doc('One.', `${bridge} Or so they said.`, ...put), doc('One.', ...put), doc('One.', `${bridge} Or so they said.`, ...put));
    // A clash beside it is the clash alone.
    const r = merge(o, doc('One.', 'Nobody we asked would speak of it.', ...put, 'Ada’s.'), doc('One.', 'Everyone spoke about the old road.', ...put));
    expect(r.conflicts).toBe(1);
    for (const p of put) expect(r.text.split(p)).toHaveLength(2);
  });

  it('holds in a clash only the paragraph both typed on in, not what each did before and after it (1164)', () => {
    const [list, winter, road] = ['The old ferry kept a list.', 'It remembered the winter.', 'The road was made later.'];
    const [a, b] = [doc('One.', `${winter} So did we.`, road, 'Ada’s.'), doc('One.', list, `${winter} Nobody agreed.`, 'Bo’s.', 'Bo’s too.')];
    const r = merge(doc('One.', list, winter, road), a, b);
    expect(r.conflicts).toBe(1);
    const [before, clash, after] = [r.text.slice(0, r.text.indexOf('::::')), r.text.slice(r.text.indexOf('::::'), r.text.lastIndexOf('::::')), r.text.slice(r.text.lastIndexOf('::::') + 5)];
    expect(before.trim()).toBe('One.');
    expect(clash.match(/^(?![:\s]).+$/gm)).toEqual([`${winter} So did we.`, `${winter} Nobody agreed.`, winter]);
    expect(after.trim().split('\n\n').sort()).toEqual(['Ada’s.', 'Bo’s too.', 'Bo’s.'].sort());
    // As many blocks on all three, and not one in its place.
    const same = merge(doc('One.', list, winter, road), a, doc('One.', list, `${winter} Nobody agreed.`, 'Bo’s.'));
    expect(same.conflicts).toBe(1);
    expect(same.text.split(winter)).toHaveLength(4);
    for (const put of ['So did we.', 'Nobody agreed.', 'Ada’s.', 'Bo’s.']) expect(same.text.split(put)).toHaveLength(2);
    for (const out of [list, road]) expect(same.text).not.toContain(out);
  });

  it('reads an emptied document as every block deleted: changed on the other side, kept changed (0892)', () => {
    const changed = doc('# Notes', 'One, changed.', 'Two.');
    expect(merge(base, changed, '')).toEqual({ text: changed, conflicts: 0 });
    expect(merge(base, '\n', changed)).toEqual({ text: changed, conflicts: 0 });
    // Emptied on one side, left on the other: emptied. On both: empty.
    expect(merge(base, base, '')).toEqual({ text: '', conflicts: 0 });
    expect(merge(base, '', '')).toEqual({ text: '', conflicts: 0 });
  });

  it('keeps a block one side changed and the other deleted', () => {
    expect(merge(base, doc('# Notes', 'One.', 'Three.', 'Four.'), doc('# Notes', 'One.', 'Two, changed.', 'Three.', 'Four.')).text)
      .toBe(doc('# Notes', 'One.', 'Two, changed.', 'Three.', 'Four.'));
  });

  it('merges the header by its fields, keeping a clash as a comment before it', () => {
    const h = (title: string, extra = '') => `---\ntitle: ${title}\nlang: en\n${extra}---\n\nText.\n`;
    expect(merge(h('A'), h('A', 'date: 2026\n'), h('B')).text).toBe(h('B', 'date: 2026\n'));
    const r = merge(h('A'), h('Ada’s'), h('Bo’s'));
    expect(r.text).toBe('---\n# Bo wrote: title: Bo’s\n# original: title: A\ntitle: Ada’s\nlang: en\n---\n\nText.\n');
    expect(r.conflicts).toBe(1);
  });

  const fieldsOf = (text: string) => {
    const doc = parseDocument(/^---\n([\s\S]*?)\n---\n/.exec(text)![1]!);
    expect(doc.errors).toEqual([]);
    return doc.toJS() as Record<string, unknown>;
  };

  it('keeps the header readable where both changed a line of a block of text, the second as a comment before it', () => {
    const h = (second: string) => `---\ntitle: T\nabstract: |\n  First line.\n  ${second}\n  Third line.\nlang: en\n---\n\nText.\n`;
    const r = merge(h('Second line.'), h('Second line, Ada’s.'), h('Second line, Bo’s.'));
    expect(fieldsOf(r.text)).toEqual({ title: 'T', abstract: 'First line.\nSecond line, Ada’s.\nThird line.\n', lang: 'en' });
    expect(r.text).toContain('# Bo wrote: abstract: |\n# Bo wrote:   First line.\n# Bo wrote:   Second line, Bo’s.\n# Bo wrote:   Third line.\n# original: abstract: |\n');
    expect(r.conflicts).toBe(1);
    // Different lines of it changed on each side: both kept, no conflict.
    const two = merge(h('Second line.'), h('Second line.').replace('First line.', 'First, Ada’s.'), h('Second line.').replace('Third line.', 'Third, Bo’s.'));
    expect(fieldsOf(two.text).abstract).toBe('First, Ada’s.\nSecond line.\nThird, Bo’s.\n');
    expect(two.conflicts).toBe(0);
  });

  it('keeps both fields where both sides added one at the same place, in their order', () => {
    const base = '---\ntitle: T\nlang: en\n---\n\nText.\n';
    const r = merge(base, base.replace('lang', 'date: 2026\nlang'), base.replace('lang', 'author: Bo\nlang'));
    expect(r).toEqual({ text: '---\ntitle: T\ndate: 2026\nauthor: Bo\nlang: en\n---\n\nText.\n', conflicts: 0 });
    // The same field added by both, alike: once; differently: the first's, the second's as a comment (nothing before it).
    expect(merge(base, base.replace('lang', 'date: 2026\nlang'), base.replace('lang', 'date: 2026\nlang')).text).toBe(base.replace('lang', 'date: 2026\nlang'));
    const both = merge(base, base.replace('lang', 'date: 2026\nlang'), base.replace('lang', 'date: 2027\nlang'));
    expect(both).toEqual({ text: base.replace('lang', '# Bo wrote: date: 2027\ndate: 2026\nlang'), conflicts: 1 });
  });

  it('keeps the comments and the form of the fields neither changed, one deleted and the other changed kept changed', () => {
    const base = '---\n# The book.\ntitle:   "T"   # as on the cover\ntags: [a,  b]\n\nlang: en\nkeywords:\n- x\n- y\n---\n\nText.\n';
    const a = base.replace('lang: en', 'lang: de');
    const b = base.replace('- y', '- y\n- z').replace('tags: [a,  b]\n', '');
    expect(merge(base, a, b).text).toBe('---\n# The book.\ntitle:   "T"   # as on the cover\n\nlang: de\nkeywords:\n- x\n- y\n- z\n---\n\nText.\n');
    const changed = base.replace('[a,  b]', '[a, c]');
    expect(merge(base, changed, base.replace('tags: [a,  b]\n', '')).text).toBe(changed);
    expect(merge(base, base.replace('tags: [a,  b]\n', ''), changed).text).toBe(changed);
  });

  it('merges a header one side cannot read line by line, as before', () => {
    const base = '---\ntitle: T\ndate: 2026\nlang: en\n---\n\nText.\n';
    const r = merge(base, base.replace('title: T', 'title: [T'), base.replace('lang: en', 'lang: de'));
    expect(r).toEqual({ text: '---\ntitle: [T\ndate: 2026\nlang: de\n---\n\nText.\n', conflicts: 0 });
  });

  it('changes a block one side moved where it was moved to, whichever side moved it (0247)', () => {
    const moved = doc('# Notes', 'One.', 'Three.', 'Four.', 'Two.');
    const edited = doc('# Notes', 'One.', 'Two, edited.', 'Three.', 'Four.');
    const want = doc('# Notes', 'One.', 'Three.', 'Four.', 'Two, edited.');
    expect(merge(base, moved, edited)).toEqual({ text: want, conflicts: 0 });
    expect(merge(base, edited, moved)).toEqual({ text: want, conflicts: 0 });
    // Moved by both: once, where the first side put it.
    expect(merge(base, moved, doc('# Notes', 'Two.', 'One.', 'Three.', 'Four.')).text).toBe(moved);
    // Moved by one, deleted by the other: kept where it was moved to, as a change against a deletion is.
    expect(merge(base, moved, doc('# Notes', 'One.', 'Three.', 'Four.')).text).toBe(moved);
    // Moved, while the other side changed something else: both.
    expect(merge(base, moved, doc('# Notes', 'One!', 'Two.', 'Three.', 'Four.')).text).toBe(doc('# Notes', 'One!', 'Three.', 'Four.', 'Two.'));
  });

  it('follows a move that reads either way: B put before A is A put after B, and B the one changed', () => {
    // Found by merge-properties.test.ts: the block beside the one moved was the one the other side changed. (Not `A.`,
    // which alone on its line is a list's item to Pandoc, and so to the editor: 0522.)
    expect(merge(doc('Ay.', 'Bee.', 'Sea.'), doc('Bee.', 'Ay.', 'Sea.'), doc('Ay.', 'Bee, edited.', 'Sea.'))).toEqual({ text: doc('Bee, edited.', 'Ay.', 'Sea.'), conflicts: 0 });
  });

  it('keeps the order of several blocks moved together, one of them changed on the other side', () => {
    const o = doc('# A', 'One.', 'Two.', 'Three.', '# B', 'Four.');
    const moved = doc('# A', '# B', 'Four.', 'One.', 'Two.', 'Three.');
    const edited = doc('# A', 'One.', 'Two, edited.', 'Three.', '# B', 'Four.');
    expect(merge(o, moved, edited)).toEqual({ text: doc('# A', '# B', 'Four.', 'One.', 'Two, edited.', 'Three.'), conflicts: 0 });
  });

  it('does not take a block that is there twice for a move', () => {
    const o = doc('Same.', 'One.', 'Same.');
    // Each "Same." could be the one that went: no move, merged as before.
    const r = merge(o, doc('One.', 'Same.', 'Same.'), doc('Same, edited.', 'One.', 'Same.'));
    expect(r.text).toContain('Same, edited.');
  });

  it('merges prose rewrapped on one side with words changed on the other (0247)', () => {
    const p = 'The samples were collected in early spring from the northern shore and dried at sixty degrees for two days.';
    const wrapped = 'The samples were collected in early spring\nfrom the northern shore and dried at sixty\ndegrees for two days.';
    const edited = p.replace('northern', 'southern').replace('two days', 'three days');
    expect(merge(doc(p), doc(wrapped), doc(edited))).toEqual({
      text: doc('The samples were collected in early spring\nfrom the southern shore and dried at sixty\ndegrees for three days.'), conflicts: 0,
    });
    expect(merge(doc(p), doc(edited), doc(wrapped)).text).toBe(doc('The samples were collected in early spring\nfrom the southern shore and dried at sixty\ndegrees for three days.'));
    // Code is not prose: its spaces and lines are its own. A line indented beside a word changed clashes there.
    const code = (body: string) => doc('```r', body, '```');
    const o = code('x <- c(1, 2, 3)\ny <- x * 2');
    const indented = code('x <- c(1, 2, 3)\n  y <- x * 2');
    expect(merge(o, indented, code('x <- c(1, 2, 4)\ny <- x * 2')).conflicts).toBe(1);
    expect(merge(o, indented, code('x <- c(0, 2, 3)\ny <- x * 2'))).toEqual({ text: code('x <- c(0, 2, 3)\n  y <- x * 2'), conflicts: 0 });
  });

  it('gives the same result for the same arguments, and the sides’ order only orders a conflict', () => {
    const a = doc('X.');
    const b = doc('Y.');
    expect(merge(doc('W.'), a, b)).toEqual(merge(doc('W.'), a, b));
    expect(pandocMarkdown.merge!(doc('W.'), b, a, [sides[1], sides[0]]).text).toContain('by="Bo"');
  });
});

describe('a passage in conflict changed again (1127)', () => {
  const by = (who: string) => ({ by: who, commit: `${who.toLowerCase()}000000` });
  const merge3 = (o: string, a: string, b: string, who: [string, string] = ['Ada', 'Bo']) => pandocMarkdown.merge!(o, a, b, [by(who[0]), by(who[1])]);
  const versions = (text: string) => [...text.matchAll(/^::: \{\.version by="([^"]*)"[^\n]*\n([\s\S]*?)\n:::$/gm)].map((m) => `${m[1]}: ${m[2]}`);
  const o = doc('First.', 'The council m');
  const ada = doc('First.', 'The council measured');
  const bo = doc('First.', 'The council mentions');
  const kept = merge3(o, ada, bo).text;

  it('a version gone on with is replaced by how it goes on', () => {
    expect(versions(kept)).toEqual(['Ada: The council measured', 'Bo: The council mentions']);
    // Ada wrote on from the text as it was before the two met; either side first.
    const on = doc('First.', 'The council measured the tide.');
    for (const r of [merge3(ada, on, kept, ['Ada', 'Kuraa']), merge3(ada, kept, on, ['Kuraa', 'Ada'])]) {
      expect(r.conflicts).toBe(1);
      expect(versions(r.text).sort()).toEqual(['Ada: The council measured the tide.', 'Bo: The council mentions']);
      expect(r.text).toContain('::: {.original}\nThe council m\n:::');
    }
  });

  it('versions gone on with on both sides, within the conflict, both go on', () => {
    const r = merge3(kept, kept.replace('measured', 'measured the tide.'), kept.replace('mentions', 'mentions a list.'));
    expect(r.conflicts).toBe(1);
    expect(versions(r.text)).toEqual(['Ada: The council measured the tide.', 'Bo: The council mentions a list.']);
  });

  it('one chosen on one side, the other gone on with on the other: those two are what is left to choose from', () => {
    const r = merge3(kept, doc('First.', 'The council measured'), kept.replace('mentions', 'mentions a list.'));
    expect(versions(r.text)).toEqual(['Ada: The council measured', 'Bo: The council mentions a list.']);
  });

  it('one kept within another before, as releases kept them, is one again as it is next changed', () => {
    const nested = doc('First.', conflictBlock('The council measured the', kept.slice(kept.indexOf('::::')).trimEnd(), [by('Ada'), by('Kuraa')], 'The council measured'));
    expect(nested.match(/\.conflict/g)).toHaveLength(2);
    const r = merge3(nested, nested.replace('mentions', 'mentions a'), nested.replace('measured the\n', 'measured the tide.\n'));
    expect(r.conflicts).toBe(1);
    expect(r.text).toContain('The council mentions a');
    expect(r.text).toContain('The council measured the tide.');
  });

  it('two people writing on at one place, their commits crossing again and again, keep one conflict and all they wrote', () => {
    const says = { Ada: 'The council measured the tide by hand, and I should check it before the road was made.', Bo: 'The council mentions the same two names in a letter from March, as Bo suspected.' };
    const rounds = 30;
    // What each has written by a round: in the passage, or in the version of it that is theirs once there is a conflict.
    const at = (who: 'Ada' | 'Bo', n: number) => says[who].slice(0, 13 + n * 2);
    const goesOn = (text: string, who: 'Ada' | 'Bo', n: number) => {
      const [was, now] = [at(who, n - 1), at(who, n)];
      const i = text.lastIndexOf(`${was.trimEnd()}\n`);
      return i < 0 ? null : `${text.slice(0, i)}${now.trimEnd()}${text.slice(i + was.trimEnd().length)}`;
    };
    let base = doc('First.', at('Ada', 0));
    let [a, b] = [base, base];
    for (let n = 1; n <= rounds; n += 2) {
      // Each commits what they have; by the time the two are merged, each has gone on: the merge is merged into that.
      const [a1, b1] = [goesOn(a, 'Ada', n), goesOn(b, 'Bo', n)];
      const [a2, b2] = [goesOn(a1!, 'Ada', n + 1), goesOn(b1!, 'Bo', n + 1)];
      expect(a2 && b2, `round ${n}`).toBeTruthy();
      const met = merge3(base, a1!, b1!);
      const [ra, rb] = [merge3(a1!, a2!, met.text, ['Ada', 'Kuraa']), merge3(b1!, b2!, met.text, ['Bo', 'Kuraa'])];
      expect([met.conflicts, ra.conflicts, rb.conflicts], `round ${n}`).toEqual([1, 1, 1]);
      [base, a, b] = [met.text, ra.text, rb.text];
    }
    a = merge3(base, a, b).text;
    expect(versions(a).sort()).toEqual([`Ada: ${at('Ada', rounds).trimEnd()}`, `Bo: ${at('Bo', rounds).trimEnd()}`]);
  });
});

describe('what is typed in a conflict’s original (1160)', () => {
  const by = (who: string) => ({ by: who, commit: `${who.toLowerCase()}000000` });
  const both = (o: string, a: string, b: string) => {
    const [one, two] = [pandocMarkdown.merge!(o, a, b, [by('Ada'), by('Bo')]).text, pandocMarkdown.merge!(o, b, a, [by('Bo'), by('Ada')]).text];
    // The same whichever side is first, but for the order of the versions.
    expect(two.split('\n').sort()).toEqual(one.split('\n').sort());
    return one;
  };
  const conflict = (ada: string, bo: string, original: string) => conflictBlock(ada, bo, [by('Ada'), by('Bo')], original);
  const kept = conflict('The council measured', 'The council mentions', 'The council m');
  const o = doc('First.', kept);
  const inOriginal = (...paras: string[]) => conflict('The council measured', 'The council mentions', ['The council m', ...paras].join('\n\n'));

  it('comes after the conflict, as two people typed at the end of a document that ended in one (the people sim, 2027-01-02)', () => {
    const at = (name: string) => readFileSync(new URL(`fixtures/typed-in-original/${name}.md`, import.meta.url), 'utf8');
    const text = both(at('base'), at('emil'), at('dora'));
    const refs = ['xq3xpg', 'tzzjqr', 'wnmhqv', 'm2kkhm', 'hgtvr4', 'tr34qh', 'kk3hnx', 'hmvm9v'];
    const after = text.slice(text.lastIndexOf('\n::::\n'));
    for (const ref of refs) expect(after.split(`(ref ${ref})`), ref).toHaveLength(2);
    expect(text).toContain('::: {.original}\nThe old ferry remembered the winter di\n:::\n::::\n');
  });

  it('stays whichever version is chosen on the other side', () => {
    expect(both(o, doc('First.', inOriginal('Ada typed this.')), doc('First.', 'The council mentions'))).toBe(doc('First.', 'The council mentions', 'Ada typed this.'));
  });

  it('comes as the paragraph it changed, where it was typed in the original’s own', () => {
    const text = both(o, doc('First.', kept.replace('council m\n', 'council may say.\n')), doc('First.', kept.replace('mentions', 'mentions a list.')));
    expect(text).toBe(doc('First.', conflict('The council measured', 'The council mentions a list.', 'The council m'), 'The council may say.'));
  });

  it('is there once where both have it, one of them typed on', () => {
    const text = both(o, doc('First.', inOriginal('The tide came at night')), doc('First.', inOriginal('The tide came at night, and went.')));
    expect(text).toBe(doc('First.', kept, 'The tide came at night, and went.'));
  });

  it('leaves what is written beside a conflict beside it, not in each of its versions', () => {
    const a = doc('First.', kept.replace('measured', 'measured the tide.'));
    const b = doc('First.', kept.replace('mentions', 'mentions a list.'), 'Bo went on below.');
    expect(both(o, a, b)).toBe(doc('First.', conflict('The council measured the tide.', 'The council mentions a list.', 'The council m'), 'Bo went on below.'));
  });

  it('comes after its own conflict, where two beside each other are changed on both sides', () => {
    const other = conflict('Ada counted.', 'Bo counted.', 'Someone counted.');
    const a = doc(inOriginal('Ada typed this.'), other.replace('Ada counted.', 'Ada counted herons.'));
    const b = doc(kept.replace('mentions', 'mentions a list.'), conflict('Ada counted.', 'Bo counted.', 'Someone counted.\n\nBo typed this.'));
    expect(both(doc(kept, other), a, b)).toBe(doc(kept.replace('mentions', 'mentions a list.'), 'Ada typed this.', other.replace('Ada counted.', 'Ada counted herons.'), 'Bo typed this.'));
  });

  it('has each sentence once, as two people write on in the original, their commits crossing again and again', () => {
    const says = { Ada: 'The tide came at night, and the north wall was left out of the figure.', Bo: 'My grandmother kept a list of the boats, before the road was made.' };
    const at = (who: 'Ada' | 'Bo', n: number) => says[who].slice(0, 20 + n * 6).trimEnd();
    // Written on where it is by now: in the original, or after the conflict.
    const goesOn = (text: string, who: 'Ada' | 'Bo', n: number) => {
      const was = n ? `\n${at(who, n - 1)}\n` : '\nThe council m\n';
      expect(text.split(was), `${who} ${n}`).toHaveLength(2);
      return text.replace(was, n ? `\n${at(who, n)}\n` : `${was}\n${at(who, 0)}\n`);
    };
    let base = o;
    let [a, b] = [base, base];
    for (let n = 0; n < 8; n += 2) {
      const [a1, b1] = [goesOn(a, 'Ada', n), goesOn(b, 'Bo', n)];
      const [a2, b2] = [goesOn(a1, 'Ada', n + 1), goesOn(b1, 'Bo', n + 1)];
      const met = both(base, a1, b1);
      [base, a, b] = [met, both(a1, a2, met), both(b1, b2, met)];
    }
    expect(both(base, a, b)).toBe(doc('First.', kept, at('Bo', 7), at('Ada', 7)));
  });
});
