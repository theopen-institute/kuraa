// The widths a behaviour hangs on (1000 S8, widths.ts): two, and no other in the shell's styles or code, nor asked of
// the window by a component; so that between them there is no state nobody designed.
import { globSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { effectScope, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ONE_PANE_QUERY, ONE_PANE_WIDTH, PHONE_QUERY, PHONE_WIDTH, useNarrow } from '../src/widths.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const read = (pattern: string) => globSync(pattern, { cwd: ROOT }).map((f) => ({ f, text: readFileSync(ROOT + f, 'utf8') }));
const NAMED = [PHONE_WIDTH, ONE_PANE_WIDTH];
/** Room for what is drawn, no behaviour with it: the shortcuts sheet's two tables one under the other; How it is kept's rows; the margins of a document being made, the editor's in a narrow pane (1016). */
const LAYOUT_ALONE = ['core/client/src/WorkspaceKept.vue: 560', 'core/client/src/style.css: 480', 'core/client/src/style.css: 760'];

describe('the widths the app behaves otherwise at (1000 S8)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('are the two named, in the stylesheet too', () => {
    const found = read('core/client/src/*.{css,ts,vue}').flatMap(({ f, text }) => [...text.matchAll(/\(max-width: (\d+)px\)/g)].map((m) => ({ at: `${f}: ${m[1]}`, px: Number(m[1]) })));
    expect(found.length).toBeGreaterThan(5);
    expect([...new Set(found.filter((x) => !NAMED.includes(x.px)).map((x) => x.at))].sort()).toEqual(LAYOUT_ALONE);
  });

  it('are what a component asks of the window too', () => {
    // (None asks since 1016: a component reads the ways a document opens from the core.)
    const files = read('components/*/src/**/*.{ts,vue}');
    expect(files.length).toBeGreaterThan(50);
    const asked = files.flatMap(({ f, text }) => [...text.matchAll(/matchMedia\('\(max-width: (\d+)px\)'\)/g)].map((m) => ({ f, px: Number(m[1]) })));
    expect(asked.filter((x) => !NAMED.includes(x.px))).toEqual([]);
  });

  it('are followed as the window is made narrower and wider, until their scope ends', async () => {
    let width = 800;
    const told = new Set<() => void>();
    vi.stubGlobal('matchMedia', (q: string) => ({
      get matches() { return width <= Number(/\d+/.exec(q)![0]); },
      addEventListener: (_: string, fn: () => void) => told.add(fn),
      removeEventListener: (_: string, fn: () => void) => told.delete(fn),
    }));
    const said: boolean[] = [];
    const scope = effectScope();
    const [phone, onePane] = scope.run(() => [useNarrow(PHONE_QUERY, (n) => said.push(n)), useNarrow(ONE_PANE_QUERY)])!;
    expect([phone!.value, onePane!.value]).toEqual([false, true]);
    width = 650;
    for (const fn of told) fn();
    await nextTick();
    expect([phone!.value, onePane!.value, said]).toEqual([true, true, [true]]);
    scope.stop();
    expect(told.size).toBe(0);
  });
});
