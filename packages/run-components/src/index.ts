// The components that ship whose host half runs under Node alone (`runtimes`), so not among @kuraa-writer/features
// (which the phone's host, under Bare, has too): for the programs that start a host under Node (the host's command line,
// the desktop app, the server, `pnpm dev`) to pass beside those, with their manifests, as the formats list is passed
// for document types. The host itself imports none of them.
//
// What runs code, a device's features (0427 §6), each contributing to one of the core's points for running code, the
// core their broker. What may run code is the operator's: the program starting a host passes those it has (a server's
// server devices, those without engines), and turns running on.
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
//   @kuraa-writer/references-file  a CSL JSON file on this computer, any reference manager's export,
//                       cited from as a library is: a provider of References (0196, 0426)
//   @kuraa-writer/voice-kokoro Kokoro, natural voices that read aloud on this computer,
//                       its model downloaded on request: a provider of read aloud (0254, 0427); it runs under
//                       Bare too, and a phone passes it on its own, its app running the model (0812)
//   @kuraa-writer/voice-cloud  cloud voices (ElevenLabs, Speechify) with the person's own
//                       key, the text sent only once they say yes: a provider of read aloud (0254, 0427); it runs
//                       under Bare too, and a phone passes it on its own (0811)
//   @kuraa-writer/device-remarkable  a reMarkable people send documents to, paired with their
//                       own account (0181): a provider of Devices (0427 §4), and a server device's too (0385)
//   @kuraa-writer/blocks-dagitty  DAGitty's library, downloaded on request (GPL, never shipped), which
//                       its block renderer, the page's, draws causal diagrams with (0475)
//   @kuraa-writer/blocks-mermaid  Mermaid, downloaded on request (but by the iPhone app, which carries it),
//                       which its block renderer, the page's, draws diagrams with (0492)
//
// No environment that runs code on the host's computer itself ships; one can be written against @kuraa-writer/run-kit
// as a feature and loaded with --component (and, being unsandboxed, used only with --allow-unsandboxed).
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
import cslFileFeature from '@kuraa-writer/references-file';
import cslFilePackage from '@kuraa-writer/references-file/package.json' with { type: 'json' };
import remarkableFeature from '@kuraa-writer/device-remarkable';
import remarkablePackage from '@kuraa-writer/device-remarkable/package.json' with { type: 'json' };
import kokoroFeature from '@kuraa-writer/voice-kokoro';
import kokoroPackage from '@kuraa-writer/voice-kokoro/package.json' with { type: 'json' };
import cloudVoicesFeature from '@kuraa-writer/voice-cloud';
import cloudVoicesPackage from '@kuraa-writer/voice-cloud/package.json' with { type: 'json' };
import dagittyFeature from '@kuraa-writer/blocks-dagitty/host';
import dagittyPackage from '@kuraa-writer/blocks-dagitty/package.json' with { type: 'json' };
import mermaidFeature from '@kuraa-writer/blocks-mermaid/host';
import mermaidPackage from '@kuraa-writer/blocks-mermaid/package.json' with { type: 'json' };

/** The features that run code (0427 §6), a device's: passed beside @kuraa-writer/features' (`features`). */
export const codeFeatures = [rFeature, podmanFeature, pandocFeature, tinytexFeature];

/** Their manifests (0403), passed beside @kuraa-writer/features' (`manifests`). */
export const codeManifests: readonly { readonly id: string }[] = [rPackage.kuraa, podmanPackage.kuraa, pandocPackage.kuraa, tinytexPackage.kuraa];

/** The kinds of device Devices offers (0427 §4), each a provider's: the person's, and a server device's where it keeps their credentials (0385). */
export const deviceKinds = [remarkableFeature];

/** Their manifests (0403). */
export const deviceKindManifests: readonly { readonly id: string }[] = [remarkablePackage.kuraa];

/** Every feature that runs under Node alone, those that run code among them, passed beside @kuraa-writer/features' (`features`). */
export const nodeFeatures = [...codeFeatures, zoteroFeature, cslFileFeature, kokoroFeature, cloudVoicesFeature, dagittyFeature, mermaidFeature, ...deviceKinds];

/** Their manifests (0403), passed beside @kuraa-writer/features' (`manifests`). */
export const nodeManifests: readonly { readonly id: string }[] = [...codeManifests, zoteroPackage.kuraa, cslFilePackage.kuraa, kokoroPackage.kuraa, cloudVoicesPackage.kuraa, dagittyPackage.kuraa, mermaidPackage.kuraa, ...deviceKindManifests];
