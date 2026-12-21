// `kuraa.server` (1001): a feature's part for a server, made once in a server's own process as it starts where whoever
// runs it has the feature on, and closed as it stops; the context it is given, which holds nothing of a workspace or a
// person. The host gives it only to a feature whose manifest names the point and says `"scope": "server"`; a person's
// server device, and every other host, makes none.
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import type { Round, RoundOptions } from './host.js';

/**
 * What a feature's server part is given (1001 §1): its folder, its log, the network as its manifest says, its options,
 * clocks, and where the server is. Nothing of a workspace, no person's keys and no one's copy.
 *
 * Its part's own, until the part has closed (its `close()` has returned, or is no longer waited for; or it could not
 * open): then what would change something or reach beyond the part refuses (throws, or rejects, "closed: no more work
 * is taken"), as a workspace part's context does (1000 K5).
 * @since kuraa.server 1.0
 */
export interface ServerContext {
  /**
   * Its feature's id.
   * @since kuraa.server 1.0
   */
  readonly id: string;
  /**
   * Said in the server's log, after its feature's id.
   * @since kuraa.server 1.0
   */
  log(message: string): void;
  /**
   * Its own folder under the server's data (`components/<its id>/`), made as the part opens, readable by whoever runs
   * the server alone: what it keeps, as files of its own. Never synced, and kept while the component is taken out.
   * @since kuraa.server 1.0
   */
  readonly kept: string;
  /**
   * Its options as whoever runs the server set them (1001 §4): none until a manifest may declare them.
   * @since kuraa.server 1.0
   */
  options(): FeatureSettings;
  /**
   * A round on a clock, kept by the server, as a workspace part's `every` is: never two at once, a round that throws
   * logged, stopped as the part closes or by its `stop()`. A server spends what it has: rounds keep their pace.
   * @since kuraa.server 1.0
   */
  every(o: RoundOptions): Round;
  /**
   * The network, as a workspace part's `fetch` is (0417 §9): to a host its manifest's `hosts` names, over https (or http
   * to this computer), only with `network` in its manifest's `may`. Rejects, saying why, otherwise.
   * @may network
   * @since kuraa.server 1.0
   */
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
  /**
   * Where the server's web side is, as a browser sees it (`https://docs.example.org`); null where it has none.
   * @since kuraa.server 1.0
   */
  readonly address: string | null;
}

/**
 * A feature's server part, as made (1001 §1).
 * @since kuraa.server 1.0
 */
export interface ServerPart {
  /**
   * Called as the server stops, or the part is let go of: waited for no longer than the host waits for any part's.
   * @since kuraa.server 1.0
   */
  close?(): void | Promise<void>;
}
