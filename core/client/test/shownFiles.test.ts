// Files shown as they are (0198: a PDF): a search match brought into view in one once its view offers its places (0213).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed } from 'vue';
import type { DocumentType, ShownType } from '@kuraa-writer/kernel';
import type { FilePlaces, FormatView } from '@kuraa-writer/format-kit';
import { testShellState, withShellState } from '../src/shellState.js';
import { useShownFiles } from '../src/shownFiles.js';

/** Just enough of an element for the mount to put its band, view and layer in. */
const element = (): HTMLElement => {
  const el = { className: '', dataset: {}, append: () => undefined, remove: () => undefined };
  return el as unknown as HTMLElement;
};

afterEach(() => vi.unstubAllGlobals());

describe('a file shown as it is in two panes', () => {
  it('has a search match brought into view in the one left after the other closes (1000 C3)', () => {
    vi.stubGlobal('document', { createElement: element });
    const revealed: string[] = [];
    const placesOf = (pane: string): FilePlaces => ({ text: 'the harbour at dawn', reveal: () => void revealed.push(pane), mark: () => undefined }) as unknown as FilePlaces;
    const offered = [placesOf('first'), placesOf('second')];
    let n = 0;
    const view = { mount: (_el: HTMLElement, o: { offer: (p: FilePlaces) => void }) => (o.offer(offered[n++]!), () => undefined) } as unknown as FormatView;
    const pdf = { id: 'pdf' } as ShownType;
    const shown = withShellState(testShellState(), () => useShownFiles({
      shownTypes: computed(() => [pdf]),
      views: () => ({ pdf: view }),
      typeAt: () => undefined,
      fileAt: () => null,
      nameOf: (p) => p,
      placeOf: () => undefined,
      keepPlace: () => undefined,
      startFeatures: () => () => undefined,
      offerActions: () => ({ stop: () => undefined }),
    }));
    const first = shown.shownMountOf('notes.pdf', pdf, 'tab-1')(element());
    const second = shown.shownMountOf('notes.pdf', pdf, 'tab-2')(element());
    // The second pane closed: the first still shows it, and a match opened in it is brought into view there.
    second();
    shown.revealMatch('notes.pdf', { from: 4, to: 11 });
    expect(revealed).toEqual(['first']);
    first();
  });

  it('shows a file of code as its picture where a shown type draws it, and no other (1116)', () => {
    const image = { id: 'image', match: (p: string) => p.endsWith('.svg') || p.endsWith('.md') } as ShownType;
    const types: Record<string, DocumentType> = { 'a.svg': { id: 'text', lines: {} }, 'a.R': { id: 'text', lines: {} }, 'a.md': { id: 'md' } } as never;
    const shownWith = (views: Record<string, FormatView>) => withShellState(testShellState(), () => useShownFiles({
      shownTypes: computed(() => [image]),
      views: () => views,
      typeAt: (p) => (p ? types[p] : undefined),
      fileAt: () => null,
      nameOf: (p) => p,
      placeOf: () => undefined,
      keepPlace: () => undefined,
      startFeatures: () => () => undefined,
      offerActions: () => ({ stop: () => undefined }),
    }));
    const { pictureOf, shownAt } = shownWith({ image: {} as FormatView });
    expect(['a.svg', 'a.R', 'a.md', null].map((p) => pictureOf(p)?.id)).toEqual(['image', undefined, undefined, undefined]);
    expect(shownAt('a.svg')?.id).toBe('image');
    expect(shownWith({}).pictureOf('a.svg')).toBeUndefined();
  });
});
