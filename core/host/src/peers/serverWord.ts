// What the workspace's servers say of themselves (0121, 0268, 0293): a server's health, taken from it alone and only
// shown; where its web side is, kept in the repository's settings for when it is not connected; and which servers a
// release would leave behind. Part of a workspace's node (node.ts), which it reaches through ServerWordContext.
import type { Capability } from './policy.js';
import type { Repository } from '../repository.js';
import { serverNameOf, type Identity } from './identity.js';
import type { Hints } from './hints.js';
import { protocolsMeet, type ControlMessage, type PeerLink } from './link.js';

/**
 * A server's word for where its web side is (0268): an origin alone, `https://<domain>[:port]` (or plain HTTP on this
 * computer, for tests), nothing else; null if not one.
 */
export function webOriginOf(x: unknown): string | null {
  if (typeof x !== 'string' || x.length > 300) return null;
  let u: URL;
  try {
    u = new URL(x);
  } catch {
    return null;
  }
  const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  if ((u.protocol !== 'https:' && !local) || u.username || u.password || u.origin !== x) return null;
  return u.origin;
}

/** What the servers' word reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface ServerWordContext {
  git(): Repository;
  readonly identity: Identity;
  hints(): Hints;
  /** Whether a device is out of the workspace (node.ts, isOut). */
  isOut(device: string): boolean;
  /** What a device does by its kind (access.ts, can). */
  can(device: string, cap: Capability): boolean;
  /** Whether a device is a server's (access.ts, isServerDevice). */
  isServerDevice(device: string): boolean;
  /** What is only shown of a device changed (NodeEvents.shown). */
  shown(link: PeerLink): void;
}

/** A log's key, as hex. */
const HEX64 = /^[0-9a-f]{64}$/;

export class ServerWord {
  /** Each server's web side as it last said (0268), by its device: what is kept in the repository's settings, up to date. */
  private readonly serverWeb = new Map<string, string | null>();

  constructor(private readonly ctx: ServerWordContext) {}

  /** A device's health (0121): only a server's word, numbers shown in its view, nothing done by them; and where its web side is (0268). */
  async health(link: PeerLink, m: Extract<ControlMessage, { type: 'health' }>): Promise<void> {
    if (this.ctx.can(link.key, 'exposed')) {
      const web = webOriginOf(m.web);
      link.health = { freeBytes: m.freeBytes ?? null, lastFetch: m.lastFetch ?? null, lowOnSpace: m.lowOnSpace === true, web };
      // How far a sealed workspace's server holds each log of its history (0849): logs by their key alone, as many as a
      // workspace could have devices; none said, from a release before or a server of a workspace not sealed, null.
      link.heldLogs = m.logs ? new Map(Object.entries(m.logs).filter(([k]) => HEX64.test(k)).slice(0, 10_000)) : null;
      // Where the workspace chose sealed refs (0868, step 4): each device's chain of its history, by the device's key.
      link.heldChains = m.chains ? new Map(Object.entries(m.chains).filter(([k, v]) => HEX64.test(k) && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(v)).slice(0, 10_000)) : null;
      this.ctx.shown(link);
      // Where its pages published are (0268), kept for when it is not connected.
      if (web !== this.serverWeb.get(link.key)) {
        this.serverWeb.set(link.key, web);
        const name = `kuraa-server.${link.key}.web`;
        await (web ? this.ctx.git().setSetting(name, web) : this.ctx.git().unsetSetting(name)).catch(() => undefined);
      }
    }
  }

  /** The web sides of the workspace's servers (0268), as each last said: where its pages published are. */
  async serverWebOrigins(): Promise<{ device: string; web: string }[]> {
    const said = await this.ctx.git().settingsMatching('^kuraa-server\\..*\\.web$');
    const out: { device: string; web: string }[] = [];
    for (const [name, value] of said) {
      const device = /^kuraa-server\.([0-9a-f]{64})\.web$/.exec(name)?.[1];
      const web = webOriginOf(value);
      if (device && web && this.ctx.isServerDevice(device)) out.push({ device, web });
    }
    return out.sort((a, b) => (a.web < b.web ? -1 : a.web > b.web ? 1 : 0));
  }

  /**
   * The servers of this workspace that a release speaking `release` would no longer sync with, and that will not follow
   * it on their own (0293): each a server still, as the workspace's records say, that last said it does not update
   * itself, and whose protocols do not meet the release's (0121). A server never heard
   * from since this release is not known, and not listed. Each by the server's name as People says it (0856, 0895), its
   * newest device's: not its remote's, which is the name its device had when this one first met it, and never follows
   * it (0937); and by the server's own key (its signing key), by which Your servers knows it (0953: Update… offered).
   * A device that no longer speaks for its server (speaksForItsServer, 0953) is not listed: replaced, or long silent.
   */
  async serversLeftBehind(release: { protocol: number; min: number }): Promise<{ key: string; server: string | null; name: string; release: string | null }[]> {
    const members = await this.ctx.identity.members();
    const servers = await this.ctx.identity.servers();
    const hints = this.ctx.hints();
    const serverOf = (key: string) => servers.find((v) => v.devices.some((d) => d.key === key)) ?? null;
    const webs = new Map((await this.serverWebOrigins().catch(() => [])).map((w) => [w.device, w.web]));
    // Every server device of the workspace still in it, as last heard here: what a device is weighed against.
    const heard: ServerDeviceHeard[] = members
      .filter((m) => !this.ctx.isOut(m.key) && this.ctx.isServerDevice(m.key))
      .map((m) => ({ key: m.key, server: serverOf(m.key)?.key ?? null, web: webs.get(m.key) ?? null, heard: Math.max(hints.servers[m.key]?.at ?? 0, hints.seen[m.key] ?? 0) }));
    const now = Date.now();
    const out: { key: string; server: string | null; name: string; release: string | null }[] = [];
    for (const [key, s] of Object.entries(hints.servers)) {
      const member = members.find((m) => m.key === key);
      if (!member || this.ctx.isOut(key) || !this.ctx.isServerDevice(key) || s.updatesItself) continue;
      if (protocolsMeet(release, { protocol: s.protocol, min: s.min })) continue;
      const d = heard.find((h) => h.key === key);
      if (d && !speaksForItsServer(d, heard, now)) continue;
      const server = serverOf(key);
      out.push({ key, server: server?.key ?? null, name: (server && serverNameOf(server.devices.map((d) => d.name))) || member.name, release: s.release });
    }
    return out;
  }
}

/** A server's device as last heard here (0953): its key, its server's (signing) key, the web side it said, when (ms). */
export interface ServerDeviceHeard {
  key: string;
  server: string | null;
  web: string | null;
  heard: number;
}

/** A server device not heard from in this long no longer holds an update back (0953). */
export const SERVER_SILENT_MS = 30 * 86_400_000;

/**
 * Whether a server's device still speaks for its server, so that an update leaving it behind is held for it (0953): not
 * where another device of the same server (by the server's key, or the web side both said, for a server set up again
 * with a new key) was heard from since, as its device now (a server runs one release at a time: the one heard last is
 * what it runs); nor where it has not been heard from in 30 days.
 */
export function speaksForItsServer(d: ServerDeviceHeard, all: readonly ServerDeviceHeard[], now: number): boolean {
  if (now - d.heard > SERVER_SILENT_MS) return false;
  const same = (o: ServerDeviceHeard) => (d.server !== null && o.server === d.server) || (d.web !== null && o.web === d.web);
  return !all.some((o) => o.key !== d.key && same(o) && o.heard > d.heard);
}
