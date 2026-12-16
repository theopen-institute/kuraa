// A merge and a delete undone (0843): nothing a code coded is rewritten by either, so a code merged into another is
// separated again, and one deleted brought back, each put where it was or where it is told.
import { describe, expect, it } from 'vitest';
import { callRoute } from '@kuraa-writer/host-kit';
import { fakeHostContext } from '@kuraa-writer/component-fakes';
import { SUFFIX } from '@kuraa-writer/annotations/contract';
import { codingFeature, CODEBOOK, mergedInto, parseCodebook, writeCodebook, type Codebook } from '../src/index.js';
import { CHANGE_CODEBOOK, type CodebookChange } from '../src/routes.js';

/** Gender, with Women and Men under it; Woman merged into Women; Lost deleted from under Gender. */
const start: Codebook = {
  scheme: 'urn:s',
  label: 'Codebook',
  codes: [
    { id: 'urn:gender', label: 'Gender' },
    { id: 'urn:women', label: 'Women', broader: 'urn:gender' },
    { id: 'urn:men', label: 'Men', broader: 'urn:gender' },
    { id: 'urn:woman', label: 'Woman', broader: 'urn:gender', replacedBy: 'urn:women' },
    { id: 'urn:lost', label: 'Lost', broader: 'urn:gender', deleted: true },
  ],
};

const setUp = () => {
  const host = fakeHostContext({ feature: { ...codingFeature, companions: [SUFFIX] }, files: { [CODEBOOK]: writeCodebook(start) } });
  const part = codingFeature.workspace!(host);
  const book = () => parseCodebook(host.files.get(CODEBOOK) ?? null)!;
  const code = (id: string) => book().codes.find((c) => c.id === id)!;
  const change = (body: CodebookChange) => callRoute(part.routes, CHANGE_CODEBOOK, { body });
  return { book, code, change };
};

describe('the codes merged into a code', () => {
  it('are each named with its id, all through, those deleted left out', () => {
    const book: Codebook = { ...start, codes: [...start.codes, { id: 'urn:female', label: 'Female', replacedBy: 'urn:woman' }, { id: 'urn:gone', label: 'Gone', replacedBy: 'urn:women', deleted: true }] };
    expect(mergedInto(book, 'urn:women')).toEqual([{ id: 'urn:female', label: 'Female' }, { id: 'urn:woman', label: 'Woman' }]);
    expect(mergedInto(book, 'urn:men')).toEqual([]);
  });
});

describe('a merge undone', () => {
  it('makes the code its own again, where it was', async () => {
    const { code, change } = setUp();
    await change({ op: 'separate', id: 'urn:woman' });
    expect(code('urn:woman').replacedBy).toBeUndefined();
    expect(code('urn:woman').broader).toBe('urn:gender');
  });

  it('puts it where it is told', async () => {
    const { code, change } = setUp();
    await change({ op: 'separate', id: 'urn:woman', broader: 'urn:men' });
    expect(code('urn:woman').broader).toBe('urn:men');
    await change({ op: 'merge', id: 'urn:woman', into: 'urn:women' });
    await change({ op: 'separate', id: 'urn:woman', broader: null });
    expect(code('urn:woman').broader).toBeUndefined();
  });

  it('puts it beside the code it was merged into where what it was under is gone', async () => {
    const { code, change } = setUp();
    await change({ op: 'change', id: 'urn:woman', broader: 'urn:men' });
    await change({ op: 'delete', id: 'urn:men' });
    await change({ op: 'separate', id: 'urn:woman' });
    expect(code('urn:woman').broader).toBe('urn:gender');
  });

  it('refuses a code not merged', async () => {
    const { change } = setUp();
    await expect(change({ op: 'separate', id: 'urn:men' })).rejects.toThrow('not merged');
  });
});

describe('a delete undone', () => {
  it('brings the code back where it was, or where it is told', async () => {
    const { code, change } = setUp();
    await change({ op: 'restore', id: 'urn:lost' });
    expect(code('urn:lost').deleted).toBeUndefined();
    expect(code('urn:lost').broader).toBe('urn:gender');
    await change({ op: 'delete', id: 'urn:lost' });
    await change({ op: 'restore', id: 'urn:lost', broader: 'urn:women' });
    expect(code('urn:lost').broader).toBe('urn:women');
  });

  it('refuses a code not deleted', async () => {
    const { change } = setUp();
    await expect(change({ op: 'restore', id: 'urn:men' })).rejects.toThrow('not deleted');
  });
});
