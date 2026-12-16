// A CPU profile of what runs on this thread, under Node or under Bare (bare-inspector, which the build maps
// node:inspector to): started where KURAA_PROFILE names a file, and written there (as a .cpuprofile, which Chrome's
// DevTools and speedscope open) by the function `profiled` returns. Sampled every KURAA_PROFILE_US µs (200).
import { writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';

type Post = (method: string, params: object | null, cb: (e: Error | null, r?: { profile?: unknown }) => void) => void;

/** The profile started, where KURAA_PROFILE is set; resolves to what stops it and writes it (nothing, where not). */
export async function profiled(): Promise<() => Promise<void>> {
  const file = process.env.KURAA_PROFILE;
  if (!file) return async () => {};
  const session = new Session();
  session.connect();
  const post = (method: string, params: object | null = null) =>
    new Promise<{ profile?: unknown } | undefined>((resolve, reject) => (session.post as unknown as Post).call(session, method, params, (e, r) => (e ? reject(e) : resolve(r))));
  await post('Profiler.enable');
  await post('Profiler.setSamplingInterval', { interval: Number(process.env.KURAA_PROFILE_US) || 200 });
  await post('Profiler.start');
  return async () => {
    const r = await post('Profiler.stop');
    writeFileSync(file, JSON.stringify(r!.profile));
    // (Bare's session is destroyed, Node's disconnected.)
    const s = session as unknown as { disconnect?: () => void; destroy?: () => void };
    (s.disconnect ?? s.destroy)?.call(s);
  };
}
