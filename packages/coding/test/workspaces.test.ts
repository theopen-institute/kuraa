// One workspace's codes are not another's (0136): a feature's context lasts as long as the page, so
// what it keeps of a workspace is read afresh as each is opened (its page part started again).
import { describe, expect, it } from 'vitest';
import { fakePageContext } from '@kuraa-writer/component-fakes';
import { route } from '@kuraa-writer/feature-kit/host';
import { codingPage, codesOf } from '../src/client.js';
import { CODEBOOK_NOW } from '../src/routes.js';

const book = (label: string, id: string) => ({ scheme: `urn:kuraa:codebook:${label}`, label, codes: [{ id, label: `${label}’s code`, color: '#aa3355' }] });
const settled = () => new Promise((r) => setTimeout(r, 0));

describe('the codebook kept for a page', () => {
  it('is the open workspace’s: read afresh as another is opened, and never the last one’s meanwhile', async () => {
    // The one context a page has, asking whichever workspace is open.
    let open: 'a' | 'b' = 'a';
    const answers = { a: { path: '.kuraa/codebook.jsonld', book: book('A', 'code-a') }, b: { path: '.kuraa/codebook.jsonld', book: book('B', 'code-b') } };
    const ctx = fakePageContext({ id: 'coding', settings: { coding: true }, routes: [route(CODEBOOK_NOW, () => answers[open])] });

    ctx.start(codingPage);
    const codes = codesOf(ctx);
    await settled();
    expect(codes.book.codes.map((c) => c.id)).toEqual(['code-a']);

    // Another workspace: the first one's codes are gone at once, then this one's are there.
    ctx.stop();
    expect(codes.book.codes).toEqual([]);
    open = 'b';
    ctx.start(codingPage);
    expect(codesOf(ctx)).toBe(codes);
    expect(codes.book.codes).toEqual([]);
    await settled();
    expect(codes.book.codes.map((c) => c.id)).toEqual(['code-b']);
    ctx.stop();
  });
});
