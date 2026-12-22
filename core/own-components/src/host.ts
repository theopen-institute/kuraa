// The host halves of Kuraa's own components sorted into the groups the programs pass (0841): the formats' types and
// services, the standard features, and the providers by their broker. A host half is its manifest's `host` module's default
// export: a feature, a format, or a list of them, as the host's loader takes a component's from elsewhere (0196).
import { isFormat } from '@kuraa-writer/format-kit';
import { isFormatService, type FormatService } from '@kuraa-writer/format-kit/host';
import type { HostFeature } from '@kuraa-writer/host-kit';
import type { FormatType } from '@kuraa-writer/kernel';
import { manifests } from '../made/manifests.js';
import { isFormatManifest, providerOf, type OwnManifest, type ProviderKind } from './manifest.js';
import { placed } from './order.js';

/** The host halves of one runtime, sorted. */
export interface OwnHosts {
  /** The components that are no format and no provider. */
  standardFeatures: HostFeature[];
  standardTypes: FormatType[];
  /** What the host does for a shown type's files beyond serving them, by the type it serves (0428 §6). */
  standardFormatServices: [type: string, service: FormatService][];
  /** Each provider, and what it provides to. */
  providers: { feature: HostFeature; manifest: OwnManifest; kind: ProviderKind }[];
  /** A server's own (1001, `"scope": "server"`): the reports inbox, the wake relay. Passed to a server alone, no host. */
  serverFeatures: HostFeature[];
}

export function sorted(hosts: readonly { readonly folder: string; readonly host: unknown }[]): OwnHosts {
  const out: OwnHosts = { standardFeatures: [], standardTypes: [], standardFormatServices: [], providers: [], serverFeatures: [] };
  const manifestOf = (folder: string) => manifests.find((m) => m.folder === folder)?.manifest;
  for (const { folder, host } of placed(hosts, (h) => manifestOf(h.folder)?.id ?? h.folder)) {
    const manifest = manifestOf(folder);
    if (!manifest) throw new Error(`own components: ${folder} has a host half but no manifest among those made`);
    const items = Array.isArray(host) ? (host as unknown[]) : [host];
    const formats = items.filter(isFormat);
    // What the manifest says it is, its code must be: the groups are read from the manifests.
    if (isFormatManifest(manifest) !== (formats.length === items.length && items.length > 0)) {
      throw new Error(`own components: ${folder}'s manifest ${isFormatManifest(manifest) ? 'requires kuraa.format, but its host half is no format' : 'requires no kuraa.format, but its host half is a format'}`);
    }
    if (formats.length) {
      for (const f of formats) {
        out.standardTypes.push(f.type);
        const service = (f as { service?: unknown }).service;
        if (service !== undefined) {
          if (!isFormatService(service)) throw new Error(`own components: ${folder}'s format ${f.type.id} gives a service that is none`);
          out.standardFormatServices.push([f.type.id, service]);
        }
      }
      continue;
    }
    const kind = providerOf(manifest);
    for (const feature of items as HostFeature[]) {
      if (manifest.scope === 'server') out.serverFeatures.push(feature);
      else if (kind) out.providers.push({ feature, manifest, kind });
      else out.standardFeatures.push(feature);
    }
  }
  return out;
}
