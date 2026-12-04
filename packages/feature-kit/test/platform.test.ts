import { describe, expect, it } from 'vitest';
import { makePlatform, NO_PLATFORM, platformLacks, platformServiceOf, type SpeechService } from '../src/platform.js';

describe('what the device offers (0353)', () => {
  it('is made from what the app reports, at the version this contract speaks, asked through one call', async () => {
    const said: unknown[][] = [];
    const p = makePlatform({ spelling: 1, speech: 2, unknown: 1 }, async (service, method, args) => {
      said.push([service, method, ...args]);
      if (method === 'suggest') return args[0] === 'recieve' ? ['receive', 7] : null;
      return undefined;
    });
    // Speech at a version this page does not speak, and a service it does not know: neither offered.
    expect(p.offered()).toEqual(['spelling']);
    expect(p.has('speech')).toBe(false);
    expect(p.get('speech')).toBeNull();
    const spelling = p.get('spelling')!;
    expect(p.get('spelling')).toBe(spelling);
    expect(await spelling.suggest('recieve')).toEqual(['receive']);
    expect(await spelling.suggest('receive')).toBeNull();
    spelling.learn('kuraa');
    expect(said).toEqual([['spelling', 'suggest', 'recieve'], ['spelling', 'suggest', 'receive'], ['spelling', 'learn', 'kuraa']]);
  });

  it("answers null where the app's spell checker fails, and never pretends", async () => {
    const p = makePlatform({ spelling: 1 }, () => Promise.reject(new Error('gone')));
    expect(await p.get('spelling')!.suggest('x')).toBeNull();
    expect(() => p.get('spelling')!.learn('x')).not.toThrow();
    // A report with no way to call the app gives nothing.
    expect(makePlatform({ spelling: 1 }).offered()).toEqual([]);
    expect(NO_PLATFORM.offered()).toEqual([]);
  });

  it("takes the page's own where the app gives none, the app's first", () => {
    const web: SpeechService = { voices: async () => [], speak: () => Promise.reject(new Error('no')) };
    expect(makePlatform({}, undefined, { speech: web }).get('speech')).toBe(web);
    expect(makePlatform({ speech: 1 }, async () => [], { speech: web }).get('speech')).not.toBe(web);
  });

  it('says what a feature needs that the device lacks, a service this page does not know among it', () => {
    const p = makePlatform({ speech: 1 }, async () => null);
    expect(platformLacks(['platform.speech', 'platform.spelling', 'platform.menuBar'], p)).toEqual(['spelling', 'menuBar']);
    expect(platformLacks(undefined, p)).toEqual([]);
    expect(platformServiceOf('platform.speech')).toBe('speech');
    expect(platformServiceOf('platform.toString')).toBeNull();
    expect(platformServiceOf('speech')).toBeNull();
  });
});
