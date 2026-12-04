import { describe, expect, it } from 'vitest';
import { webHaptics, webShare } from '../src/webPlatform.js';

/** A browser's navigator, as far as sharing goes. */
const browser = (share?: (data: ShareData) => Promise<void>, canShare?: (data: ShareData) => boolean) => ({ share, canShare }) as unknown as Navigator;

describe("the page's own sharing (0369, step 3)", () => {
  it('is none where the browser has no share', () => {
    expect(webShare(browser())).toBeNull();
    expect(webShare(undefined)).toBeNull();
  });

  it("shares files as the browser's own, of their names and types, and asks first whether it can", async () => {
    const shared: ShareData[] = [];
    const s = webShare(browser(async (d) => void shared.push(d), (d) => !!d.files?.every((f) => f.type === 'application/pdf')))!;
    expect(s.can({ url: 'https://example.org/' })).toBe(true);
    expect(s.can({ files: [{ name: 'a.pdf', type: 'application/pdf', data: new Uint8Array() }] })).toBe(true);
    expect(s.can({ files: [{ name: 'a.docx', data: new Uint8Array() }] })).toBe(false);
    expect(await s.share({ title: 'T', files: [{ name: 'dir/a.pdf', type: 'application/pdf', data: new Uint8Array([1, 2]) }] })).toBe(true);
    expect(shared[0]!.title).toBe('T');
    const file = shared[0]!.files![0]!;
    expect([file.name, file.type, [...new Uint8Array(await file.arrayBuffer())]]).toEqual(['a.pdf', 'application/pdf', [1, 2]]);
  });

  it('says false where the person closed it, and rejects where it failed', async () => {
    expect(await webShare(browser(() => Promise.reject(new DOMException('closed', 'AbortError'))))!.share({ text: 'x' })).toBe(false);
    await expect(webShare(browser(() => Promise.reject(new DOMException('no', 'NotAllowedError'))))!.share({ text: 'x' })).rejects.toThrow('no');
    // A browser that shares no files says so.
    expect(webShare(browser(async () => undefined))!.can({ files: [{ name: 'a', data: new Uint8Array() }] })).toBe(false);
  });
});

describe("the page's own touch feedback (0369, step 4)", () => {
  it("vibrates only on a touch screen whose browser has vibration, and never throws for one refused", () => {
    const felt: unknown[] = [];
    const nav = { vibrate: (p: number | number[]) => (felt.push(p), true) } as unknown as Navigator;
    // A computer's browser has vibrate with nothing to vibrate; Safari has none.
    expect(webHaptics(nav, false)).toBeNull();
    expect(webHaptics({} as Navigator, true)).toBeNull();
    const h = webHaptics(nav, true)!;
    h.impact('light');
    h.selection();
    h.notice('error');
    expect(felt).toEqual([8, 5, [30, 60, 30, 60, 30]]);
    const refusing = webHaptics({ vibrate: () => { throw new Error('no activation'); } } as unknown as Navigator, true)!;
    expect(() => refusing.impact('heavy')).not.toThrow();
  });
});
