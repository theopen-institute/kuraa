// The platform for the host (0391): what the device's app offers its host, asked over their channel.
import { describe, expect, it } from 'vitest';
import { appPlatform, hostReport, type AppCall } from '../src/appPlatform.js';

describe("the app's platform, for its host (0391)", () => {
  it("takes only the services the host's side may have, each at a version", () => {
    // The device's facts the page's alone (1000 K10): the host is told them by the app's own line.
    expect(hostReport('{"notify":"1.1","spelling":"1.0","menuBar":1,"device":1,"made":1}')).toEqual({ notify: '1.1' });
    expect(hostReport({ notify: '1' })).toEqual({});
    expect(hostReport('not json')).toEqual({});
    expect(hostReport(undefined)).toEqual({});
  });

  it('asks the app over the channel and gives back its answers, each to its own call', async () => {
    const sent: AppCall[] = [];
    const app = appPlatform('{"notify":1}', (c) => void sent.push(c));
    const notify = app.platform.get('notify');
    expect(notify).not.toBeNull();
    const first = notify!.show({ title: 'Done', body: 'Book.pdf', open: { workspace: 'w1', path: 'Book.md' }, made: 'up' } as never);
    const second = notify!.allow();
    expect(sent).toEqual([
      { call: 1, service: 'notify', method: 'show', args: [{ title: 'Done', body: 'Book.pdf', open: { workspace: 'w1', path: 'Book.md' } }] },
      { call: 2, service: 'notify', method: 'allow', args: [] },
    ]);
    expect(app.answered({ answer: 2, ok: false })).toBe(true);
    expect(app.answered({ answer: 1, ok: true })).toBe(true);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(false);
    // Not an answer: something else the app said.
    expect(app.answered({ device: {} })).toBe(false);
  });

  it('says no where the app refused, or went', async () => {
    const app = appPlatform({ notify: 1 }, () => undefined);
    const refused = app.platform.get('notify')!.show({ title: 'A' });
    app.answered({ answer: 1, error: 'The app gives its host no notify.show.' });
    await expect(refused).resolves.toBe(false);
    const waiting = app.platform.get('notify')!.show({ title: 'B' });
    app.close();
    await expect(waiting).resolves.toBe(false);
  });

  it('offers nothing where there is no app', () => {
    const none = appPlatform(undefined, () => {
      throw new Error('never sent');
    });
    expect(none.platform.offered()).toEqual([]);
  });
});
