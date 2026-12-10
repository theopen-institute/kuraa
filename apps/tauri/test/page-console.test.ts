import { expect, it } from 'vitest';
import { consoleLine } from '../src/page-console.js';

it("says a console call as one line, as the terminal shows it (pnpm edge --attach)", () => {
  expect(consoleLine(['[hub]', 'opened', 3, true, null, undefined])).toBe('[hub] opened 3 true null undefined');
  expect(consoleLine([{ a: 1, b: ['x'] }])).toBe('{"a":1,"b":["x"]}');
  // Styles left out with their arguments; what follows them kept.
  expect(consoleLine(['%cKuraa%c ready', 'color: red', 'color: blue', 'at once'])).toBe('Kuraa ready at once');
  // An error with its stack; something JSON cannot say, as JavaScript says it.
  const e = new Error('lost');
  expect(consoleLine(['failed:', e])).toBe(`failed: ${e.stack}`);
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  expect(consoleLine([cycle])).toBe('[object Object]');
  expect(consoleLine([10n])).toBe('10');
});
