// Block renderers' contract (0196, step 12): a block's language read from its info string, its text as drawings are
// kept by it (what a renderer draws is checked by the core: @kuraa-writer/drawing-check, 0331).
import { describe, expect, it } from 'vitest';
import { blockLanguage, defineBlockRenderer, drawingText, isBlockRenderer } from '../src/index.js';

describe('a block’s language', () => {
  it('is its first word, or its attributes’ first class, lowercase', () => {
    expect(blockLanguage('mermaid')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('Mermaid title="x"')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('{.mermaid}')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('{#d1 .mermaid .wide}')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage(' c++ ')).toEqual({ language: 'c++', chunk: false });
  });
  it('is said to be a chunk where it is written as one', () => {
    expect(blockLanguage('{mermaid}')).toEqual({ language: 'mermaid', chunk: true });
    expect(blockLanguage('{r echo=FALSE}')).toEqual({ language: 'r', chunk: true });
    expect(blockLanguage('{r, echo=FALSE}')).toEqual({ language: 'r', chunk: true });
  });
  it('is none where it names none', () => {
    expect(blockLanguage('')).toBeNull();
    expect(blockLanguage('{}')).toBeNull();
    expect(blockLanguage('{#only-an-id}')).toBeNull();
  });
});

describe('a block’s text, as drawings are kept by it', () => {
  it('has its lines’ ends as \\n, and nothing blank at its end', () => {
    expect(drawingText('graph TD\r\n  A-->B\r\n\r\n')).toBe('graph TD\n  A-->B');
    expect(drawingText('  indented\n  kept  \n')).toBe('  indented\n  kept');
  });
});

describe('a block renderer', () => {
  it('is marked as one, and known as one; its version is its manifest’s (0403)', () => {
    const r = defineBlockRenderer({ id: 'acme.abc', label: 'ABC', version: '1.0.0', languages: ['abc'], render: async () => ({ svg: '<svg/>' }) });
    expect(r).toMatchObject({ kind: 'block-renderer' });
    expect(r).not.toHaveProperty('apiVersion');
    expect(isBlockRenderer(r)).toBe(true);
    expect(isBlockRenderer({ id: 'x', kind: 'block-renderer' })).toBe(false);
  });
});
