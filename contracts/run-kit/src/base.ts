// The kit for running programs (0427 §6): its points, ids, the extension points the core reads its providers' features
// by, and the helpers every provider may use. Engines, environments, tools and renderers are features (`defineHost`)
// contributing to these points, with the core their broker. Devices are the Devices feature's (`devices.kinds`, 0427 §4).
import { contributionPoint, type ContributionPoint } from '@kuraa-writer/feature-kit';
import type { Engine, Environment, Renderer, Tool } from './code.js';

export type { SentComment } from '@kuraa-writer/kernel';
export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa-writer/kernel/acknowledgments';

// A point's version, and it as numbers: the kernel's, one for every kit (0792 R7).
import { versionParts, type PointVersion } from '@kuraa-writer/kernel/points';
export { versionParts, type PointVersion };

/**
 * The points run-kit describes (0403), each at its version, `major.minor`: the one place a version of them is written.
 * What each minor adds is marked where it is added (`@since run.engines 1.1`, …). The four code points (0427 §6) share
 * their processes, policies and packages: a change to what they share raises all four, a change to one alone only it.
 * Syncs moved to the core's `kuraa.backups` (0422), reference sources to `references.sources`, voices to
 * `read-aloud.voices`, devices to `devices.kinds` (0427), and format services to their formats (0428). Beside each
 * version, its kind (0468), and for a provider contract what passes it on.
 */
export const POINTS = Object.freeze({
  // kuraa.run.engines 1.1: a session's state named by the chunks' keys, kept and gone back to (0842).
  // kuraa.run.engines 1.2: a package manager's manifest written and committed in the host's turn (PackageContext.write, 1000 R3).
  'kuraa.run.engines': '1.2', // contribution point
  'kuraa.run.environments': '1.0', // contribution point
  'kuraa.run.tools': '1.0', // contribution point, partly passed on, by kuraa.tools (list())
  // kuraa.run.renderers 1.1: the contributions to a format's own points, for its documents' renders (0906).
  // kuraa.run.renderers 1.2: a book's comments, each found in its own document's part (SentComment.within, 0999).
  // kuraa.run.renderers 1.3: the author a file is to name, given to a renderer that puts it in (`takesAuthor`), as the host
  // puts none in itself; what a renderer reads, any interchange form a type gives (`reads`) (1000 M5).
  // kuraa.run.renderers 1.4: a comment's date, and whether its thread is resolved, sent (SentComment.date, .resolved) and
  // kept as a file is converted (ConvertedComment.replyTo, .resolved); a Word document's threads read and written
  // (readWordThreads, writeWordThreads).
  // kuraa.run.renderers 1.5: the document's text with what it includes put in, in place of its file's (RenderRequest.text, 1158).
  'kuraa.run.renderers': '1.5', // contribution point
} as const satisfies { readonly [id: string]: PointVersion });

/**
 * The older majors of run-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
export const SERVED = Object.freeze({} as const satisfies { readonly [id: string]: readonly PointVersion[] });

// ---------------------------------------------------------------------------
// The code points (0427 §6). A feature contributes to them from its host half, `defineHost({ id, contributes:
// [contribute(ENGINES, rEngine)] })`, its manifest saying `"scope": "device"` and requiring the point. The core is their
// broker: it reads each from the features loaded and on for the device, and calls them with the contexts it makes.

/** `kuraa.run.engines` 1.x, a contribution point: languages, how to run a chunk's code, and report what it produced. */
export const ENGINES: ContributionPoint<Engine> = contributionPoint<Engine>('kuraa.run.engines', versionParts(POINTS['kuraa.run.engines']).major);
/** `kuraa.run.environments` 1.x, a contribution point: places processes run, and what they may touch there. */
export const ENVIRONMENTS: ContributionPoint<Environment> = contributionPoint<Environment>('kuraa.run.environments', versionParts(POINTS['kuraa.run.environments']).major);
/** `kuraa.run.tools` 1.x, a contribution point, partly passed on, by `kuraa.tools` (`list()`): toolchains processes may use, downloaded on request and kept once per computer (decision 0045). */
export const TOOLS: ContributionPoint<Tool> = contributionPoint<Tool>('kuraa.run.tools', versionParts(POINTS['kuraa.run.tools']).major);
/** `kuraa.run.renderers` 1.x, a contribution point: renderers of documents that need no environment (decision 0107), and converters of files into Markdown (0116). */
export const RENDERERS: ContributionPoint<Renderer> = contributionPoint<Renderer>('kuraa.run.renderers', versionParts(POINTS['kuraa.run.renderers']).major);

/** The code points, each with what one contribution to it is called. */
export const CODE_POINTS = [
  { point: ENGINES, what: 'engine' },
  { point: ENVIRONMENTS, what: 'environment' },
  { point: TOOLS, what: 'tool' },
  { point: RENDERERS, what: 'renderer' },
] as const;

/**
 * The id of an engine, an environment, a tool or a renderer: it names folders, files and the API's paths.
 * One of Kuraa's own is lower-case letters, digits and dashes ('podman'); one from elsewhere is its publisher's, a dot,
 * and its own (0196: 'acme.docker'), so that components nobody coordinated do not take each other's ids.
 */
export const RUN_ID = /^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/;

// ---------------------------------------------------------------------------
// Helpers for providers

/** A size as policies give them ('2g', '512m', '100k', or bytes), in bytes; null if it is not one. */
export function parseSize(size: string): number | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kmgt]?)b?\s*$/i.exec(size);
  if (!m) return null;
  return Math.floor(Number(m[1]) * 1024 ** ' kmgt'.indexOf((m[2] || ' ').toLowerCase()));
}
