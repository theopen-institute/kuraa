import { expect, it } from 'vitest';
import { accelerator } from '../src/accelerator.js';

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
