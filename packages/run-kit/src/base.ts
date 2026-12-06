// The kit for running programs (0427 §6): its points, ids, the extension points the core reads its providers' features
// by, and the helpers every provider may use. Engines, environments, tools and renderers are features (`defineHost`)
// contributing to these points, with the core their broker; devices are the one kind still brought by a run component,
// until 0427's Devices merge (below).
import { extensionPoint, type ExtensionPoint } from '@kuraa-writer/feature-kit';
import type { Acknowledgment } from '@kuraa-writer/kernel';
import type { Engine, Environment, Renderer, Tool } from './code.js';
import type { Device } from './devices.js';

export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa-writer/kernel';

/** A point's version, as people and manifests write it: '1.1'. */
export type PointVersion = `${number}.${number}`;

/**
 * The points run-kit describes (0403), each at its version, `major.minor`: the one place a version of them is written.
 * What each minor adds is marked where it is added (`@since run.engines 1.1`, …). The four code points (0427 §6) share
 * their processes, policies and packages: a change to what they share raises all four, a change to one alone only it.
 * `kuraa.run.devices` is the devices' bridge, until they move to Devices' `devices.kinds` (0427 §4); syncs moved to the
 * core's `kuraa.backups` (0422), reference sources to `references.sources`, voices to `read-aloud.voices` (0427), and
 * format services to their formats (0428).
 */
export const POINTS = Object.freeze({
  'kuraa.run.engines': '1.0',
  'kuraa.run.environments': '1.0',
  'kuraa.run.tools': '1.0',
  'kuraa.run.renderers': '1.0',
  'kuraa.run.devices': '1.1',
} as const satisfies { readonly [id: string]: PointVersion });

/** A point's version as numbers: '1.1' → { major: 1, minor: 1 }. */
export function versionParts(version: PointVersion): { major: number; minor: number } {
  const at = /^(\d+)\.(\d+)$/.exec(version);
  if (!at) throw new Error(`"${version}" is not a point's version (major.minor)`);
  return { major: Number(at[1]), minor: Number(at[2]) };
}

// ---------------------------------------------------------------------------
// The code points (0427 §6). A feature contributes to them from its host half, `defineHost({ id, contributes:
// [contribute(ENGINES, rEngine)] })`, its manifest saying `"scope": "device"` and requiring the point. The core is their
// broker: it reads each from the features loaded and on for the device, and calls them with the contexts it makes.

/** Languages: how to run a chunk's code, and report what it produced. */
export const ENGINES: ExtensionPoint<Engine> = extensionPoint<Engine>('kuraa.run.engines', versionParts(POINTS['kuraa.run.engines']).major);
/** Places processes run, and what they may touch there. */
export const ENVIRONMENTS: ExtensionPoint<Environment> = extensionPoint<Environment>('kuraa.run.environments', versionParts(POINTS['kuraa.run.environments']).major);
/** Toolchains processes may use, downloaded on request and kept once per computer (decision 0045). */
export const TOOLS: ExtensionPoint<Tool> = extensionPoint<Tool>('kuraa.run.tools', versionParts(POINTS['kuraa.run.tools']).major);
/** Renderers of documents that need no environment (decision 0107), and converters of files into Markdown (0116). */
export const RENDERERS: ExtensionPoint<Renderer> = extensionPoint<Renderer>('kuraa.run.renderers', versionParts(POINTS['kuraa.run.renderers']).major);

/** The code points, each with what one contribution to it is called. */
export const CODE_POINTS = [
  { point: ENGINES, what: 'engine' },
  { point: ENVIRONMENTS, what: 'environment' },
  { point: TOOLS, what: 'tool' },
  { point: RENDERERS, what: 'renderer' },
] as const;

/**
 * The id of an engine, an environment, a tool, a renderer or a device: it names folders, files and the API's paths.
 * One of Kuraa's own is lower-case letters, digits and dashes ('podman'); one from elsewhere is its publisher's, a dot,
 * and its own (0196: 'acme.docker'), so that components nobody coordinated do not take each other's ids.
 */
export const RUN_ID = /^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/;

// ---------------------------------------------------------------------------
// The devices' bridge (0427 §7), until 0427's Devices merge, which waits for 0423 step 4. device-remarkable is the one
// run component left: it brings devices, its manifest requiring `kuraa.run.devices`. The Devices merge takes away
// `RunComponent`, `defineRunComponent`, `./devices` (to `devices.kinds`), the point, and the host's loader of them.

/**
 * A run component, as device-remarkable is until 0427's Devices merge: its devices, and the projects it rests on. Its
 * manifest says the version (`requires` `kuraa.run.devices`). Going in the Devices merge.
 */
export interface RunComponent {
  name: string;
  /** Devices people send documents to, by their own pairing (decision 0181). */
  devices?: Device[];
  /** The open-source projects it rests on, for Settings › Acknowledgments (0267), shown while it is loaded. */
  acknowledges?: Acknowledgment[];
}

/** A run component, its type checked (device-remarkable's, until 0427's Devices merge). */
export function defineRunComponent(component: RunComponent): RunComponent {
  return component;
}

// ---------------------------------------------------------------------------
// Helpers for providers

/** A size as policies give them ('2g', '512m', '100k', or bytes), in bytes; null if it is not one. */
export function parseSize(size: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?)b?\s*$/i.exec(size);
  if (!m) return null;
  return Math.floor(Number(m[1]) * 1024 ** ' kmgt'.indexOf((m[2] || ' ').toLowerCase()));
}
