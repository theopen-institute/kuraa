// What a manifest says of a component of Kuraa's own, read as the groups the programs pass are made of (0841).
import { manifests } from '../made/manifests.js';

/** The part of a component's manifest (its package.json's `kuraa`) these are read from. */
export interface OwnManifest {
  readonly id: string;
  readonly host?: string;
  readonly page?: string;
  readonly runtimes?: readonly string[];
  readonly requires?: { readonly [point: string]: string };
  readonly provides?: { readonly [point: string]: string };
  /**
   * The component of Kuraa's own it comes right after, by its id (order.ts), where it is given with the others (1000
   * M5). Kuraa's own word, as `broker` is: of a component from elsewhere neither is read.
   */
  readonly after?: string;
  /**
   * That it is a broker (0427): what contributes to a point it provides is a provider, which a program passes as it
   * passes providers (a server only some, a phone those that run there), not among the standard components.
   */
  readonly broker?: boolean;
  /** Where it is switched on (0417 §10): a server's (1001) runs in a server's own process alone. */
  readonly scope?: string;
  /** Its package's version, beside the manifest (0944 §4): the one the program carries. */
  readonly version?: string;
}

/** What a component provides to, where it is a provider (0427): the core's broker of what runs code, its block renderers, or a broker's id. */
export type ProviderKind = string;

/** The brokers' points, each with its broker's id, as their manifests say (`broker`, `provides`). */
const BROKERED: ReadonlyMap<string, string> = new Map(
  manifests.flatMap(({ manifest: m }) => (m.broker ? Object.keys(m.provides ?? {}).map((point): [string, string] => [point, m.id]) : [])),
);

/**
 * Which broker a component provides to, if it does, by the broker's point its manifest requires: the core's own, `code`
 * (`kuraa.run.*`) and `block` (`kuraa.block`), or the id of the component that is it (`devices`).
 */
export function providerOf(m: OwnManifest): ProviderKind | null {
  const points = Object.keys(m.requires ?? {});
  if (points.some((p) => p.startsWith('kuraa.run.'))) return 'code';
  if (points.includes('kuraa.block')) return 'block';
  for (const p of points) if (BROKERED.has(p) && BROKERED.get(p) !== m.id) return BROKERED.get(p)!;
  return null;
}

/** Whether it is a format: it requires the format contract (kuraa.format, 0428), as every format does and nothing else. */
export const isFormatManifest = (m: OwnManifest): boolean => 'kuraa.format' in (m.requires ?? {});

/** Whether its host half runs under a runtime. */
export const runsOn = (m: OwnManifest, runtime: 'node' | 'bare'): boolean => !!m.host && (m.runtimes ?? []).includes(runtime);
