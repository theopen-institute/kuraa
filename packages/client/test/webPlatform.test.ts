import { describe, expect, it, vi } from 'vitest';
import { webDevice, webHaptics, webShare } from '../src/webPlatform.js';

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

describe("what the browser tells of the device (0389)", () => {
  it('says online everywhere, Data Saver and the battery where it has them, and tells of their changes', async () => {
    const win = new EventTarget() as EventTarget & { navigator: unknown };
    const connection = Object.assign(new EventTarget(), { saveData: false });
    const battery = Object.assign(new EventTarget(), { charging: false });
    const nav = { onLine: true, connection, getBattery: async () => battery };
    win.navigator = nav;
    const device = webDevice(win as unknown as Window)!;
    expect(device.facts()).toEqual({ online: true, constrained: false });
    const told: unknown[] = [];
    device.onChange((f) => void told.push(f));
    await vi.waitFor(() => expect(device.facts()).toEqual({ online: true, constrained: false, onBattery: true }));
    nav.onLine = false;
    win.dispatchEvent(new Event('offline'));
    connection.saveData = true;
    connection.dispatchEvent(new Event('change'));
    expect(told.at(-1)).toEqual({ online: false, constrained: true, onBattery: true });
  });

  it('says only online where the browser tells nothing else (Safari), and nothing with no window', () => {
    const win = Object.assign(new EventTarget(), { navigator: { onLine: true } });
    expect(webDevice(win as unknown as Window)!.facts()).toEqual({ online: true });
    expect(webDevice(undefined)).toBeNull();
  });
});
