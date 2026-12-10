// The Devices feature's part for the person (0298, step 1): their PDFs on their devices linked to their libraries'
// files (0251; pdf-links.ts keeps them), the core's until 0298. The libraries are References' (`references.libraries`,
// 0427), there once every person part has started: asked for as they are used, never kept; the devices are its own
// broker's (broker.ts). Not a workspace's: kept beside the person's keys (`kept('pdf-links')`), run while Kuraa runs for
// them, whichever workspaces are open. Its routes (./routes.ts):
//
//   GET    pdf-links          every link, and how it stands
//   POST   pdf-links/send     { device, source, library, item, file }: the library's PDF sent to the device, linked
//   POST   pdf-links/link     { device, document, source, library, item, file }: a PDF on the device linked (the same file)
//   POST   pdf-links/copy     { …as link }: what is marked on it written to the library once, nothing linked
//   GET    pdf-links/match    ?device=&document=: the library's file that a PDF on the device is (by its MD5), or null
//   POST   pdf-links/keep     { id }: kept in step now (a stopped one tried again)
//   POST   pdf-links/unlink   { id }: the link ended; what was written stays in the library
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { PersonContext, PersonPart } from '@kuraa-writer/host-kit';
import { REFERENCE_LIBRARIES, type ReferenceLibraries } from '@kuraa-writer/references/contract';
import type { DeviceConnections } from './contract.js';
import { computerKeepers } from './keepers.js';
import { PdfLinks, type PdfLinkWorld } from './pdf-links.js';
import { PDF_LINK_COPY, PDF_LINK_KEEP, PDF_LINK_LINK, PDF_LINK_MATCH, PDF_LINK_SEND, PDF_LINK_UNLINK, PDF_LINKS } from './routes.js';
import { served } from './served.js';

/** The longest a PDF's glyphs may take to read. */
const GLYPHS_MS = 60_000;

/** Where the person's libraries are switched (References' panel), as what is said names it. */
const PLACE = 'Settings › Components › Reference libraries';
/** What is said where References is not there (off, or not started yet). */
const NO_LIBRARIES = `No reference library can be reached here: switch on Reference libraries in Settings › Components, in the You tab.`;

/** What the keeper reaches: the person's devices, through Devices' own broker; their libraries, through References'; and the PDF format. */
export function worldOf(ctx: PersonContext, devices: DeviceConnections, refsNow: () => ReferenceLibraries | null): PdfLinkWorld {
  const sourceLabel = (id: string) => refsNow()?.sources().find((s) => s.id === id)?.label ?? id;
  return {
    device: async (id) => (devices.devices().some((d) => d.id === id) ? devices.connection(id) : null),
    library: async (source, library) => (await refsNow()?.library(source, library))?.library ?? null,
    mayWrite: async (source, library) => {
      const refs = refsNow();
      if (!refs) return NO_LIBRARIES;
      const label = sourceLabel(source);
      const l = await refs.library(source, library);
      if (!l) return `Your ${label} key does not reach that library: add one that does, in ${PLACE}.`;
      if (!l.info.write) return `Your ${label} key may not write to ${l.info.name}: give it write access in ${label}’s settings.`;
      if (!(await refs.marksOn(l))) return `Writing your devices’ marks to ${l.info.name} is off: switch it on in ${PLACE}.`;
      return null;
    },
    glyphs: async (pdf) => {
      const type = ctx.shownType('linked.pdf');
      if (!type?.glyphs) throw new Error('No format here reads PDFs: the PDF format is off, or not here.');
      return type.glyphs(pdf, { signal: AbortSignal.timeout(GLYPHS_MS) });
    },
    label: (kind, id) => (kind === 'device' ? devices.devices().find((d) => d.id === id)?.label ?? id : sourceLabel(id)),
    watch: (onChange) => {
      const stops = devices.devices().map((d) => devices.onChange(d.id, onChange));
      const refs = refsNow();
      if (refs) stops.push(refs.watch(onChange));
      return () => {
        for (const stop of stops) stop();
      };
    },
    log: (m) => ctx.log(m),
  };
}

/** A route whose failure, in words, is said as one (422): `saidAs`. */

/** The part, as the person's Kuraa starts it. */
export function pdfLinksPart(ctx: PersonContext, devices: DeviceConnections): PersonPart {
  const refsNow = () => ctx.service(REFERENCE_LIBRARIES);
  const need = () => {
    const refs = refsNow();
    if (!refs) throw new Error(NO_LIBRARIES);
    return refs;
  };
  // Each link's document kept in step by one Kuraa on this computer at a time (0581).
  const links = new PdfLinks(ctx.kept('pdf-links'), worldOf(ctx, devices, refsNow), ctx, computerKeepers(join(ctx.cacheDir(), 'keepers')));
  // Kept in step only where there is something to link: a device and a library's source here, once References has
  // started (told as every person part has).
  let started = false;
  ctx.onContributions(() => {
    if (started || !devices.devices().length || !refsNow()?.sources().length) return;
    started = true;
    links.start();
  });

  return {
    routes: [
      served(PDF_LINKS, async () => ({ links: await links.list() })),
      served(PDF_LINK_SEND, async ({ body }) => ({ link: await links.send(body) })),
      served(PDF_LINK_LINK, async ({ body }) => ({ link: await links.link(body) })),
      served(PDF_LINK_COPY, async ({ body }) => links.copy(body)),

      served(PDF_LINK_MATCH, async ({ query: { device, document } }) => {
        const refs = need();
        const world = worldOf(ctx, devices, refsNow);
        const c = await world.device(device);
        if (!c?.send?.find) throw new Error(`Pair your ${world.label('device', device)} first, in Settings › Components › Devices.`);
        const doc = await c.send.find(document);
        if (!doc) throw new Error(`That document is no longer on your ${world.label('device', device)}.`);
        const md5 = createHash('md5').update(await c.send.file(doc)).digest('hex');
        // Each library the person's keys reach that is switched on, in turn: the first with that file.
        for (const l of await refs.opened()) {
          const lib = (await refs.library(l.source.id, l.info.id))?.library;
          const found = lib?.fileByHash ? await lib.fileByHash(md5) : null;
          if (!found || !lib) continue;
          const it = await lib.item(found.item);
          return { match: { source: l.source.id, sourceLabel: l.source.label, library: l.info.id, libraryName: l.info.name, item: found.item, file: found.key, title: String(it?.csl.title ?? ''), mayWrite: await world.mayWrite(l.source.id, l.info.id) } };
        }
        return { match: null };
      }),

      served(PDF_LINK_KEEP, async ({ body }) => ({ link: await links.keepNow(body.id) })),
      served(PDF_LINK_UNLINK, async ({ body }) => {
        await links.unlink(body.id);
        return { ok: true as const };
      }),
    ],
    close: async () => {
      links.stop();
      await links.idle();
    },
  };
}
