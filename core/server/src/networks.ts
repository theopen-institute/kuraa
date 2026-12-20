// What the web side counts a request's address by, and the tables it keeps by them (0969, S-3): so that what one network
// does to a table shared by everyone (filling it, pushing others out of it) costs that network, not everyone else.
//
// An IPv4 address is counted by itself: many people may be behind one, and an attacker has few. An IPv6 one by its /64
// (what one network, often one device, is given whole: 0497) and by its /48 too, which a free tunnel broker gives anyone
// (65,536 /64s): a limit by /64 alone is no limit to whoever has a /48.
import ipaddr from 'ipaddr.js';

/** The networks an address is counted in: its site (an IPv4 address, or an IPv6 /48), and within it its /64 (IPv6 only). */
export function networksOf(address: string): { site: string; each: string | null } {
  if (!ipaddr.IPv6.isValid(address) || ipaddr.IPv4.isValid(address)) return { site: address, each: null };
  const v6 = ipaddr.IPv6.parse(address);
  if (v6.isIPv4MappedAddress()) return { site: v6.toIPv4Address().toString(), each: null };
  const net = (bits: number) => `${ipaddr.IPv6.networkAddressFromCIDR(`${v6.toString()}/${bits}`).toString()}/${bits}`;
  return { site: net(48), each: net(64) };
}

/**
 * The most sites (IPv4 addresses, IPv6 /48s) counted at once in one pace's window. Each costs a few hundred bytes at
 * most; filling it takes as many networks in one window as it holds, beyond what anyone but a botnet has. Full, one not
 * counted yet is refused (0702, low): never one network's count let go of for another's, which would undo the limits.
 */
const SITES_MOST = 50_000;

/** A limit: over `per` ms, at most `each` from one IPv4 address or IPv6 /64, and `site` from one IPv6 /48. */
export interface Pace {
  per: number;
  each: number;
  site: number;
}

/** Requests counted by network over a sliding window (Pace): one entry for each site, its /64s within it. */
export class Paced {
  private readonly sites = new Map<string, { times: number[]; each: Map<string, number[]> }>();

  constructor(private readonly pace: Pace, private readonly most = SITES_MOST) {}

  /** Whether one more request from `address` is too many now; counted where it is not. */
  tooOften(address: string, now = Date.now()): boolean {
    const { site, each } = networksOf(address);
    const recent = (ts: readonly number[]) => ts.filter((t) => now - t < this.pace.per);
    let s = this.sites.get(site);
    if (s) s.times = recent(s.times);
    // An IPv4 address is one network: its own limit. An IPv6 /48 has its own, and each /64 in it the address's.
    if (s && s.times.length >= (each ? this.pace.site : this.pace.each)) return true;
    const mine = each && s ? recent(s.each.get(each) ?? []) : [];
    if (mine.length >= this.pace.each) return true;
    if (!s) {
      if (this.sites.size >= this.most) this.forget(now);
      if (this.sites.size >= this.most) return true;
      s = { times: [], each: new Map() };
      this.sites.set(site, s);
    }
    s.times.push(now);
    if (each) {
      s.each.set(each, [...mine, now]);
      // Its /64s no more than its own count holds: those counted no more this window let go of.
      if (s.each.size > this.pace.site) for (const [k, ts] of s.each) if (!ts.some((t) => now - t < this.pace.per)) s.each.delete(k);
    }
    return false;
  }

  /** Whether anything from `address`'s site was counted this window. */
  counted(address: string, now = Date.now()): boolean {
    return !!this.sites.get(networksOf(address).site)?.times.some((t) => now - t < this.pace.per);
  }

  /** Those counted no more this window let go of. */
  forget(now = Date.now()): void {
    for (const [k, s] of this.sites) if (!s.times.some((t) => now - t < this.pace.per)) this.sites.delete(k);
  }
}

/**
 * Values kept a while from a network each (an app's ask, a passkey's question), at most `most` in all and `eachMost`
 * from one site: past either, the oldest of that site's own let go of first, else the oldest of the site holding the most.
 * A flood from a few networks pushes out its own, never a question someone elsewhere is about to answer.
 */
export class HeldByNetwork<V> {
  private readonly all = new Map<string, { v: V; site: string }>();
  private readonly sites = new Map<string, Set<string>>();

  constructor(private readonly o: { most: number; eachMost: number; letGo?: (v: V) => void }) {}

  get size(): number {
    return this.all.size;
  }

  get(k: string): V | undefined {
    return this.all.get(k)?.v;
  }

  /** `v` kept as `k`, from `address`. */
  set(k: string, v: V, address: string): void {
    this.delete(k);
    const site = networksOf(address).site;
    const mine = this.sites.get(site);
    if (mine && mine.size >= this.o.eachMost) this.drop(mine.values().next().value as string);
    if (this.all.size >= this.o.most) {
      let most: Set<string> | null = null;
      for (const s of this.sites.values()) if (!most || s.size > most.size) most = s;
      if (most) this.drop(most.values().next().value as string);
    }
    this.all.set(k, { v, site });
    let set = this.sites.get(site);
    if (!set) this.sites.set(site, (set = new Set()));
    set.add(k);
  }

  /** Taken away (used, or run out): whether it was there. */
  delete(k: string): boolean {
    const e = this.all.get(k);
    if (!e) return false;
    this.all.delete(k);
    const set = this.sites.get(e.site);
    set?.delete(k);
    if (set && !set.size) this.sites.delete(e.site);
    return true;
  }

  /** Let go of to make room: told to `letGo`, which wipes what it held. */
  private drop(k: string): void {
    const e = this.all.get(k);
    if (!e) return;
    this.delete(k);
    this.o.letGo?.(e.v);
  }

  *[Symbol.iterator](): IterableIterator<[string, V]> {
    for (const [k, e] of this.all) yield [k, e.v];
  }
}
