// One workspace's codes are not another's (0135): a feature's context lasts as long as the page, so
// what it keeps of a workspace is read afresh as each is opened (activate).
import { describe, expect, it } from 'vitest';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import { annotationsClient, codesOf } from '../src/client.js';

const book = (label: string, id: string) => ({ scheme: `urn:kuraa:codebook:${label}`, label, codes: [{ id, label: `${label}’s code`, colour: '#aa3355' }] });
const settled = () => new Promise((r) => setTimeout(r, 0));

describe('the codebook kept for a page', () => {
  it('is the open workspace’s: read afresh as another is opened, and never the last one’s meanwhile', async () => {
    // The one context a page has, asking whichever workspace is open.
    let open = 'a';
    const answers: Record<string, unknown> = { a: { path: '.kuraa/codebook.jsonld', book: book('A', 'code-a') }, b: { path: '.kuraa/codebook.jsonld', book: book('B', 'code-b') } };
    const ctx = {
      request: async () => answers[open],
      onMessage: () => () => undefined,
      status: () => ({ settings: { coding: true } }),
    } as unknown as FeatureClientContext;

    let stop = annotationsClient.activate!(ctx);
    const codes = codesOf(ctx);
    await settled();
    expect(codes.book.codes.map((c) => c.id)).toEqual(['code-a']);

    // Another workspace: the first one's codes are gone at once, then this one's are there.
    if (stop) stop();
    expect(codes.book.codes).toEqual([]);
    open = 'b';
    stop = annotationsClient.activate!(ctx);
    expect(codesOf(ctx)).toBe(codes);
    expect(codes.book.codes).toEqual([]);
    await settled();
    expect(codes.book.codes.map((c) => c.id)).toEqual(['code-b']);
    if (stop) stop();
  });
});
