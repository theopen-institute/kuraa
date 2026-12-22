// The host's downloads service (0625): what renderers, formats and features register into it, listed once each,
// fetched and removed one at a time, and told as one changes.
import { describe, expect, it, vi } from 'vitest';
import type { Download } from '@kuraa-writer/host-kit';
import { DeviceDownloads, Downloads, refuseDownloads } from '../src/downloads.js';

function download(id: string, label = id): Download & { finish: () => void } {
  let here = false;
  let finish = () => {};
  return {
    id, label, description: '', version: '1', downloadBytes: 5,
    present: async () => (here ? { size: 5, at: '2026-12-10T00:00:00Z' } : null),
    fetch: ({ progress }) => new Promise<void>((resolve) => {
      progress('Halfway');
      finish = () => {
        here = true;
        resolve();
      };
    }),
    remove: async () => void (here = false),
    finish: () => finish(),
  };
}

describe('the downloads service', () => {
  it('lists what its sources register, once each by id, with the component each is of', async () => {
    const downloads = new Downloads(() => undefined, new DeviceDownloads());
    const pandoc = download('svc-pandoc', 'pandoc');
    downloads.register(() => [{ component: 'render-pandoc', download: pandoc }]);
    const stop = downloads.register(() => [{ component: 'format-office', download: download('svc-office') }, { component: 'other', download: download('svc-pandoc', 'again') }]);
    expect(downloads.list().map((d) => [d.component, d.download.id])).toEqual([['render-pandoc', 'svc-pandoc'], ['format-office', 'svc-office']]);
    expect(await downloads.states()).toEqual([
      expect.objectContaining({ id: 'svc-pandoc', label: 'pandoc', state: 'absent', component: 'render-pandoc', always: true }),
      expect.objectContaining({ id: 'svc-office', component: 'format-office' }),
    ]);
    expect(downloads.offer('svc-pandoc')).toEqual({ tool: 'svc-pandoc', label: 'pandoc', downloadBytes: 5 });
    stop();
    expect(downloads.get('svc-office')).toBeUndefined();
    expect(downloads.offer('svc-office')).toBeNull();
    expect(downloads.fetch('svc-office')).toBeUndefined();
  });

  it('fetches one at a time, joining one under way, and tells its listeners as it goes', async () => {
    const downloads = new Downloads(() => undefined, new DeviceDownloads());
    const model = download('svc-model');
    downloads.register(() => [{ component: 'voices', download: model }]);
    const told = vi.fn();
    const stop = downloads.onChanged(told);
    const first = downloads.fetch('svc-model')!;
    expect(downloads.fetch('svc-model')!.done).toBe(first.done);
    expect(downloads.remove('svc-model')).toMatchObject({ ok: false, message: 'svc-model is being downloaded.' });
    expect(await downloads.states()).toEqual([expect.objectContaining({ state: 'downloading', progress: 'Halfway' })]);
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
    told.mockClear();
    model.finish();
    expect(await first.done).toMatchObject({ ok: true, message: 'svc-model is on this computer.' });
    expect(await downloads.states()).toEqual([expect.objectContaining({ state: 'ready', size: 5 })]);
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
    told.mockClear();
    expect(await downloads.remove('svc-model')!.done).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
    stop();
  });

  // 1000 A16: a part's fetch asked while the download was being removed resolved once the removal had, as if fetched.
  it('refuses a part\'s fetch while it is being removed, as its contract says, and fetches once it is gone', async () => {
    const downloads = new Downloads(() => undefined, new DeviceDownloads());
    const model = download('svc-voice');
    let removed!: () => void;
    model.remove = () => new Promise<void>((r) => (removed = r));
    downloads.register(() => [{ component: 'voices', download: model }]);
    const given = downloads.given({ id: 'voices', downloads: [model] }, 'svc-voice');
    const removing = downloads.remove('svc-voice')!;
    const fetching = given.fetch();
    removed();
    expect(await removing.done).toMatchObject({ ok: true });
    await expect(fetching).rejects.toThrow('svc-voice is being removed.');
    // Gone: fetched again.
    const again = given.fetch();
    model.finish();
    await expect(again).resolves.toBeUndefined();
  });

  it('is the device’s (0831 R7): two hosts on one device join one fetch, another device’s is its own, and a closed device tells no one', async () => {
    const device = new DeviceDownloads();
    const [a, b] = [new Downloads(() => undefined, device), new Downloads(() => undefined, device)];
    const elsewhere = new Downloads(() => undefined, new DeviceDownloads());
    const model = download('svc-shared');
    for (const d of [a, b, elsewhere]) d.register(() => [{ component: 'voices', download: model }]);
    const told = vi.fn();
    b.onChanged(told);
    const first = a.fetch('svc-shared')!;
    expect(b.fetch('svc-shared')!.done).toBe(first.done);
    expect(await b.states()).toEqual([expect.objectContaining({ state: 'downloading' })]);
    expect(await elsewhere.states()).toEqual([expect.objectContaining({ state: 'absent' })]);
    await vi.waitFor(() => expect(told).toHaveBeenCalled());
    device.close();
    told.mockClear();
    model.finish();
    expect(await first.done).toMatchObject({ ok: true });
    await new Promise((r) => setTimeout(r, 400));
    expect(told).not.toHaveBeenCalled();
  });

  // Last: a refusal is the process's, for good.
  it('on a device that downloads no code, refuses all but data alone (0812)', async () => {
    refuseDownloads('No code here.');
    const downloads = new Downloads(() => undefined, new DeviceDownloads());
    const program = download('svc-program');
    const model = { ...download('svc-voice-model'), data: true };
    downloads.register(() => [{ component: 'tools', download: program }, { component: 'voices', download: model }]);
    expect(await downloads.states()).toEqual([expect.objectContaining({ id: 'svc-program', unavailable: 'No code here.' }), expect.objectContaining({ id: 'svc-voice-model', unavailable: null })]);
    expect(downloads.fetch('svc-program')).toMatchObject({ ok: false, message: 'No code here.' });
    const fetching = downloads.fetch('svc-voice-model')!;
    expect(fetching.ok).toBe(true);
    model.finish();
    expect(await fetching.done).toMatchObject({ ok: true });
  });
});
