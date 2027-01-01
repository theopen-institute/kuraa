// A picture in a document's text dragged out of the page (1150): told to the app as its file while the drag lasts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAGGED_FILE } from '@kuraa-writer/prosemirror-kit';
import { followDragsOut } from '../src/dragOut.js';

/** An event of a drag, of an element within one saying its file (or saying none). */
const event = (type: string, file: string | null = null): Event =>
  Object.defineProperty(new Event(type), 'target', { value: { closest: (selector: string) => (file && selector === `[${DRAGGED_FILE}]` ? { getAttribute: () => file } : null) } });

describe('a picture dragged out of the text', () => {
  let page: EventTarget;
  beforeEach(() => vi.stubGlobal('window', (page = new EventTarget())));
  afterEach(() => vi.unstubAllGlobals());

  it('is carried as its file, and no more once the drag is over', async () => {
    const out = { carry: vi.fn(), end: vi.fn() };
    const stop = followDragsOut({ service: () => out, where: (p) => Promise.resolve(`/ws/${p}`) });
    page.dispatchEvent(event('dragstart', 'images/harbour.png'));
    await vi.waitFor(() => expect(out.carry).toHaveBeenCalledWith(['/ws/images/harbour.png']));
    page.dispatchEvent(event('dragend'));
    expect(out.end).toHaveBeenCalledTimes(1);
    stop();
  });

  it('is not carried where the drag ended before its file was found, nor is text', async () => {
    const out = { carry: vi.fn(), end: vi.fn() };
    let found: (path: string) => void = () => undefined;
    const where = vi.fn(() => new Promise<string>((done) => (found = done)));
    const stop = followDragsOut({ service: () => out, where });
    page.dispatchEvent(event('dragstart'));
    expect(where).not.toHaveBeenCalled();
    page.dispatchEvent(event('dragstart', 'images/harbour.png'));
    page.dispatchEvent(event('drop'));
    found('/ws/images/harbour.png');
    await Promise.resolve();
    await Promise.resolve();
    expect(out.carry).not.toHaveBeenCalled();
    stop();
  });
});
