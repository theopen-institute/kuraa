// The ways devices reach this one (0249's Transport, built by 0360): the DHT and Hyperswarm's connections through it,
// and TCP with the local network. Each is started with the device, let go of while the app is away (a phone in the
// background: 0291, 0327), started again as it comes back, and closed with the device. What rides on them (relayed
// connections, tunnels, links) is the node's: links are closed before a transport is let go of. The handshake,
// admission and every limit stay the node's too; a transport only carries connections to it.
import { joinLan, type LanMember } from './lan.js';
import { listenTcp, type TcpHandler } from './tcp.js';

export interface Transport {
  /** For the log. */
  readonly name: string;
  /** The app going to the background: what it holds open let go of (a phone's system may take its sockets meanwhile). */
  suspend(): Promise<void>;
  /** Back from the background: open again as it was. */
  resume(): Promise<void>;
  /** The device closing: nothing of it left. */
  close(): Promise<void>;
}

/**
 * Taking connections over TCP (tcp.ts) on the process's listener, and saying where on the local network (lan.ts):
 * for devices on the same network, and for a server's --peer-port.
 */
export class LocalTransport implements Transport {
  readonly name = 'TCP and the local network';
  /** The listener's share for this device: its port, and how to stop. */
  tcp: { port: number; stop(): void } | null = null;
  /** The local network, once joined: how this device says where it is. */
  lan: { say(ask: boolean): void; leave(): void } | null = null;
  /** Goes up as it is let go of or closed: a start under way that finds it changed stops what it took. */
  private era = 0;
  private closed = false;
  /** Started once: only then is it started again on coming back. */
  private wanted = false;
  /** A start under way: asked again meanwhile, the same one. */
  private starting: Promise<void> | null = null;

  constructor(private o: {
    /** This device's key, hex. */
    key: string;
    /** The port asked for (a server's --peer-port), else any free one. */
    port?: number;
    /** Whether to join the local network (else TCP alone, for a server's port). */
    lan: boolean;
    accept: TcpHandler;
    /** Told as this device begins to take connections over TCP, and as it stops (connections.ts, taking). */
    taking?: (on: boolean) => void;
    keys: LanMember['keys'];
    found: LanMember['found'];
    log: (m: string) => void;
  }) {}

  start(): Promise<void> {
    this.wanted = true;
    this.starting ??= this.open().finally(() => (this.starting = null));
    return this.starting;
  }

  private async open(): Promise<void> {
    const era = this.era;
    const gone = () => this.closed || era !== this.era;
    const tcp = await listenTcp(this.o.key, this.o.port, this.o.accept, this.o.log);
    // Closed or let go of meanwhile (0071: nothing of a device outlives its closing): stopped here, the port let go of
    // once no workspace takes it (tcp.ts), and the local network not joined.
    if (tcp && gone()) return tcp.stop();
    this.tcp = tcp;
    if (tcp) this.o.taking?.(true);
    if (!tcp || !this.o.lan) return;
    const port = tcp.port;
    const lan = await joinLan({ key: this.o.key, port: () => port, keys: this.o.keys, found: this.o.found }, this.o.log);
    if (gone()) return lan.leave();
    this.lan = lan;
    lan.say(true);
  }

  private stop(): void {
    this.era++;
    this.lan?.leave();
    this.lan = null;
    if (this.tcp) this.o.taking?.(false);
    this.tcp?.stop();
    this.tcp = null;
  }

  async suspend(): Promise<void> {
    this.stop();
  }

  /** Listening again (on another port, if it was any free one) and saying so on the local network. */
  async resume(): Promise<void> {
    // A start from before it was let go of ends with nothing taken: waited for, so this one is not it.
    await this.starting?.catch(() => {});
    if (!this.wanted || this.closed || this.tcp) return;
    await this.start();
  }

  async close(): Promise<void> {
    this.closed = true;
    this.stop();
  }
}
