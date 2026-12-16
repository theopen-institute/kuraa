import { describe, expect, it } from 'vitest';
import { jsonLines, lineReader } from '../src/jsonLines.js';

describe('one JSON value a line (0613 2D)', () => {
  it('reads a character split between two chunks whole (M5)', () => {
    const heard: unknown[] = [];
    const take = jsonLines((v) => heard.push(v));
    const bytes = new TextEncoder().encode(`${JSON.stringify({ save: { path: 'a.md', text: 'café 🌍 naïve' } })}\n`);
    // Split inside é (two bytes) and inside 🌍 (four), each byte a chunk of its own after.
    const e = bytes.indexOf(0xc3);
    const globe = bytes.indexOf(0xf0);
    take(bytes.subarray(0, e + 1));
    take(bytes.subarray(e + 1, globe + 2));
    for (let i = globe + 2; i < bytes.length; i++) take(bytes.subarray(i, i + 1));
    expect(heard).toEqual([{ save: { path: 'a.md', text: 'café 🌍 naïve' } }]);
  });

  it('takes several lines in a chunk, a line across chunks, \\r\\n, and skips blank ones and what is not JSON', () => {
    const heard: unknown[] = [];
    const notJson: string[] = [];
    const take = jsonLines((v) => heard.push(v), { notJson: (t) => notJson.push(t) });
    take('{"a":1}\n\n{"b":');
    take('2}\r\nnot json\n{"c":3}');
    expect(heard).toEqual([{ a: 1 }, { b: 2 }]);
    take('\n');
    expect(heard).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
    expect(notJson).toEqual(['not json']);
  });

  it('drops a line longer than the longest, whole, and goes on with the next', () => {
    const lines: string[] = [];
    const tooLong: number[] = [];
    const take = lineReader((t) => lines.push(t), { longest: 8, tooLong: (n) => tooLong.push(n) });
    take('short\n0123456');
    take('789abcdef');
    take('ghij\nnext\n');
    take('0123456789\nlast\n');
    expect(lines).toEqual(['short', 'next', 'last']);
    expect(tooLong).toEqual([16, 10]);
  });
});
