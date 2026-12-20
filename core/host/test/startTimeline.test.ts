// How a start is said in the log (0966): only while it is the app's start, and the page's steps in their order.
import { afterEach, describe, expect, it } from 'vitest';
import { appBegan, pageStartLine, sinceAppBegan, startLine } from '../src/startTimeline.js';

afterEach(() => appBegan(null));

describe('the start’s timeline', () => {
  it('says nothing where the app told no time, or long after it began', () => {
    expect(startLine('the hub serving')).toBeNull();
    appBegan('not a time');
    expect(sinceAppBegan()).toBeNull();
    appBegan(String(Date.now() - 10 * 60_000));
    expect(startLine('the hub serving')).toBeNull();
  });

  it('says a step by how long after the app began it came', () => {
    appBegan('1000');
    expect(startLine('the hub serving', 1420)).toBe('start: the hub serving 420 ms after the app began');
    expect(sinceAppBegan(900)).toBeNull();
  });

  it('says the page’s steps in order, from when it began to load, leaving out what is no time', () => {
    appBegan(1000);
    expect(pageStartLine({ editor: 1150.4, files: 590, nonsense: 3, text: Number.NaN, read: 20 }, 1800)).toBe(
      'start: the page began to load 800 ms after the app began: its HTML read 20 ms, the files shown 590 ms, the editor ready 1150 ms (each from the page beginning to load)',
    );
    appBegan(null);
    expect(pageStartLine({}, 1800)).toBe('start: the page: no steps timed (each from the page beginning to load)');
  });
});
