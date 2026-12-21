// The servers this person owns or administers (0451), by key, as the hub last said (Your servers): a server of theirs
// on an older Kuraa is theirs to update, from Settings › You › Your servers (0951), so the light says it in yellow with
// that to do; another's is not, and is said in red (0990).
import { shallowRef } from 'vue';

/** Their keys (hex, as the workspace's devices know a server); empty until the hub answers, or where there is none. */
export const serversYouRun = shallowRef<ReadonlySet<string>>(new Set());

/** Asked of the hub again (as a workspace is opened, and as the app starts); kept as it was where it does not answer. */
export async function loadServersYouRun(hub: { servers: { yourServers(): Promise<{ key: string; role: 'owner' | 'admin' | null }[] | null> } } | null | undefined): Promise<void> {
  if (!hub) return;
  const yours = await hub.servers.yourServers().catch(() => null);
  if (!yours) return;
  const keys = new Set(yours.filter((s) => s.role).map((s) => s.key));
  if (keys.size !== serversYouRun.value.size || [...keys].some((k) => !serversYouRun.value.has(k))) serversYouRun.value = keys;
}
