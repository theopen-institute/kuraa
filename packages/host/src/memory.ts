// Memory short on the device (decision 0401). The device's own app says so where the system tells it (an iPhone's
// memory warning, a Mac's memory-pressure source), on the channel it already has with its host; where there is no
// such word (Windows, Linux, a server, a container), the host looks itself at what memory is left for it. Either way
// the hub hears it once, and each of its workspaces' hosts lets go of what it can make again: rooms nobody is in
// (their edits saved first), libgit2's cache, and what the components say they can (`onMemoryLow`).
import { freemem, totalmem } from 'node:os';
import type { MemoryLevel } from '@kuraa-writer/feature-kit/host';

export type { MemoryLevel };

/** The same word heard again within this long is not said again: a system says it in bursts. */
const QUIET_MS = 30_000;

/** What the device says of its memory, for the hub and each of its hosts. */
export class DeviceMemory {
  private readonly listeners = new Set<(level: MemoryLevel) => void>();
  private last: { level: MemoryLevel; at: number } | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Told when memory is short, until stopped. Returns how to stop. */
  onShort(fn: (level: MemoryLevel) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** What the app (or the host's own look, `watchAvailable`) says: anything but `low` or `critical` is not taken. */
  short(said: unknown): void {
    const level = said === 'critical' ? 'critical' : said === 'low' ? 'low' : null;
    if (!level) return;
    const at = this.now();
    // Said again soon after: not again, unless it is worse now.
    if (this.last && at - this.last.at < QUIET_MS && (this.last.level === 'critical' || level === 'low')) return;
    this.last = { level, at };
    for (const fn of this.listeners) {
      try {
        fn(level);
      } catch {
        // One listener failing is no reason for the others not to hear.
      }
    }
  }
}

/** How often the host looks itself, where it does. */
const LOOK_EVERY_MS = 15_000;

/** What is left for this process, and of how much: its container's limit where it has one. */
function memoryNow(): { available: number; total: number } {
  const p = process as { availableMemory?: () => number; constrainedMemory?: () => number };
  const constrained = p.constrainedMemory?.() ?? 0;
  const total = constrained > 0 && constrained < totalmem() ? constrained : totalmem();
  return { available: p.availableMemory?.() ?? freemem(), total };
}

/** The level for what is left: under a tenth, low; under a twentieth, critical. */
export function levelOf(m: { available: number; total: number }): MemoryLevel | null {
  if (!(m.total > 0)) return null;
  const left = m.available / m.total;
  return left < 0.05 ? 'critical' : left < 0.1 ? 'low' : null;
}

/**
 * The host's own look at the memory left (0401), where no app says it: on Windows and Linux (a server, a container,
 * the desktop app there), each LOOK_EVERY_MS; said as it becomes short, and again as it gets worse. Not on a Mac or a
 * phone, whose apps say it from the system (what is free there says little: the system keeps memory full of caches).
 * Never keeps the process alive. Returns how to stop.
 */
export function watchAvailable(memory: DeviceMemory, o: { read?: () => { available: number; total: number }; everyMs?: number } = {}): () => void {
  const read = o.read ?? memoryNow;
  let was: MemoryLevel | null = null;
  const look = () => {
    let level: MemoryLevel | null;
    try {
      level = levelOf(read());
    } catch {
      return;
    }
    if (level && level !== was && !(was === 'critical' && level === 'low')) memory.short(level);
    was = level;
  };
  const timer = setInterval(look, o.everyMs ?? LOOK_EVERY_MS);
  (timer as { unref?(): void }).unref?.();
  return () => clearInterval(timer);
}

/** Whether the host looks itself here (watchAvailable): where no app says it. */
export function looksItself(platform: string = process.platform): boolean {
  return platform === 'win32' || platform === 'linux';
}
