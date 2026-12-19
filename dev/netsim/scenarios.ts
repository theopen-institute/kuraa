// The sim's scenarios (decision 0921): who invites and who joins, behind which networks, and what the design says
// should happen. A scenario's `expect` is the design's promise (0050, 0850), not what was seen once: one that fails
// what it promises is a finding, and a promise the design does not make (`fails`, with why) says so.
import type { Machine, Net, Router } from './net.js';

export interface Pair {
  /** The device that invites, running its host. */
  owner: Machine;
  /** The device that joins by the link. */
  joiner: Machine;
  /** The workspace's server, joined before the link is made, so the link names it (0850); with a public address. */
  server?: Machine;
}

/** The server's address on the sim's internet. */
export const SERVER = '11.0.0.20';

export interface Scenario {
  name: string;
  /** What it stands for, in a line. */
  about: string;
  build(net: Net): Pair;
  /** The owner's host stopped once the link is made: the joiner is let in by the server alone (0112). */
  ownerOffline?: boolean;
  /** How long after the link is made the join starts, as a link is opened later (routers forget quiet mappings in 30 s). */
  joinAfterS?: number;
  /** The workspace's size: files of random bytes (git cannot compress them) making it about this many MB. */
  workspaceMB?: number;
  /** What the design promises: a join within `withinS`, or none (and why not), the person told what `says` matches. */
  expect: { joins: true; withinS: number } | { joins: false; why: string; says?: RegExp };
}

/** Routers' WAN addresses on the sim's internet, and their LANs, numbered as they are made. */
let routers = 0;
function home(net: Net, name: string, nat: Router['nat'] = 'home', upstream?: Router): Router {
  const n = ++routers;
  const wan = upstream ? `${upstream.lan}.${upstream.next++}` : `11.0.1.${n}`;
  return net.router(name, nat, wan, `192.168.${n}`, upstream);
}

export const scenarios: Scenario[] = [
  {
    name: 'same-lan',
    about: 'Both behind one home router (a household, an office floor)',
    build(net) {
      const r = home(net, 'r-home', 'home');
      return { owner: net.behind('owner', r), joiner: net.behind('joiner', r) };
    },
    expect: { joins: true, withinS: 30 },
  },
  {
    name: 'two-homes',
    about: 'Each behind a home router of their own',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'home')), joiner: net.behind('joiner', home(net, 'r-b', 'home')) };
    },
    expect: { joins: true, withinS: 45 },
  },
  {
    name: 'home-to-hotspot',
    about: 'The owner at home; the joiner on a phone hotspot (a port of its own for each connection)',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'home')), joiner: net.behind('joiner', home(net, 'r-b', 'random')) };
    },
    expect: { joins: true, withinS: 90 },
  },
  {
    name: 'hotspot-to-home',
    about: 'The owner on a phone hotspot; the joiner at home',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'random')), joiner: net.behind('joiner', home(net, 'r-b', 'home')) };
    },
    expect: { joins: true, withinS: 90 },
  },
  {
    name: 'two-hotspots',
    about: 'Both on phone hotspots, with no server: no direct connection can be made',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'random')), joiner: net.behind('joiner', home(net, 'r-b', 'random')) };
    },
    expect: { joins: false, why: 'two randomizing networks need a relay, and a joining device has none but a server\'s (0050, 0850)', says: /a device of the workspace was found, but this network and theirs/ },
  },
  {
    name: 'owner-offline',
    about: 'The owner\'s computer off once the link is sent, and no server: no one to let the joiner in',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'home')), joiner: net.behind('joiner', home(net, 'r-b', 'home')) };
    },
    ownerOffline: true,
    expect: { joins: false, why: 'only a device of the workspace, or its server, lets someone in (0112)', says: /no device of the workspace was online/ },
  },
  {
    name: 'carrier-nat',
    about: 'The joiner behind a home router behind a carrier\'s NAT (double NAT, 100.64/10)',
    build(net) {
      const carrier = net.router('r-carrier', 'home', `11.0.1.${++routers}`, '100.64.1');
      return { owner: net.behind('owner', home(net, 'r-a', 'home')), joiner: net.behind('joiner', home(net, 'r-b', 'home', carrier)) };
    },
    expect: { joins: true, withinS: 60 },
  },
  {
    name: 'slow-lossy',
    about: 'Two homes, the joiner on a poor line: 300 ms each way, 3% lost, 1 Mbit/s',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'home')),
        joiner: net.behind('joiner', home(net, 'r-b', 'home'), { delayMs: 300, jitterMs: 50, lossPct: 3, rateKbit: 1000 }),
      };
    },
    expect: { joins: true, withinS: 90 },
  },
  {
    name: 'two-hotspots-server',
    about: 'Both on phone hotspots, the workspace with a server: through the server\'s relay (0850, the owner\'s 16 December)',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'random')),
        joiner: net.behind('joiner', home(net, 'r-b', 'random')),
        server: net.publicMachine('server', [SERVER]),
      };
    },
    expect: { joins: true, withinS: 60 },
  },
  {
    name: 'no-udp-server',
    about: 'The joiner on an office network letting no UDP out; the workspace with a server, reached over TCP (0053)',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'home')),
        joiner: net.behind('joiner', home(net, 'r-b', 'no-udp')),
        server: net.publicMachine('server', [SERVER]),
      };
    },
    expect: { joins: true, withinS: 60 },
  },
  {
    name: 'owner-offline-server',
    about: 'The owner\'s computer off once the link is sent; the server lets the joiner in (0112)',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'home')),
        joiner: net.behind('joiner', home(net, 'r-b', 'home')),
        server: net.publicMachine('server', [SERVER]),
      };
    },
    ownerOffline: true,
    expect: { joins: true, withinS: 60 },
  },
  {
    name: 'two-homes-later',
    about: 'Two homes, the link opened six minutes after it was made, the owner\'s host quiet meanwhile',
    build(net) {
      return { owner: net.behind('owner', home(net, 'r-a', 'home')), joiner: net.behind('joiner', home(net, 'r-b', 'home')) };
    },
    joinAfterS: 360,
    expect: { joins: true, withinS: 45 },
  },
  {
    name: 'two-hotspots-server-later',
    about: 'Both on phone hotspots with a server, the link opened six minutes after it was made',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'random')),
        joiner: net.behind('joiner', home(net, 'r-b', 'random')),
        server: net.publicMachine('server', [SERVER]),
      };
    },
    joinAfterS: 360,
    expect: { joins: true, withinS: 60 },
  },
  {
    name: 'big-through-relay',
    about: 'A 30 MB workspace, both on phone hotspots with a server, the joiner on a 2 Mbit/s line: copied through the relay',
    build(net) {
      return {
        owner: net.behind('owner', home(net, 'r-a', 'random')),
        joiner: net.behind('joiner', home(net, 'r-b', 'random'), { delayMs: 80, rateKbit: 2000 }),
        server: net.publicMachine('server', [SERVER]),
      };
    },
    workspaceMB: 30,
    // 30 MB at 2 Mbit/s is two minutes on the wire.
    expect: { joins: true, withinS: 300 },
  },
];

/** Routers are numbered afresh for each scenario, so its addresses are the same each run. */
export function resetNumbering(): void {
  routers = 0;
}
