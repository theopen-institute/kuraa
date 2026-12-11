// The host as Kuraa's programs start it, for tests: with Kuraa's formats (0634). The host has none of its own; each
// program gives them (their types, services and manifests), and the tests that start a host or a hub take startHost and
// startHub from here, which give them where a test names none, as those programs do. Everything else is the host's own
// entry, re-exported: a test imports from here what it imported from ../src/index.js.
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatManifests, standardFormatServices } from '@kuraa-writer/formats/host';
import * as host from '../src/index.js';
import type { HostOptions, HubOptions } from '../src/index.js';

export * from '../src/index.js';

/** Kuraa's formats, as a program gives them a host. */
export const kuraaFormats = { types: standardTypes, formatServices: standardFormatServices, manifests: standardFormatManifests };

/** Options with Kuraa's formats where they give none: the types and services given kept, the formats' manifests after theirs. */
export function withFormats<T extends Pick<HostOptions, 'types' | 'formatServices' | 'manifests'>>(o: T): T {
  return { ...o, types: o.types ?? standardTypes, formatServices: o.formatServices ?? standardFormatServices, manifests: [...(o.manifests ?? []), ...standardFormatManifests] };
}

/** A host started as Kuraa's programs start one: with Kuraa's formats. */
export const startHost = ((o: Parameters<typeof host.startHost>[0]) => host.startHost(withFormats(o))) as typeof host.startHost;

/** A hub started as Kuraa's programs start one: its workspaces' hosts with Kuraa's formats. */
export const startHub = (o: HubOptions): ReturnType<typeof host.startHub> => host.startHub({ ...o, hosts: withFormats(o.hosts ?? {}) });
