import { ContributionPoint, AnyTranslation } from '../feature-kit/index.js';
import { E as Engine, a as Environment, T as Tool, R as Renderer } from './shared-code.d.js';
export { A as APT_UPDATE, C as ChunkOutput, b as ChunkRef, c as ComponentContext, d as ConvertRequest, e as ConvertResult, f as ConvertedComment, D as DEFAULT_POLICY, g as DocumentRenderer, h as EngineContext, i as EngineSession, j as EnvironmentStatus, F as FRESH_STATE, I as ImageRecipe, J as JobFiles, M as MADE_FROM_NAMED, k as MadeFrom, l as Mount, P as PackageContext, m as PackageInfo, n as PackageManager, o as PackageResult, p as PathView, q as Policy, r as ProgramJob, s as ProgramRun, t as RUNS_SERVICE, u as RenderContext, v as RenderDrawing, w as RenderFormat, x as RenderFormatInfo, y as RenderLinks, z as RenderPageFile, B as RenderRequest, G as RenderResult, H as RenderTools, K as RendererContext, L as RendererPage, N as ResolvedLinks, O as RunBasis, Q as RunRecord, S as RunRequest, U as RunResult, V as RunState, W as RunStep, X as RunsService, Y as STANDARD_FORMATS, Z as STATE_KEY, _ as SandboxProcess, $ as SentComment, a0 as SharedRuns, a1 as StartRequest, a2 as TOOL_REPLY_PREFIX, a3 as ToolCommand, a4 as ToolParts, a5 as ToolUse, a6 as WebAssemblyJobs, a7 as checkMadeFrom, a8 as commentMarks, a9 as renderDrawingText } from './shared-code.d.js';
import 'node:stream';
import '@kuraa-writer/host-kit';

/** The groups Settings › Acknowledgments shows, by what the projects in each do in Kuraa: in its order, most important first. */
declare const ACKNOWLEDGMENT_GROUPS: readonly ["editing", "together", "documents", "fonts", "platform", "programs"];
type AcknowledgmentGroup = (typeof ACKNOWLEDGMENT_GROUPS)[number];
interface Acknowledgment {
    /** The project's name: `Pandoc`. */
    name: string;
    /** Its licence, as its project states it (SPDX where it has one). */
    licence: string;
    /** Its page: a web address (http, https). */
    url: string;
    /** What it does in Kuraa, in a sentence. */
    about: string;
    /** Where Settings shows it: `programs` for one used where it is installed, not part of the app. */
    group: AcknowledgmentGroup;
}

/** A point's version, as people and manifests write it: '4.15'. */
type PointVersion = `${number}.${number}`;
/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
declare function versionParts(version: PointVersion): {
    major: number;
    minor: number;
};

/**
 * The points run-kit describes (0403), each at its version, `major.minor`: the one place a version of them is written.
 * What each minor adds is marked where it is added (`@since run.engines 1.1`, …). The four code points (0427 §6) share
 * their processes, policies and packages: a change to what they share raises all four, a change to one alone only it.
 * Syncs moved to the core's `kuraa.backups` (0422), reference sources to `references.sources`, voices to
 * `read-aloud.voices`, devices to `devices.kinds` (0427), and format services to their formats (0428). Beside each
 * version, its kind (0468), and for a provider contract what passes it on.
 */
declare const POINTS: Readonly<{
    readonly 'kuraa.run.engines': "1.1";
    readonly 'kuraa.run.environments': "1.0";
    readonly 'kuraa.run.tools': "1.0";
    readonly 'kuraa.run.renderers': "1.1";
}>;
/**
 * The older majors of run-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;
/** `kuraa.run.engines` 1.x, a contribution point: languages, how to run a chunk's code, and report what it produced. */
declare const ENGINES: ContributionPoint<Engine>;
/** `kuraa.run.environments` 1.x, a contribution point: places processes run, and what they may touch there. */
declare const ENVIRONMENTS: ContributionPoint<Environment>;
/** `kuraa.run.tools` 1.x, a contribution point, partly passed on, by `kuraa.tools` (`list()`): toolchains processes may use, downloaded on request and kept once per computer (decision 0045). */
declare const TOOLS: ContributionPoint<Tool>;
/** `kuraa.run.renderers` 1.x, a contribution point: renderers of documents that need no environment (decision 0107), and converters of files into Markdown (0116). */
declare const RENDERERS: ContributionPoint<Renderer>;
/** The code points, each with what one contribution to it is called. */
declare const CODE_POINTS: readonly [{
    readonly point: ContributionPoint<Engine>;
    readonly what: "engine";
}, {
    readonly point: ContributionPoint<Environment>;
    readonly what: "environment";
}, {
    readonly point: ContributionPoint<Tool>;
    readonly what: "tool";
}, {
    readonly point: ContributionPoint<Renderer>;
    readonly what: "renderer";
}];
/**
 * The id of an engine, an environment, a tool or a renderer: it names folders, files and the API's paths.
 * One of Kuraa's own is lower-case letters, digits and dashes ('podman'); one from elsewhere is its publisher's, a dot,
 * and its own (0196: 'acme.docker'), so that components nobody coordinated do not take each other's ids.
 */
declare const RUN_ID: RegExp;
/** A size as policies give them ('2g', '512m', '100k', or bytes), in bytes; null if it is not one. */
declare function parseSize(size: string): number | null;

/** Every step of run-kit's translations. */
declare const TRANSLATIONS: readonly AnyTranslation[];

export { CODE_POINTS, ENGINES, ENVIRONMENTS, Engine, Environment, POINTS, RENDERERS, RUN_ID, Renderer, SERVED, TOOLS, TRANSLATIONS, Tool, parseSize, versionParts };
export type { Acknowledgment, AcknowledgmentGroup, PointVersion };
