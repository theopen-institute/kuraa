// What a manifest says of a component of Kuraa's own, read as the groups the programs pass are made of (0841).

/** The part of a component's manifest (its package.json's `kuraa`) these are read from. */
export interface OwnManifest {
  readonly id: string;
  readonly host?: string;
  readonly page?: string;
  readonly runtimes?: readonly string[];
  readonly requires?: { readonly [point: string]: string };
  /** Where it is switched on (0417 §10): a server's (1001) runs in a server's own process alone. */
  readonly scope?: string;
  /** Its package's version, beside the manifest (0944 §4): the one the program carries. */
  readonly version?: string;
}

/** A provider to one of the brokers (0427), by the point it contributes to. */
export type ProviderKind = 'code' | 'device-kind' | 'site-kind' | 'reference-source' | 'voice' | 'block';

/** Which broker a component provides to, if it does: by the broker's point its manifest requires. */
export function providerOf(m: OwnManifest): ProviderKind | null {
  const points = Object.keys(m.requires ?? {});
  if (points.some((p) => p.startsWith('kuraa.run.'))) return 'code';
  if (points.includes('devices.kinds')) return 'device-kind';
  if (points.includes('sites.kinds')) return 'site-kind';
  if (points.includes('references.sources')) return 'reference-source';
  if (points.includes('read-aloud.voices')) return 'voice';
  if (points.includes('kuraa.block')) return 'block';
  return null;
}

/** Whether it is a format: it requires the format contract (kuraa.format, 0428), as every format does and nothing else. */
export const isFormatManifest = (m: OwnManifest): boolean => 'kuraa.format' in (m.requires ?? {});

/** Whether its host half runs under a runtime. */
export const runsOn = (m: OwnManifest, runtime: 'node' | 'bare'): boolean => !!m.host && (m.runtimes ?? []).includes(runtime);
