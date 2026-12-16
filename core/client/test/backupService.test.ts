// Your personal backups as the page's service (0422), read through the page's query cache (0497): every few seconds
// while a panel listens, once for every panel, and an answer from a workspace no longer open never told as the open one's.
import { afterEach, describe, expect, it, vi } from 'vitest';

// TanStack Query takes a page with no window for a server, and polls nothing there: a window, before it loads.
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});
import type { Backups } from '@kuraa-writer/page-kit';
import type { HostApi } from '../src/api.js';
import { pageBackups } from '../src/backupService.js';
import { hostQueryKey, makeQueryClient } from '../src/forApi.js';
import { feedSays } from '../src/feedSays.js';

afterEach(() => {
  vi.useRealTimers();
});

const backupsOf = (name: string) => ({ canManage: true, kinds: [], backups: [{ name, kind: 'git', url: `https://example.org/${name}.git` }] }) as unknown as Backups;

describe('your backups, as the page gives them', () => {
  it('are read every few seconds while a panel listens, once for every panel, and no longer once none does', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const read = vi.fn(async () => backupsOf('one'));
    const api = { backups: read } as unknown as HostApi;
    const { service } = pageBackups(() => api, makeQueryClient());
    const told: [(Backups | null)[], (Backups | null)[]] = [[], []];
    const stopA = service.onChange((b) => told[0].push(b));
    const stopB = service.onChange((b) => told[1].push(b));
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(1);
    expect(service.now()?.backups[0]?.name).toBe('one');
    expect(told[0].at(-1)?.backups[0]?.name).toBe('one');
    expect(told[1].at(-1)?.backups[0]?.name).toBe('one');
    await vi.advanceTimersByTimeAsync(3000);
    expect(read).toHaveBeenCalledTimes(2);
    stopA();
    await vi.advanceTimersByTimeAsync(3000);
    expect(read).toHaveBeenCalledTimes(3);
    stopB();
    await vi.advanceTimersByTimeAsync(9000);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('are read as the host’s change feed says they changed, not every few seconds, where it says so (0622)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const read = vi.fn(async () => backupsOf('one'));
    const api = { backups: read } as unknown as HostApi;
    feedSays(api, ['peers', 'backups']);
    const queries = makeQueryClient();
    const { service } = pageBackups(() => api, queries);
    const stop = service.onChange(() => undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(read).toHaveBeenCalledTimes(1);
    // The feed says they changed (workspaceTree.ts).
    await queries.invalidateQueries({ queryKey: hostQueryKey(api, 'backups') });
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalledTimes(2);
    stop();
  });

  it('keep an answer from a workspace no longer open to it: the open one’s told', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    let answerA: (b: Backups) => void = () => undefined;
    const a = { backups: () => new Promise<Backups>((resolve) => (answerA = resolve)) } as unknown as HostApi;
    const b = { backups: async () => backupsOf('b') } as unknown as HostApi;
    let open = a;
    const backups = pageBackups(() => open, makeQueryClient());
    const told: (Backups | null)[] = [];
    backups.service.onChange((x) => told.push(x));
    await vi.advanceTimersByTimeAsync(0);
    // Another workspace opened while the first is still asked.
    open = b;
    backups.workspaceChanged();
    await vi.advanceTimersByTimeAsync(0);
    answerA(backupsOf('a'));
    await vi.advanceTimersByTimeAsync(0);
    expect(backups.service.now()?.backups[0]?.name).toBe('b');
    expect(told.some((x) => x?.backups[0]?.name === 'a')).toBe(false);
    expect(told.at(-1)?.backups[0]?.name).toBe('b');
  });

  it('keep one removed removed, though a read begun before the removal answers after it', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const none = { canManage: true, kinds: [], backups: [] } as unknown as Backups;
    let answer: (b: Backups) => void = () => undefined;
    let reads = 0;
    const api = {
      // The first read answers at once; the next (the feed saying a sync's progress) only once the removal has.
      backups: () => (++reads === 1 ? Promise.resolve(backupsOf('one')) : new Promise<Backups>((resolve) => (answer = resolve))),
      removeBackup: async () => none,
    } as unknown as HostApi;
    feedSays(api, ['backups']);
    const queries = makeQueryClient();
    const { service } = pageBackups(() => api, queries);
    const told: (Backups | null)[] = [];
    service.onChange((x) => told.push(x));
    await vi.advanceTimersByTimeAsync(0);
    expect(service.now()?.backups[0]?.name).toBe('one');
    void queries.invalidateQueries({ queryKey: hostQueryKey(api, 'backups') });
    await vi.advanceTimersByTimeAsync(0);
    expect(reads).toBe(2);
    await service.remove('one');
    answer(backupsOf('one'));
    await vi.advanceTimersByTimeAsync(0);
    expect(service.now()?.backups).toEqual([]);
    expect(told.at(-1)?.backups).toEqual([]);
  });
});
