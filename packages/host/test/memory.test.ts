// Memory short on the device (0401): said once in a burst, again if worse; the host's own look where no app says it.
import { describe, expect, it, vi } from 'vitest';
import { DeviceMemory, levelOf, looksItself, watchAvailable, type MemoryLevel } from '../src/memory.js';

describe('memory short on the device', () => {
  it('is told once in a burst, and again when worse or after a while', () => {
    let now = 0;
    const memory = new DeviceMemory(() => now);
    const heard: MemoryLevel[] = [];
    memory.onShort((l) => heard.push(l));
    memory.short('low');
    memory.short('low');
    memory.short('nonsense');
    memory.short('critical');
    memory.short('low');
    now = 31_000;
    memory.short('low');
    expect(heard).toEqual(['low', 'critical', 'low']);
  });

  it('is low under a tenth left, critical under a twentieth', () => {
    expect(levelOf({ available: 500, total: 1000 })).toBeNull();
    expect(levelOf({ available: 90, total: 1000 })).toBe('low');
    expect(levelOf({ available: 40, total: 1000 })).toBe('critical');
    expect(levelOf({ available: 40, total: 0 })).toBeNull();
  });

  it('is looked at by the host where no app says it, and said as it becomes short', () => {
    vi.useFakeTimers();
    try {
      const memory = new DeviceMemory();
      const heard: MemoryLevel[] = [];
      memory.onShort((l) => heard.push(l));
      const left = { available: 500, total: 1000 };
      const stop = watchAvailable(memory, { read: () => left, everyMs: 1000 });
      vi.advanceTimersByTime(1000);
      left.available = 80;
      vi.advanceTimersByTime(1000);
      vi.advanceTimersByTime(1000);
      left.available = 30;
      vi.advanceTimersByTime(1000);
      stop();
      left.available = 500;
      vi.advanceTimersByTime(5000);
      expect(heard).toEqual(['low', 'critical']);
    } finally {
      vi.useRealTimers();
    }
    expect(looksItself('linux')).toBe(true);
    expect(looksItself('win32')).toBe(true);
    expect(looksItself('darwin')).toBe(false);
    expect(looksItself('ios')).toBe(false);
  });
});
