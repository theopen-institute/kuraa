// The components that ship whose host half runs under Node alone (`runtimes`), so not among @kuraa-writer/features
// (which the phone's host, under Bare, has too): for the programs that start a host under Node (the host's command line,
// the desktop app, the server, `pnpm dev`) to pass beside those, with their manifests, as the formats list is passed
// for document types. The host itself imports none of them.
//
// What runs code, a device's features (0427 §6), each contributing to one of the core's points for running code, the
// core their broker. What may run code is the operator's: the program starting a host passes those it has (a server's
// seats, those without engines), and turns running on.
//
//   @kuraa-writer/engine-r      the R language                                      kuraa.run.engines
//   @kuraa-writer/env-podman    locked-down Podman containers                        kuraa.run.environments
//   @kuraa-writer/render-pandoc Markdown rendered with no environment: pandoc.wasm,  kuraa.run.renderers
//                               and Typst for PDFs (decision 0107); a phone passes it on its own
//   @kuraa-writer/tool-tinytex  TeX, for PDFs made with LaTeX, downloaded on request kuraa.run.tools
//                               (decision 0045)
//
// The person's features run under Node alone:
//
//   @kuraa-writer/references-zotero  Zotero, a reference library people cite from
//                       with their own API key: a provider of References (0177, 0427)
//   @kuraa-writer/voice-kokoro Kokoro, natural voices that read aloud on this computer,
//                       its model downloaded on request: a provider of read aloud (0254, 0427)
//   @kuraa-writer/voice-cloud  cloud voices (ElevenLabs, Speechify) with the person's own
//                       key, the text sent only once they say yes: a provider of read aloud (0254, 0427)
//
// And the devices' bridge, until 0427's Devices merge: device-remarkable, a reMarkable people send documents to,
// paired with their own account (0181), still a run component (`run.components`).
//
// No environment that runs code on the host's computer itself ships; one can be written against @kuraa-writer/run-kit
// as a feature and loaded with --component (and, being unsandboxed, used only with --allow-unsandboxed).
import type { RunComponent } from '@kuraa-writer/run-kit';
import rFeature from '@kuraa-writer/engine-r';
import rPackage from '@kuraa-writer/engine-r/package.json' with { type: 'json' };
import pandocFeature from '@kuraa-writer/render-pandoc';
import pandocPackage from '@kuraa-writer/render-pandoc/package.json' with { type: 'json' };
import podmanFeature from '@kuraa-writer/env-podman';
import podmanPackage from '@kuraa-writer/env-podman/package.json' with { type: 'json' };
import tinytexFeature from '@kuraa-writer/tool-tinytex';
import tinytexPackage from '@kuraa-writer/tool-tinytex/package.json' with { type: 'json' };
import zoteroFeature from '@kuraa-writer/references-zotero';
import zoteroPackage from '@kuraa-writer/references-zotero/package.json' with { type: 'json' };
import remarkableComponent from '@kuraa-writer/device-remarkable';
import kokoroFeature from '@kuraa-writer/voice-kokoro';
import kokoroPackage from '@kuraa-writer/voice-kokoro/package.json' with { type: 'json' };
import cloudVoicesFeature from '@kuraa-writer/voice-cloud';
import cloudVoicesPackage from '@kuraa-writer/voice-cloud/package.json' with { type: 'json' };

/** The features that run code (0427 §6), a device's: passed beside @kuraa-writer/features' (`features`). */
export const codeFeatures = [rFeature, podmanFeature, pandocFeature, tinytexFeature];

/** Their manifests (0403), passed beside @kuraa-writer/features' (`manifests`). */
export const codeManifests: readonly { readonly id: string }[] = [rPackage.kuraa, podmanPackage.kuraa, pandocPackage.kuraa, tinytexPackage.kuraa];

/** Every feature that runs under Node alone, those that run code among them, passed beside @kuraa-writer/features' (`features`). */
export const nodeFeatures = [...codeFeatures, zoteroFeature, kokoroFeature, cloudVoicesFeature];

/** Their manifests (0403), passed beside @kuraa-writer/features' (`manifests`). */
export const nodeManifests: readonly { readonly id: string }[] = [...codeManifests, zoteroPackage.kuraa, kokoroPackage.kuraa, cloudVoicesPackage.kuraa];

/** The devices' bridge (`run.components`): device-remarkable, until 0427's Devices merge makes it a feature. */
export const standardDevices: RunComponent[] = [remarkableComponent];
