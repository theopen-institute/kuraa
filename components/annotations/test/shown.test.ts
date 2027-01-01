// A file shown as it is (0202), and the types of annotation on it: each started as it comes into use, which may be after
// the file is open (1152: Comments switched on then were not there until it was opened again).
import { describe, expect, it } from 'vitest';
import { shown } from '../src/client/base.js';
import type { AnnotatedFile, ClientKind } from '../src/kinds.js';

describe('the types of annotation on a file shown as it is', () => {
  it('are started as they come into use, once each, and stopped as they go or the file closes', () => {
    const said: string[] = [];
    const kind = (id: string) => ({ from: id, make: (): ClientKind => ({ editor: () => ({}) as never, shown: () => (said.push(`${id} started`), () => void said.push(`${id} stopped`)) }) });
    let inUse: ReturnType<typeof kind>[] = [];
    let tell = () => undefined as void;
    const ctx = {
      places: {},
      // Made anew at each asking, as the page makes them.
      contributions: () => inUse.map((k) => ({ from: k.from, value: k.make() })),
      onContributions: (fn: () => void) => ((tell = fn), () => void said.push('listening no more')),
    } as unknown as AnnotatedFile;
    const parts = shown(ctx);
    expect(said).toEqual([]);
    inUse = [kind('comments')];
    tell();
    inUse = [...inUse, kind('coding')];
    tell();
    tell();
    expect(said).toEqual(['comments started', 'coding started']);
    inUse = inUse.slice(0, 1);
    tell();
    expect(said.splice(0)).toEqual(['comments started', 'coding started', 'coding stopped']);
    parts.stop?.();
    expect(said).toEqual(['listening no more', 'comments stopped']);
  });
});
