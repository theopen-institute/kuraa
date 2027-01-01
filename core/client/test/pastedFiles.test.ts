// Files pasted from a folder's menu (1154): the system does the paste, and the page hears only that one came.
import { describe, expect, it } from 'vitest';
import { pastingInto, takePastedFiles } from '../src/pastedFiles.js';

const file = new File(['tides'], 'tides.txt');
const paste = () => Object.assign(new Event('paste', { cancelable: true }), { clipboardData: { items: [{ kind: 'file', getAsFile: () => file }] } });

describe('a paste after a folder’s menu was opened', () => {
  it('goes in that folder, once, and not where something else was done since', () => {
    const win = new EventTarget() as unknown as Window;
    const into = pastingInto(win);
    const added: (string | undefined)[] = [];
    takePastedFiles(win, (items, folder) => {
      expect(items).toHaveLength(1);
      added.push(folder);
      return true;
    }, into.take);
    into.opened('drafts');
    const first = paste();
    win.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(true);
    expect(added).toEqual(['drafts']);
    expect(into.take()).toBeNull();
    for (const since of ['keydown', 'pointerdown']) {
      into.opened('drafts');
      win.dispatchEvent(new Event(since));
      expect(into.take()).toBeNull();
    }
  });
});
