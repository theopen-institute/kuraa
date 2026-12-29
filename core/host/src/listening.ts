// Where a hub listens (1083): one address, let go of as the app around it goes to the background, as its devices are,
// and listened at again as it comes back. A phone's system may take a listening socket from an app it has suspended
// (Apple's TN2277), leaving a server that says it listens and hears no one; one closed first is not there to take, and
// a new one is made each time, whatever became of the last. Those connected already stay: a page that was away a moment
// goes on with the connections it has (0984).
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** How often, and for how long, an address still held is asked for again as the app comes back. */
const AGAIN_EVERY_MS = 50;
const AGAIN_FOR_MS = 2_000;

export class Listening {
  /** The one listening; and every one with someone connected still. */
  private server: Server | null = null;
  private readonly open = new Set<Server>();
  private at: { port: number; host: string } | null = null;
  private ended = false;
  /** Letting go and listening again, one at a time, in the order asked. */
  private turn: Promise<unknown> = Promise.resolve();

  /** `make`: a server that answers as the hub does, not listening yet. */
  constructor(private readonly make: () => Server, private readonly log: (m: string) => void) {}

  /** Listen, for the first time: where (any port, for 0). */
  async begin(port: number, host: string): Promise<AddressInfo> {
    const address = await this.listen(port, host);
    this.at = { port: address.port, host };
    return address;
  }

  /** Listen no more, till again(): a connection made meanwhile is refused; those there stay. */
  letGo(): Promise<void> {
    return this.inTurn(async () => this.stop());
  }

  /** Listen again at the same address, by a server of its own. Whether it does: not where the address is another's by now. */
  again(): Promise<boolean> {
    return this.inTurn(async () => {
      if (!this.at || this.ended) return false;
      this.stop();
      for (const until = Date.now() + AGAIN_FOR_MS; ; ) {
        try {
          await this.listen(this.at.port, this.at.host);
          return true;
        } catch (e) {
          if (this.ended) return false;
          if (Date.now() >= until) {
            this.log(`could not listen again at ${this.at.host}:${this.at.port}: ${(e as Error).message}`);
            return false;
          }
          await new Promise((r) => setTimeout(r, AGAIN_EVERY_MS));
        }
      }
    });
  }

  /** Over: no one listened for, everyone let go of. */
  async close(): Promise<void> {
    this.ended = true;
    await this.turn;
    this.stop();
    await Promise.all([...this.open].map((s) => new Promise<void>((done) => {
      s.once('close', () => done());
      s.closeAllConnections();
    })));
  }

  private inTurn<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.turn.then(fn);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private stop(): void {
    this.server?.close();
    this.server = null;
  }

  private async listen(port: number, host: string): Promise<AddressInfo> {
    const server = this.make();
    await new Promise<void>((done, failed) => {
      server.once('error', failed);
      server.listen(port, host, () => {
        server.off('error', failed);
        done();
      });
    });
    // Its socket gone, or one connection not taken: said, never thrown where nothing catches it.
    server.on('error', (e: Error) => this.log(`listening: ${e.message}`));
    this.open.add(server);
    server.once('close', () => this.open.delete(server));
    this.server = server;
    return server.address() as AddressInfo;
  }
}
