// The Devices feature's part for the person (0298, step 1): their PDFs on their devices linked to their libraries'
// files (0251; pdf-links.ts keeps them), the core's until 0298. Not a workspace's: kept beside their pairings
// (`devices.kept('pdf-links')`), run while Kuraa runs for them, whichever workspaces are open. Its routes:
//
//   GET    pdf-links          every link, and how it stands
//   POST   pdf-links/send     { device, source, library, item, file }: the library's PDF sent to the device, linked
//   POST   pdf-links/link     { device, document, source, library, item, file }: a PDF on the device linked (the same file)
//   POST   pdf-links/copy     { …as link }: what is marked on it written to the library once, nothing linked
//   GET    pdf-links/match    ?device=&document=: the library's file that a PDF on the device is (by its MD5), or null
//   POST   pdf-links/keep     { id }: kept in step now (a stopped one tried again)
//   POST   pdf-links/unlink   { id }: the link ended; what was written stays in the library
import { createHash } from 'node:crypto';
import type { FeatureResponse, FeatureRoute, Json, PersonContext, PersonSession } from '@kuraa/feature-kit/host';
import { DEVICES_SERVICE, REFERENCES_SERVICE, type DevicesService, type ReferencesService } from '@kuraa/run-kit';
import { PdfLinks, type PdfLinkWorld } from './pdf-links.js';

/** The longest a PDF's glyphs may take to read. */
const GLYPHS_MS = 60_000;

const fail = (status: number, error: string): FeatureResponse => ({ status, body: { error } });
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** What the keeper reaches: the person's devices and libraries, through the core's services, and the PDF format. */
export function worldOf(ctx: PersonContext, devices: DevicesService, refs: ReferencesService): PdfLinkWorld {
  const sourceLabel = (id: string) => refs.sources().find((s) => s.id === id)?.label ?? id;
  return {
    device: async (id) => (devices.devices().some((d) => d.id === id) ? devices.connection(id) : null),
    library: async (source, library) => (await refs.library(source, library))?.library ?? null,
    mayWrite: async (source, library) => {
      const label = sourceLabel(source);
      const l = await refs.library(source, library);
      if (!l) return `Your ${label} key does not reach that library: add one that does, in Settings › Components › Reference libraries.`;
      if (!l.info.write) return `Your ${label} key may not write to ${l.info.name}: give it write access in ${label}’s settings.`;
      if (!(await refs.marksOn(l))) return `Writing your devices’ marks to ${l.info.name} is off: switch it on in Settings › Components › Reference libraries.`;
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
      stops.push(refs.watch(onChange));
      return () => {
        for (const stop of stops) stop();
      };
    },
    budget: () => ctx.budget(),
    log: (m) => ctx.log(m),
  };
}

/** A route whose failure, in words, is said as one (422). */
const route = (method: FeatureRoute['method'], path: string, handle: FeatureRoute['handle']): FeatureRoute => ({
  method, path,
  handle: async (req) => {
    try {
      return await handle(req);
    } catch (e) {
      const status = (e as { status?: unknown }).status;
      return fail(typeof status === 'number' ? status : 422, (e as Error).message);
    }
  },
});

/** What a link names, from a request's body; a refusal where something is missing. */
function targetOf(body: Json | undefined, withDocument: boolean): { device: string; document: string; source: string; library: string; item: string; file: string } | FeatureResponse {
  const b = (body ?? {}) as Record<string, unknown>;
  const t = { device: str(b.device), document: str(b.document), source: str(b.source), library: str(b.library), item: str(b.item), file: str(b.file) };
  const keys: (keyof typeof t)[] = ['device', 'source', 'library', 'item', 'file', ...(withDocument ? ['document' as const] : [])];
  const missing = keys.filter((k) => !t[k]);
  return missing.length ? fail(400, `Missing ${missing.join(', ')}`) : t;
}
const isAnswer = (v: object): v is FeatureResponse => 'status' in v;

/** The part, as the person's Kuraa starts it. */
export function pdfLinksPart(ctx: PersonContext): PersonSession {
  const devices = ctx.service<DevicesService>(DEVICES_SERVICE);
  const refs = ctx.service<ReferencesService>(REFERENCES_SERVICE);
  if (!devices || !refs) return {};
  const links = new PdfLinks(devices.kept('pdf-links'), worldOf(ctx, devices, refs));
  // Kept in step only where there is something to link: a device and a library's source here.
  if (devices.devices().length && refs.sources().length) links.start();

  return {
    routes: [
      route('GET', 'pdf-links', async () => ({ body: { links: await links.list() } as unknown as Json })),

      route('POST', 'pdf-links/send', async ({ body }) => {
        const t = targetOf(body, false);
        if (isAnswer(t)) return t;
        return { body: { link: await links.send(t) } as unknown as Json };
      }),

      route('POST', 'pdf-links/link', async ({ body }) => {
        const t = targetOf(body, true);
        if (isAnswer(t)) return t;
        return { body: { link: await links.link(t) } as unknown as Json };
      }),

      route('POST', 'pdf-links/copy', async ({ body }) => {
        const t = targetOf(body, true);
        if (isAnswer(t)) return t;
        return { body: (await links.copy(t)) as unknown as Json };
      }),

      route('GET', 'pdf-links/match', async ({ query }) => {
        const device = str(query.get('device'));
        const document = str(query.get('document'));
        if (!device || !document) return fail(400, 'Missing device or document');
        const world = worldOf(ctx, devices, refs);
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
          const match = { source: l.source.id, sourceLabel: l.source.label, library: l.info.id, libraryName: l.info.name, item: found.item, file: found.key, title: String(it?.csl.title ?? ''), mayWrite: await world.mayWrite(l.source.id, l.info.id) };
          return { body: { match } as unknown as Json };
        }
        return { body: { match: null } };
      }),

      route('POST', 'pdf-links/keep', async ({ body }) => {
        const id = str((body as Record<string, unknown> | undefined)?.id);
        if (!id) return fail(400, 'Missing id');
        return { body: { link: await links.keepNow(id) } as unknown as Json };
      }),

      route('POST', 'pdf-links/unlink', async ({ body }) => {
        const id = str((body as Record<string, unknown> | undefined)?.id);
        if (!id) return fail(400, 'Missing id');
        await links.unlink(id);
        return { body: { ok: true } };
      }),
    ],
    close: async () => {
      links.stop();
      await links.idle();
    },
  };
}
