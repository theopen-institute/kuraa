// The platform for the host (0391): what the device's own app offers its host of the platform's services, asked over
// the channel the two already have (the desktop shell's stdin and stdout, the iPhone's Bare IPC), as 0389 began it
// with the device's facts. The app says what it offers as it starts the host (`KURAA_PLATFORM`, its report: each
// service at the version its side speaks); the host calls one (`{ call, service, method, args }`), and the app
// answers (`{ answer, ok }` or `{ answer, error }`). Only the services the contract gives the host's side; none where
// there is no app (a server), where the catalog is empty and what uses it goes without.
import type { Json } from '@kuraa/feature-kit';
import { makePlatform, NO_PLATFORM, PLATFORM_SERVICES, type Platform, type PlatformReport, type PlatformServiceName } from '@kuraa/feature-kit/platform';

/** A call to the app, as the channel carries it. */
export interface AppCall {
  call: number;
  service: string;
  method: string;
  args: Json[];
}

/** The device's platform for its host, and the app's answers to its calls. */
export interface AppPlatform {
  readonly platform: Platform;
  /** An answer of the app's (`{ answer, ok }` or `{ answer, error }`): whether it was one. */
  answered(said: unknown): boolean;
  /** The app gone: whatever waits on it hears so. */
  close(): void;
}

/** The longest the host waits for the app's answer (a notification's asks the person first). */
const ANSWER_MS = 10 * 60_000;

/** The app's report, as it gives it (`KURAA_PLATFORM`): only services the host's side may have, each a version. */
export function hostReport(said: unknown): PlatformReport {
  let o = said;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch {
      return {};
    }
  }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out: { [service: string]: number } = {};
  for (const [name, version] of Object.entries(o)) {
    const info = Object.hasOwn(PLATFORM_SERVICES, name) ? PLATFORM_SERVICES[name as PlatformServiceName] : null;
    if (info?.sides.includes('host') && Number.isInteger(version)) out[name] = version as number;
  }
  return out;
}

/** The platform the app offers its host, each call sent by `send`, its answer given back by `answered`. */
export function appPlatform(report: unknown, send: (call: AppCall) => void): AppPlatform {
  const offered = hostReport(report);
  const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  let next = 1;
  const platform = Object.keys(offered).length
    ? makePlatform(offered, (service, method, args) =>
        new Promise((resolve, reject) => {
          const call = next++;
          const timer = setTimeout(() => {
            waiting.delete(call);
            reject(new Error('The app did not answer.'));
          }, ANSWER_MS);
          (timer as { unref?(): void }).unref?.();
          waiting.set(call, { resolve, reject, timer });
          try {
            send({ call, service, method, args });
          } catch (e) {
            clearTimeout(timer);
            waiting.delete(call);
            reject(e as Error);
          }
        }),
      )
    : NO_PLATFORM;
  return {
    platform,
    answered(said) {
      const o = (said ?? {}) as { answer?: unknown; ok?: unknown; error?: unknown };
      if (typeof o.answer !== 'number') return false;
      const w = waiting.get(o.answer);
      if (w) {
        waiting.delete(o.answer);
        clearTimeout(w.timer);
        if (typeof o.error === 'string') w.reject(new Error(o.error));
        else w.resolve(o.ok ?? null);
      }
      return true;
    },
    close() {
      for (const w of waiting.values()) {
        clearTimeout(w.timer);
        w.reject(new Error('The app is gone.'));
      }
      waiting.clear();
    },
  };
}
