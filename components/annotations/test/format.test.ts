import { describe, expect, it } from 'vitest';
import { INLINE_CLASS, aboutOf, areaSelector, authorOf, creatorColourOf, describePages, findPassage, fromCodePoints, isInline, isPage, isPoint, mergePages, ownedBy, putBack, readPage, resolvedIn, resolvingOf, selectorsFor, sentBack, takenWith, toCodePoints, writePage, type Item } from '../src/format.js';
import { annotationsFeature } from '../src/index.js';
import { overlaps } from '../src/kinds.js';

const ME = 'a'.repeat(64);
const comment = (id: string, value: string, modified = '2026-11-25T10:00:00Z', target: Item['target'] = '../p01.md'): Item => ({
  id, type: 'Annotation', motivation: 'commenting', created: '2026-11-25T10:00:00Z', modified,
  creator: { id: `urn:kuraa:person:${ME}`, type: 'Person', name: 'Ana' },
  body: { type: 'TextualBody', value, format: 'text/markdown', purpose: 'commenting' }, target,
});

describe('two passages', () => {
  it('overlap where they share text, or one is a point in the other; not where one begins as the other ends', () => {
    expect(overlaps({ from: 1, to: 5 }, { from: 4, to: 9 })).toBe(true);
    expect(overlaps({ from: 1, to: 5 }, { from: 5, to: 9 })).toBe(false);
    expect(overlaps({ from: 5, to: 5 }, { from: 1, to: 5 })).toBe(true);
    expect(overlaps({ from: 6, to: 6 }, { from: 1, to: 5 })).toBe(false);
  });
});

describe('an annotation page', () => {
  it('is a W3C AnnotationPage, one annotation to a line, sorted by id, the same bytes whatever order', () => {
    const a = comment('urn:uuid:b', 'second');
    const b = comment('urn:uuid:a', 'first');
    const text = writePage([a, b], ME)!;
    expect(text).toBe(writePage([b, a], ME));
    const page = JSON.parse(text);
    expect(page).toMatchObject({ '@context': 'http://www.w3.org/ns/anno.jsonld', id: `@${ME}.jsonld`, type: 'AnnotationPage' });
    expect(page.items.map((i: Item) => i.id)).toEqual(['urn:uuid:a', 'urn:uuid:b']);
    expect(text.split('\n').filter((l) => l.includes('"motivation"'))).toHaveLength(2);
    expect(readPage(text)).toEqual([b, a].map((i) => expect.objectContaining({ id: i.id })));
    // None: no file.
    expect(writePage([], ME)).toBeNull();
    expect(readPage('not json')).toEqual([]);
  });

  it("keeps its maker's colour, as #rrggbb, and reads none where there is none or it is not one", () => {
    const a = comment('urn:uuid:a', 'coloured');
    expect(creatorColourOf(a)).toBeNull();
    a.creator = { ...(a.creator as object), color: '#1a7f5A' };
    expect(creatorColourOf(readPage(writePage([a], ME))[0]!)).toBe('#1a7f5A');
    a.creator = { ...(a.creator as object), color: 'red; background: url(x)' };
    expect(creatorColourOf(a)).toBeNull();
  });

  it('keeps annotations of kinds it does not know, and whatever else they hold', () => {
    const odd = { id: 'urn:uuid:z', type: 'Annotation', motivation: 'bookmarking', target: '../p01.md', extra: { nested: [1, 2] } };
    expect(readPage(writePage([odd], ME))).toEqual([odd]);
  });

  it('merges a person’s two devices’ versions by id, the later change winning, never conflicting', () => {
    const base = writePage([comment('urn:uuid:a', 'one'), comment('urn:uuid:b', 'two')], ME)!;
    const x = writePage([comment('urn:uuid:a', 'one, edited', '2026-11-25T11:00:00Z'), comment('urn:uuid:b', 'two'), comment('urn:uuid:c', 'new here')], ME)!;
    const y = writePage([comment('urn:uuid:a', 'one, edited later', '2026-11-25T12:00:00Z')], ME)!;
    const merged = readPage(mergePages(base, x, y));
    expect(merged.map((i) => [i.id, (i.body as { value: string }).value])).toEqual([
      ['urn:uuid:a', 'one, edited later'],
      ['urn:uuid:c', 'new here'],
    ]);
    expect(mergePages(base, x, y)).toBe(mergePages(base, y, x));
  });
});

describe('an annotation file that is no page as it stands', () => {
  const type = annotationsFeature.types!.find((t) => t.id === 'annotations')!;
  const SIDES: [{ by: string }, { by: string }] = [{ by: 'Here' }, { by: 'There' }];
  const page = writePage([comment('urn:uuid:a', 'one'), comment('urn:uuid:b', 'two')], ME)!;

  it('is never merged as an empty one: nothing of the other side goes with it', () => {
    for (const broken of [page.slice(0, page.length - 40), `<<<<<<< ours\n${page}=======\n>>>>>>> theirs\n`, 'not json']) {
      expect(isPage(broken)).toBe(false);
      for (const merged of [type.merge!(page, broken, page, SIDES), type.merge!(page, page, broken, SIDES)]) {
        expect(merged.text).not.toBe('');
        // One side as it was: the file is that side's (broken as it is, or whole), for a person to see.
        expect([page, broken]).toContain(merged.text);
      }
    }
    // A page with nothing in it, and no file at all, are pages.
    expect(isPage('')).toBe(true);
    expect(isPage(null)).toBe(true);
    expect(isPage(page)).toBe(true);
    expect(readPage(type.merge!(page, page, '', SIDES).text)).toEqual([]);
  });

  it('is left as it is when its room is saved, not written over with what was changed there', () => {
    const broken = page.slice(0, page.length - 40);
    const write = annotationsFeature.room!.write;
    const input = { path: 'p01.md', person: ME, entries: { 'urn:uuid:c': { item: comment('urn:uuid:c', 'new') } }, removed: [], text: '', sourceMap: { toText: () => 0 }, positionOf: () => null };
    expect(write({ ...input, companion: broken } as unknown as Parameters<typeof write>[0])).toBe(broken);
    expect(readPage(write({ ...input, companion: page } as unknown as Parameters<typeof write>[0])).map((i) => i.id)).toEqual(['urn:uuid:a', 'urn:uuid:b', 'urn:uuid:c']);
  });
});

describe('an annotation on a passage, as its room is saved', () => {
  const ID = 'urn:uuid:a';
  const BEFORE = 'We came by night. Nobody met us.\n';
  const at = (text: string, exact: string): [number, number] => [text.indexOf(exact), text.indexOf(exact) + exact.length];
  const on = (text: string, exact: string, styleClass?: string) => comment(ID, 'hm', undefined, { source: '../p01.md', ...(styleClass ? { styleClass } : {}), selector: selectorsFor(text, ...at(text, exact)) } as unknown as Item['target']);
  /** Its person's file as the room writes it over `companion`, its passage at `place` in the text now (null: gone). */
  const saved = (companion: Item, item: Item, text: string, place: [number, number] | null) => {
    const write = annotationsFeature.room!.write;
    const input = { path: 'p01.md', person: ME, entries: { [ID]: { item, from: 0, to: 1 } }, removed: [], companion: writePage([companion], ME), text, sourceMap: { toText: (p: number) => p }, positionOf: (end: number) => (place ? place[end]! : null) };
    return readPage(write(input as unknown as Parameters<typeof write>[0]))[0]!;
  };

  it('is named as the text has it now, whatever it was named by last', () => {
    const was = on(BEFORE, 'by night');
    const now = 'We came late, by a dark night. Nobody met us.\n';
    const item = saved(was, was, now, at(now, 'by a dark night'));
    expect(aboutOf(item)).toMatchObject({ kind: 'passage', exact: 'by a dark night' });
    expect(findPassage(now, aboutOf(item) as Parameters<typeof findPassage>[1])).toMatchObject({ from: now.indexOf('by a dark night') });
  });

  it('is shown in the margin or in the text as last said, its passage there or gone', () => {
    const inline = on(BEFORE, 'by night', INLINE_CLASS);
    const margin = on(BEFORE, 'by night');
    for (const place of [at(BEFORE, 'by night'), null]) {
      expect(isInline(saved(inline, margin, BEFORE, place))).toBe(false);
      expect(isInline(saved(margin, inline, BEFORE, place))).toBe(true);
    }
  });

  it('keeps the place its file named last where its text is gone', () => {
    const later = 'We came late, by a dark night.\n';
    const item = saved(on(later, 'by a dark night'), on(BEFORE, 'by night'), 'We came.\n', null);
    expect(aboutOf(item)).toMatchObject({ kind: 'passage', exact: 'by a dark night' });
  });
});

describe('who made an annotation (0136)', () => {
  const BO = 'b'.repeat(64);
  const known = (names: { [id: string]: string }) => (id: string) => names[id] ?? null;

  it('is whose own file it is in, by the name the workspace knows them by, whatever it names', () => {
    // Bo writes, in his own file, a comment that says it is Ada's.
    const forged = { ...comment('urn:uuid:f', 'I agree'), creator: { id: `urn:kuraa:person:${ME}`, type: 'Person', name: 'Ada' } };
    expect(authorOf(forged, BO, known({ [ME]: 'Ada', [BO]: 'Bo' }))).toEqual({ name: 'Bo', named: 'Ada' });
    // As it names: nothing to say.
    expect(authorOf({ ...forged, creator: { name: 'Bo' } }, BO, known({ [BO]: 'Bo' }))).toEqual({ name: 'Bo', named: null });
    // Naming nobody: the owner, nothing to say.
    expect(authorOf({ id: 'x', type: 'Annotation' }, BO, known({ [BO]: 'Bo' }))).toEqual({ name: 'Bo', named: null });
  });

  it('is the name written inside only where nobody by the owner’s ID is known, and nobody where that names none', () => {
    const a = comment('urn:uuid:a', 'hm');
    expect(authorOf(a, BO, known({}))).toEqual({ name: 'Ana', named: null });
    expect(authorOf(a, null, known({ [ME]: 'Ana Lee' }))).toEqual({ name: 'Ana', named: null });
    // A name known as nothing but space is no name.
    expect(authorOf(a, BO, known({ [BO]: '  ' }))).toEqual({ name: 'Ana', named: null });
    expect(authorOf({ id: 'x' }, BO, known({}))).toEqual({ name: '', named: null });
  });

  it('is written as the person whose file it is: a Kuraa creator naming another is made theirs, another tool’s left as it was', () => {
    const forged = { ...comment('urn:uuid:f', 'I agree'), creator: { id: `urn:kuraa:person:${ME}`, type: 'Person', name: 'Ada', color: '#aa3355' } };
    expect(ownedBy(forged, BO).creator).toEqual({ id: `urn:kuraa:person:${BO}`, type: 'Person', name: 'Ada', color: '#aa3355' });
    const mine = comment('urn:uuid:m', 'mine');
    expect(ownedBy(mine, ME)).toBe(mine);
    const other = { ...mine, creator: 'https://example.org/people/ana' };
    expect(ownedBy(other, BO)).toBe(other);
    const none = { id: 'urn:uuid:n', type: 'Annotation' };
    expect(ownedBy(none, BO)).toBe(none);
    // As the room writes a person's file: theirs.
    const write = annotationsFeature.room!.write;
    const out = write({ path: 'p01.md', person: BO, entries: { 'urn:uuid:f': { item: forged } }, removed: [], companion: null, text: '', sourceMap: { toText: () => 0 }, positionOf: () => null } as unknown as Parameters<typeof write>[0]);
    expect(readPage(out)[0]!.creator).toMatchObject({ id: `urn:kuraa:person:${BO}`, name: 'Ada' });
  });
});

describe('a passage', () => {
  const text = '# Notes\n\nAfter the flood 🌊, I never trusted the council. Nobody came for us.\n';

  it('is named by its quote and its place in code points, and found again there', () => {
    const from = text.indexOf('I never trusted');
    const to = from + 'I never trusted the council'.length;
    const [quote, place] = selectorsFor(text, from, to) as [{ exact: string; prefix: string; suffix: string }, { start: number; end: number }];
    expect(quote.exact).toBe('I never trusted the council');
    expect(quote.suffix.startsWith('. Nobody')).toBe(true);
    // The wave is two JavaScript units and one code point.
    expect(place.start).toBe(from - 1);
    expect(fromCodePoints(text, place.start)).toBe(from);
    expect(toCodePoints(text, from)).toBe(place.start);
    const about = aboutOf({ id: 'x', target: { source: '../p01.md', selector: [quote, place] } } as Item);
    expect(about).toMatchObject({ kind: 'passage', exact: 'I never trusted the council' });
    expect(findPassage(text, about as never)).toEqual({ from, to });
  });

  it('is found by its quote when the text moved, the one whose surroundings agree, and not when its words are gone', () => {
    const p = { kind: 'passage' as const, exact: 'the council', prefix: 'I never trusted ', suffix: '. Nobody', start: 5, end: 16 };
    const moved = 'The council met. Later: I never trusted the council. Nobody came.';
    expect(findPassage(moved, p)).toEqual({ from: moved.lastIndexOf('the council'), to: moved.lastIndexOf('the council') + 11 });
    expect(findPassage('Nothing of it here.', p)).toBeNull();
  });

  it('may be a point (a code put at the caret): no quote, its start its end, found again by what is around it', () => {
    const at = text.indexOf(' Nobody');
    const [quote, place] = selectorsFor(text, at, at) as [{ exact: string; prefix: string; suffix: string }, { start: number; end: number }];
    expect(quote).toMatchObject({ type: 'TextQuoteSelector', exact: '' });
    expect(quote.prefix.endsWith('the council.')).toBe(true);
    expect(quote.suffix.startsWith(' Nobody came')).toBe(true);
    expect(place.end).toBe(place.start);
    const about = aboutOf({ id: 'x', target: { source: '../p01.md', selector: [quote, place] } } as Item);
    expect(isPoint(about)).toBe(true);
    expect(isPoint(aboutOf({ id: 'y', target: { source: '../p01.md', selector: [{ type: 'TextQuoteSelector', exact: 'council' }] } } as Item))).toBe(false);
    expect(findPassage(text, about as never)).toEqual({ from: at, to: at });
    // Text added before it: found where what is around it is now.
    const moved = `A first line.\n\n${text}`;
    expect(findPassage(moved, about as never)).toEqual({ from: moved.indexOf(' Nobody'), to: moved.indexOf(' Nobody') });
    // What was before it changed a little: still found by most of what is around it.
    const edited = text.replace('the council.', 'the Council.');
    expect(findPassage(edited, about as never)).toEqual({ from: edited.indexOf(' Nobody'), to: edited.indexOf(' Nobody') });
    // All that was around it gone: no longer found (kept, as a passage would be).
    expect(findPassage('# Notes\n\nSomething else entirely, written later on.\n', about as never)).toBeNull();
  });

  it('is about the document, or another annotation, as its target says', () => {
    expect(aboutOf(comment('urn:uuid:a', 'x'))).toEqual({ kind: 'document' });
    expect(aboutOf({ ...comment('urn:uuid:a', 'x'), motivation: 'replying', target: 'urn:uuid:parent' })).toEqual({ kind: 'annotation', id: 'urn:uuid:parent' });
  });
});

describe('what a change did', () => {
  it('says so in a few words', () => {
    const before = writePage([comment('urn:uuid:a', 'one')], ME);
    const after = writePage([comment('urn:uuid:a', 'one, edited', 'later'), comment('urn:uuid:b', 'two'), { ...comment('urn:uuid:c', 'reply'), motivation: 'replying' }], ME);
    expect(describePages(before, after)).toBe('1 comment added, 1 comment changed, 1 reply added');
    expect(describePages(after, null)).toBe('2 comments removed, 1 reply removed');
  });
});

describe('an inline comment (0133)', () => {
  const passage = (extra: { [k: string]: unknown } = {}) => ({ source: '../p01.md', ...extra, selector: [{ type: 'TextQuoteSelector', exact: 'the council' }] }) as Item['target'];
  it('is a comment whose target says it is shown inline, by the W3C model’s styleClass', () => {
    expect(isInline(comment('urn:uuid:a', 'x', undefined, passage({ styleClass: INLINE_CLASS })))).toBe(true);
    expect(isInline(comment('urn:uuid:a', 'x', undefined, passage({ styleClass: ['other', INLINE_CLASS] })))).toBe(true);
    expect(isInline(comment('urn:uuid:a', 'x', undefined, passage()))).toBe(false);
    expect(isInline(comment('urn:uuid:a', 'x'))).toBe(false);
    // Only a comment: a reply or a coding with the class is not one.
    expect(isInline({ ...comment('urn:uuid:a', 'x', undefined, passage({ styleClass: INLINE_CLASS })), motivation: 'replying' })).toBe(false);
  });
  it('is still a comment on its passage, to any tool, and written back as it was', () => {
    const c = comment('urn:uuid:a', 'x', undefined, passage({ styleClass: INLINE_CLASS }));
    expect(aboutOf(c)).toMatchObject({ kind: 'passage', exact: 'the council' });
    expect(readPage(writePage([c], ME))).toEqual([c]);
    expect(describePages(null, writePage([c], ME))).toBe('1 comment added');
  });
});

describe('a comment’s thread resolved', () => {
  const at = (minute: number) => `2026-12-30T10:0${minute}:00.000Z`;
  const says = (id: string, value: string, minute: number, on = 'urn:uuid:c'): Item => ({ id, type: 'Annotation', motivation: 'moderating', created: at(minute), body: { type: 'TextualBody', value, purpose: 'moderating' }, target: on });
  const reply = (id: string, minute: number): Item => ({ id, type: 'Annotation', motivation: 'replying', created: at(minute), body: { value: 'Well.' }, target: 'urn:uuid:c' });
  const c = comment('urn:uuid:c', 'Which?');

  it('is so by the last word on it, whoever’s, in whatever order they are read', () => {
    const resolvedBy = (...items: Item[]) => {
      const there = [...resolvedIn([c, ...items])];
      expect([...resolvedIn([...items].reverse())]).toEqual(there);
      return there;
    };
    expect(resolvedBy(reply('r', 1))).toEqual([]);
    expect(resolvedBy(reply('r', 1), says('a', 'resolved', 2))).toEqual(['urn:uuid:c']);
    // Two people at once; reopened by a third; a reply made since.
    expect(resolvedBy(says('a', 'resolved', 2), says('b', 'resolved', 2))).toEqual(['urn:uuid:c']);
    expect(resolvedBy(says('a', 'resolved', 2), says('b', 'resolved', 2), says('d', 'reopened', 3))).toEqual([]);
    expect(resolvedBy(says('a', 'resolved', 2), reply('r', 3))).toEqual([]);
    // Said at the same moment: one of them, the same on every device.
    resolvedBy(says('a', 'resolved', 2), says('b', 'reopened', 2));
    // Another's thread, and a word this version does not know (0268: a comment taken down), are nothing to it.
    expect(resolvedBy(says('a', 'resolved', 2, 'urn:uuid:other'))).toEqual(['urn:uuid:other']);
    expect(resolvingOf(says('a', 'taken down', 2))).toBeNull();
  });

  it('is said in a few words, and sent back with the comments of an import', () => {
    const page = writePage([c, says('urn:uuid:a', 'resolved', 2)], ME);
    expect(describePages(writePage([c], ME), page)).toBe('1 comment resolved');
    expect(describePages(page, writePage([c, says('urn:uuid:b', 'reopened', 3)], ME))).toBe('1 comment reopened');
    expect(describePages(page, null)).toBe('1 comment removed');
    const back = readPage(sentBack({ person: ME, mine: page, there: null, from: 'w', document: 'p01.md' }) ?? null);
    expect([...resolvedIn(back)]).toEqual(['urn:uuid:c']);
  });
});

describe('an area of a picture (1152)', () => {
  const on = (selector: unknown) => ({ id: 'x', target: { source: '../map.png', selector: [selector] } }) as unknown as Item;
  it('is named as a media fragment, in hundredths of the picture, and read back', () => {
    const area = { x: 1 / 3, y: 0.5, w: 0.25, h: 0.125 };
    expect(areaSelector(area).value).toBe('xywh=percent:33.333,50,25,12.5');
    expect(aboutOf(on(areaSelector({ x: 0.25, y: 0.5, w: 0, h: 0 })))).toEqual({ kind: 'area', area: { x: 0.25, y: 0.5, w: 0, h: 0 } });
  });
  it('is of no picture where it is outside it, or in pixels: about the file as a whole', () => {
    expect(aboutOf(on({ ...areaSelector({ x: 0, y: 0, w: 0, h: 0 }), value: 'xywh=percent:120,0,10,10' }))).toEqual({ kind: 'document' });
    expect(aboutOf(on({ ...areaSelector({ x: 0, y: 0, w: 0, h: 0 }), value: 'xywh=10,10,50,50' }))).toEqual({ kind: 'document' });
  });
});

describe('a document split (1159)', () => {
  const whole = 'The boats came in.\n\nThe harbour slept.\n\nThe boats went out.\n';
  const [here, there] = ['The boats came in.\n', 'The harbour slept.\n\nThe boats went out.\n'];
  const on = (id: string, words: string, last = false) => {
    const at = last ? whole.lastIndexOf(words) : whole.indexOf(words);
    return comment(id, id, undefined, { source: '../p01.md', selector: selectorsFor(whole, at, at + words.length) } as unknown as Item['target']);
  };
  const reply = (id: string, to: string) => comment(id, id, undefined, to);

  it('takes the comments on the text taken, by what is around words that are in both, with their replies', () => {
    const mine = [on('urn:uuid:a', 'boats'), on('urn:uuid:b', 'boats', true), reply('urn:uuid:c', 'urn:uuid:b'), reply('urn:uuid:d', 'urn:uuid:e'), reply('urn:uuid:f', 'urn:uuid:a')];
    const others = [on('urn:uuid:e', 'harbour')];
    expect(takenWith({ mine, others, gone: [], here, there })).toEqual(['urn:uuid:b', 'urn:uuid:c', 'urn:uuid:d']);
  });

  it('leaves one whose words are in neither, or about the document; and a reply goes after what has gone already', () => {
    const lost = on('urn:uuid:a', 'boats came');
    const mine = [lost, comment('urn:uuid:b', 'on it all'), reply('urn:uuid:c', 'urn:uuid:e')];
    expect(takenWith({ mine, others: [], gone: [on('urn:uuid:e', 'harbour')], here: 'Nothing.\n', there })).toEqual(['urn:uuid:c']);
  });

  it('gives a comment back where its text is put back, and not before', () => {
    const c = on('urn:uuid:b', 'harbour');
    expect(putBack(c, here, there)).toBe(false);
    expect(putBack(c, whole, there)).toBe(true);
  });
});
