// The run components that ship with kuraa, for the programs that start a host (the
// host's command line, the desktop app, `pnpm dev`) to load, as the formats list
// is for document types. The host itself imports none of them.
//
//   @kuraa-writer/engine-r     the R language
//   @kuraa-writer/env-podman   locked-down Podman containers
//   @kuraa-writer/render-pandoc Markdown rendered with no environment: pandoc.wasm,
//                       and Typst for PDFs (decision 0107)
//   @kuraa-writer/tool-tinytex TeX, for PDFs made with LaTeX, downloaded on request
//                       (decision 0045)
//   @kuraa-writer/device-remarkable  reMarkable, a device people send documents to,
//                       paired with their own account (decision 0181)
//   @kuraa-writer/office       office documents (.docx, .odt) edited by LibreOffice's
//                       own WebAssembly build, run in the host (decision 0219)
//
// And the features whose host half runs under Node alone (`runtimes`), so not among
// @kuraa-writer/features (which the phone's host, under Bare, has too): passed beside
// those, with their manifests, by the same programs.
//
//   @kuraa-writer/references-zotero  Zotero, a reference library people cite from
//                       with their own API key: a provider of References (0177, 0427)
//   @kuraa-writer/voice-kokoro Kokoro, natural voices that read aloud on this computer,
//                       its model downloaded on request: a provider of read aloud (0254, 0427)
//   @kuraa-writer/voice-cloud  cloud voices (ElevenLabs, Speechify) with the person's own
//                       key, the text sent only once they say yes: a provider of read aloud (0254, 0427)
//
// No environment that runs code on the host's computer itself ships; one can be
// written against @kuraa-writer/run-kit and loaded with --component (and, being
// unsandboxed, used only with --allow-unsandboxed).
import type { RunComponent } from '@kuraa-writer/run-kit';
import rComponent from '@kuraa-writer/engine-r';
import pandocComponent from '@kuraa-writer/render-pandoc';
import podmanComponent from '@kuraa-writer/env-podman';
import tinytexComponent from '@kuraa-writer/tool-tinytex';
import zoteroFeature from '@kuraa-writer/references-zotero';
import zoteroPackage from '@kuraa-writer/references-zotero/package.json' with { type: 'json' };
import remarkableComponent from '@kuraa-writer/device-remarkable';
import officeComponent from '@kuraa-writer/office/component';
import kokoroFeature from '@kuraa-writer/voice-kokoro';
import kokoroPackage from '@kuraa-writer/voice-kokoro/package.json' with { type: 'json' };
import cloudVoicesFeature from '@kuraa-writer/voice-cloud';
import cloudVoicesPackage from '@kuraa-writer/voice-cloud/package.json' with { type: 'json' };

export const standardRunComponents: RunComponent[] = [rComponent, podmanComponent, pandocComponent, tinytexComponent, remarkableComponent, officeComponent];

/** The features that run under Node alone, passed beside @kuraa-writer/features' (`features`). */
export const nodeFeatures = [zoteroFeature, kokoroFeature, cloudVoicesFeature];

/** Their manifests (0403), passed beside @kuraa-writer/features' (`manifests`). */
export const nodeManifests: readonly { readonly id: string }[] = [zoteroPackage.kuraa, kokoroPackage.kuraa, cloudVoicesPackage.kuraa];
