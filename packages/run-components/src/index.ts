// The run components that ship with kuraa, for the programs that start a host (the
// host's command line, the desktop app, `pnpm dev`) to load, as the formats list
// is for document types. The host itself imports none of them.
//
//   @kuraa/engine-r     the R language
//   @kuraa/env-podman   locked-down Podman containers
//   @kuraa/render-pandoc Markdown rendered with no environment: pandoc.wasm,
//                       and Typst for PDFs (decision 0107)
//   @kuraa/tool-tinytex TeX, for PDFs made with LaTeX, downloaded on request
//                       (decision 0045)
//   @kuraa/sync-git     the online copy: a git server the workspace is kept on
//                       and synced with (decisions 0039, 0059)
//   @kuraa/references-zotero  Zotero, a reference library people cite from
//                       with their own API key (decision 0177)
//   @kuraa/device-remarkable  reMarkable, a device people send documents to,
//                       paired with their own account (decision 0181)
//   @kuraa/office       office documents (.docx, .odt) edited by LibreOffice's
//                       own WebAssembly build, run in the host (decision 0219)
//   @kuraa/voice-kokoro Kokoro, natural voices that read aloud on this computer,
//                       its model downloaded on request (decision 0254)
//   @kuraa/voice-cloud  cloud voices (ElevenLabs, Speechify) with the person's own
//                       key, the text sent only once they say yes (decision 0254)
//
// No environment that runs code on the host's computer itself ships; one can be
// written against @kuraa/run-kit and loaded with --component (and, being
// unsandboxed, used only with --allow-unsandboxed).
import type { RunComponent } from '@kuraa/run-kit';
import rComponent from '@kuraa/engine-r';
import pandocComponent from '@kuraa/render-pandoc';
import podmanComponent from '@kuraa/env-podman';
import tinytexComponent from '@kuraa/tool-tinytex';
import syncGitComponent from '@kuraa/sync-git';
import zoteroComponent from '@kuraa/references-zotero';
import remarkableComponent from '@kuraa/device-remarkable';
import officeComponent from '@kuraa/office/component';
import kokoroComponent from '@kuraa/voice-kokoro';
import cloudVoicesComponent from '@kuraa/voice-cloud';

export const standardRunComponents: RunComponent[] = [rComponent, podmanComponent, pandocComponent, tinytexComponent, syncGitComponent, zoteroComponent, remarkableComponent, officeComponent, kokoroComponent, cloudVoicesComponent];
