// `kuraa.host.person` (0298 step 1, 0434 §5): a feature's part for its person, not a workspace's, and the context it is
// given; the host gives it only to a feature whose manifest names the point.
import type { ShownType } from '@kuraa-writer/kernel';
import type { Contributed, Contribution, ContributionPoint, FeatureSettings, Offer } from '@kuraa-writer/feature-kit';
import type { BaseContext, PartRoute } from './host.js';

/**
 * What a feature's person part is given (0298, step 1): the base, what the person's formats read, and its points' contributions.
 * @since kuraa.host.person 1.0
 */
export interface PersonContext extends BaseContext {
  /**
   * The shown type a file of that name is (`ShownType`: what a format reads of it, as a PDF's `glyphs`); undefined where none here is.
   * @since kuraa.host.person 1.0
   */
  shownType(name: string): ShownType | undefined;
  /**
   * Its settings for the person (0205, part 4: what its page part has from `ctx.you`), as their settings keep them, on
   * every computer of theirs where the hub keeps their settings; none where it keeps none.
   * @since kuraa.host.person 1.0
   */
  settings(): FeatureSettings;
  /**
   * Told when its settings for the person change, here or on another computer of theirs. Returns how to stop.
   * @since kuraa.host.person 1.0
   */
  onSettings(fn: (settings: FeatureSettings) => void | Promise<void>): () => void;
  /**
   * What the features in use for the person contribute to one of its own points (0427 §2: a broker's providers), in
   * the order components are listed: each feature's own (`HostFeature.contributes`) and its person part's
   * (`PersonPart.contributes`), never a workspace part's; each function guarded, as a workspace part's are. A feature is
   * in use for the person where it is loaded here and so are the features it requires (0403 step 3b: a provider is off
   * while its broker is). Throws if its manifest does not provide the point (`provides`).
   * @since kuraa.host.person 1.0
   */
  contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
  /**
   * Be told when what is contributed to its points may have changed: once every person part has started (one made
   * before another has none of that one's yet). Returns how to stop.
   * @since kuraa.host.person 1.0
   */
  onContributions(fn: () => void): () => void;
}

/**
 * What a feature is given to take back what it gave, once it is off for its person (`HostFeature.offForPerson`): what
 * its part keeps, the log, and of the services the device's `platform.searchIndex` alone, which gives nothing more and
 * only takes out (`remove`, `forget`, `clear`: its person's); any other is null.
 * @since kuraa.host.person 1.1
 */
export type PersonOffContext = Pick<PersonContext, 'id' | 'log' | 'kept' | 'service'>;

/**
 * A feature's person part, as made (0298, step 1).
 * @since kuraa.host.person 1.0
 */
export interface PersonPart {
  /**
   * Its routes, served at `/api/features/<id>/<route>` on every host that manages its person. A workspace part's route
   * that could be the same path, on the same method, is refused.
   * @since kuraa.host.person 1.0
   */
  routes?: PartRoute[];
  /**
   * Services it provides for the person (0427 §2: a broker's one service), each by a name under its feature's id
   * (`references.libraries`) that its manifest provides (0403): what any part of a feature whose manifest names it has
   * from `ctx.service(name)`, its own feature's workspace part among them, while the part runs. A name not under its id
   * is logged and left out. Given as offers (0468), `[offer(REFERENCE_LIBRARIES, libraries)]`; a map of names, as
   * before 0468, is taken until host-kit's next planned major (0434 §2).
   * @since kuraa.host.person 1.0
   */
  services?: readonly Offer[] | { [name: string]: object };
  /**
   * What it brings to points, made for the person (0427 §2: a provider's contribution to its broker's point), sharing
   * what the part holds (its credential, its cache): read by the features providing those points (`ctx.contributions`),
   * from their person parts and their workspace parts alike. Its manifest names each point it contributes to (`uses`
   * or `requires`, 0403), or it is not asked.
   * @since kuraa.host.person 1.0
   */
  contributes?: Contribution[];
  close?(): void | Promise<void>;
}
