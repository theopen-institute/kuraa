import { expect, it } from 'vitest';
import { accelerator, popupWithAccelerators } from '../src/accelerator.js';

it("writes a command's keys as the app's menus take them (0369, step 4)", () => {
  expect(accelerator('Mod-n')).toBe('CmdOrCtrl+N');
  expect(accelerator('Mod-Shift-z')).toBe('CmdOrCtrl+Shift+Z');
  expect(accelerator('Mod-Alt-t')).toBe('CmdOrCtrl+Alt+T');
  expect(accelerator('Ctrl-Mod-ArrowLeft')).toBe('Ctrl+CmdOrCtrl+ArrowLeft');
  expect(accelerator('Mod-,')).toBe('CmdOrCtrl+,');
  expect(accelerator('Mod-/')).toBe('CmdOrCtrl+/');
  expect(accelerator('Mod--')).toBe('CmdOrCtrl+-');
  expect(accelerator('F8')).toBe('F8');
  // None for none, a sequence, or a modifier the menus do not know.
  expect(accelerator(undefined)).toBeUndefined();
  expect(accelerator('Mod-k Mod-s')).toBeUndefined();
  expect(accelerator('Hyper-x')).toBeUndefined();
});

it("gives the app a pop-up menu's keys as its menus write them, any the menu bar's may have (0613 2G)", () => {
  const menu = {
    at: { x: 1, y: 2 },
    items: [
      { id: 'a', label: 'A', keys: 'Mod-1' },
      null,
      { id: 'b', label: 'B', keys: 'Mod-Shift-ArrowLeft', checked: true },
      { id: 'c', label: 'C', keys: 'Mod-k Mod-s', accelerator: 'Cmd+Q' },
      { id: 'd', label: 'D', keys: 'Mod-,' },
      { id: 'e', label: 'E' },
    ],
  };
  expect(popupWithAccelerators(menu)).toEqual({
    at: { x: 1, y: 2 },
    items: [
      { id: 'a', label: 'A', accelerator: 'CmdOrCtrl+1' },
      null,
      // Keys the app's own conversion had left out: a key of more than one letter, a sign.
      { id: 'b', label: 'B', accelerator: 'CmdOrCtrl+Shift+ArrowLeft', checked: true },
      // A sequence has none, and the page's own is never passed on.
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D', accelerator: 'CmdOrCtrl+,' },
      { id: 'e', label: 'E' },
    ],
  });
  expect(popupWithAccelerators(null)).toBeNull();
});
