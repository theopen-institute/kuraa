// The sim's networks (decision 0921): Linux network namespaces joined by virtual cables, as the internet, routers and
// the computers behind them. Run as root in the sim's container (netsim.mjs), never on a computer of one's own.
//
// The internet is one flat segment, 11.0.0.0/16: an address range no device takes for private or reserved (hyperdht
// drops TEST-NET and other bogon addresses, bogon's isReserved), and the namespaces reach nothing outside the sim.
// A router has its WAN side there (or on a carrier's network, for double NAT) and a LAN bridge for its computers.
import { execFileSync } from 'node:child_process';

/** How a router treats what passes it, as the kinds of network devices meet. */
export type Nat =
  /** A home router: Linux's masquerade keeps a computer's port where it can, so the port seen outside is the same
   * whomever it sends to (hyperdht: consistent); only replies come back in. */
  | 'home'
  /** A phone hotspot, campus or carrier network: a new random port outside for each connection (hyperdht: randomized). */
  | 'random'
  /** An office network: no UDP out at all (so no DHT), TCP alone. */
  | 'no-udp';

/** What a cable does to what goes along it, each way (tc netem). */
export interface Shape {
  delayMs?: number;
  jitterMs?: number;
  lossPct?: number;
  rateKbit?: number;
}

export const INTERNET = '11.0.0.0/16';

function sh(cmd: string, args: string[], input?: string): string {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    const err = e as { stderr?: string; message: string };
    throw new Error(`${cmd} ${args.join(' ')}: ${err.stderr?.trim() || err.message}`, { cause: e });
  }
}
const ip = (...args: string[]) => sh('ip', args);
const inNs = (ns: string, cmd: string, ...args: string[]) => sh('ip', ['netns', 'exec', ns, cmd, ...args]);

export interface Router {
  name: string;
  ns: string;
  /** Its address on the network above it. */
  wan: string;
  /** Its LAN's first three octets (its own address is .1). */
  lan: string;
  nat: Nat;
  next: number;
  /** The router above it, for double NAT. */
  upstream?: Router;
}

export interface Machine {
  name: string;
  ns: string;
  /** Its address (on the internet for a public one, on its router's LAN otherwise). */
  address: string;
  router?: Router;
  /** Its cable's end at its router's bridge, for its line to be shaped or its cable moved. */
  bridgeEnd?: string;
}

/** One sim's networks: made by its calls, gone by destroy(). Names are prefixed so a sim left behind is found. */
export class Net {
  private readonly made: string[] = [];
  private cables = 0;
  readonly inet: string;

  constructor(readonly prefix = 'ns') {
    this.inet = this.ns('inet');
    inNs(this.inet, 'ip', 'link', 'add', 'br0', 'type', 'bridge');
    inNs(this.inet, 'ip', 'link', 'set', 'br0', 'up');
  }

  /** Remove every sim namespace left by an earlier run that did not end (a crash, a Ctrl+C). */
  static clearLeftovers(prefix = 'ns'): void {
    for (const line of ip('netns', 'list').split('\n')) {
      const name = line.split(' ')[0];
      if (name?.startsWith(`${prefix}-`)) ip('netns', 'delete', name);
    }
  }

  private ns(name: string): string {
    const ns = `${this.prefix}-${name}`;
    ip('netns', 'add', ns);
    this.made.push(ns);
    inNs(ns, 'ip', 'link', 'set', 'lo', 'up');
    return ns;
  }

  /** A cable from `ns` (its end named `as`) to a bridge in `bridgeNs`; returns the bridge end's name. */
  private cable(ns: string, as: string, bridgeNs: string, bridge: string): string {
    const n = this.cables++;
    const a = `c${n}a`;
    const b = `c${n}b`;
    ip('link', 'add', a, 'type', 'veth', 'peer', 'name', b);
    ip('link', 'set', a, 'netns', ns);
    ip('link', 'set', b, 'netns', bridgeNs);
    inNs(ns, 'ip', 'link', 'set', a, 'name', as);
    inNs(ns, 'ip', 'link', 'set', as, 'up');
    inNs(bridgeNs, 'ip', 'link', 'set', b, 'master', bridge);
    inNs(bridgeNs, 'ip', 'link', 'set', b, 'up');
    return b;
  }

  /** A computer with a public address (a DHT node, a server): `addresses` on the internet, the first its own. */
  publicMachine(name: string, addresses: string[]): Machine {
    const ns = this.ns(name);
    this.cable(ns, 'eth0', this.inet, 'br0');
    for (const a of addresses) inNs(ns, 'ip', 'addr', 'add', `${a}/16`, 'dev', 'eth0');
    return { name, ns, address: addresses[0]! };
  }

  /**
   * A router: WAN at `wan` on the internet, or on `upstream`'s LAN (a carrier's NAT above a home's: double NAT); its
   * LAN `lan`.0/24, itself at .1.
   */
  router(name: string, nat: Nat, wan: string, lan: string, upstream?: Router): Router {
    const ns = this.ns(name);
    if (upstream) {
      this.cable(ns, 'wan', upstream.ns, 'lan');
      inNs(ns, 'ip', 'addr', 'add', `${wan}/24`, 'dev', 'wan');
      inNs(ns, 'ip', 'route', 'add', 'default', 'via', `${upstream.lan}.1`);
    } else {
      this.cable(ns, 'wan', this.inet, 'br0');
      inNs(ns, 'ip', 'addr', 'add', `${wan}/16`, 'dev', 'wan');
    }
    inNs(ns, 'ip', 'link', 'add', 'lan', 'type', 'bridge');
    inNs(ns, 'ip', 'addr', 'add', `${lan}.1/24`, 'dev', 'lan');
    inNs(ns, 'ip', 'link', 'set', 'lan', 'up');
    inNs(ns, 'sysctl', '-q', '-w', 'net.ipv4.ip_forward=1');
    // A router forgets an idle UDP mapping: 30 s, as many do (Linux's own default is the same for one-way traffic).
    inNs(ns, 'sysctl', '-q', '-w', 'net.netfilter.nf_conntrack_udp_timeout=30');
    sh('ip', ['netns', 'exec', ns, 'nft', '-f', '-'], rules(nat));
    return { name, ns, wan, lan, nat, next: 10, upstream };
  }

  /** A computer behind `router`, the next address on its LAN, its route out through it. */
  behind(name: string, router: Router, shape?: Shape): Machine {
    const ns = this.ns(name);
    const bridgeEnd = this.cable(ns, 'eth0', router.ns, 'lan');
    const address = `${router.lan}.${router.next++}`;
    inNs(ns, 'ip', 'addr', 'add', `${address}/24`, 'dev', 'eth0');
    inNs(ns, 'ip', 'route', 'add', 'default', 'via', `${router.lan}.1`);
    if (shape) {
      // Each way: out of the computer, and out of the router towards it.
      netem(ns, 'eth0', shape);
      netem(router.ns, bridgeEnd, shape);
    }
    return { name, ns, address, router, bridgeEnd };
  }

  /** `m`'s cable pulled out, or put back in (its address and its way out as they were). */
  plug(m: Machine, on: boolean): void {
    inNs(m.ns, 'ip', 'link', 'set', 'eth0', on ? 'up' : 'down');
    // The way out goes with the link: made again as it comes back.
    if (on && m.router) inNs(m.ns, 'ip', 'route', 'replace', 'default', 'via', `${m.router.lan}.1`);
  }

  /** `m`'s own line made poor, out of it, or as it was (null). */
  shape(m: Machine, s: Shape | null): void {
    try {
      inNs(m.ns, 'tc', 'qdisc', 'del', 'dev', 'eth0', 'root');
    } catch {
      // As it came.
    }
    if (s) netem(m.ns, 'eth0', s);
  }

  /** `m` gone from the sim: its programs stopped before. */
  unplugForGood(m: Machine): void {
    ip('netns', 'delete', m.ns);
    this.made.splice(this.made.indexOf(m.ns), 1);
  }

  /** `m` carried to another network (Wi-Fi to a hotspot): its cable gone, one from `router` in its place, a new address. */
  move(m: Machine, router: Router, shape?: Shape): void {
    inNs(m.ns, 'ip', 'link', 'del', 'eth0');
    m.bridgeEnd = this.cable(m.ns, 'eth0', router.ns, 'lan');
    m.router = router;
    m.address = `${router.lan}.${router.next++}`;
    inNs(m.ns, 'ip', 'addr', 'add', `${m.address}/24`, 'dev', 'eth0');
    inNs(m.ns, 'ip', 'route', 'add', 'default', 'via', `${router.lan}.1`);
    if (shape) {
      netem(m.ns, 'eth0', shape);
      netem(router.ns, m.bridgeEnd, shape);
    }
  }

  /** Where `m` is seen from the internet: its own address if public, else its outermost router's. */
  static publicAddressOf(m: Machine): string {
    let r = m.router;
    if (!r) return m.address;
    while (r.upstream) r = r.upstream;
    return r.wan;
  }

  /** Every namespace made, removed (the processes in them must be stopped first). */
  destroy(): void {
    for (const ns of this.made.reverse()) {
      try {
        ip('netns', 'delete', ns);
      } catch {
        // Gone already.
      }
    }
    this.made.length = 0;
  }
}

function netem(ns: string, dev: string, s: Shape): void {
  const args = ['qdisc', 'add', 'dev', dev, 'root', 'netem'];
  if (s.delayMs) args.push('delay', `${s.delayMs}ms`, ...(s.jitterMs ? [`${s.jitterMs}ms`] : []));
  if (s.lossPct) args.push('loss', `${s.lossPct}%`);
  if (s.rateKbit) args.push('rate', `${s.rateKbit}kbit`);
  inNs(ns, 'tc', ...args);
}

/** A router's nftables rules: NAT out of the WAN, nothing in but replies, and nothing unasked to the router itself. */
export function rules(nat: Nat): string {
  return `
table ip nat {
  chain post {
    type nat hook postrouting priority 100;
    oifname "wan" masquerade${nat === 'random' ? ' fully-random' : ''}
  }
}
table inet filter {
  chain forward {
    type filter hook forward priority 0; policy drop;
    ct state established,related accept
${nat === 'no-udp' ? '    iifname "lan" meta l4proto udp drop\n' : ''}    iifname "lan" accept
  }
  chain input {
    type filter hook input priority 0; policy accept;
    iifname "wan" ct state new drop
  }
}
`;
}
