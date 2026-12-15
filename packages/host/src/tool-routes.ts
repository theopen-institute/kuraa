// The HTTP routes for tools (decision 0045; tools.ts keeps them, runner.ts
// decides who may; served from their definitions, core-routes' TOOLS: 0831 R10e), added to http.ts's table, and for what components download
// when first needed (0135, 0427 §5, 0428 §6: the host's downloads service,
// downloads.ts, 0625). Listing is for everyone; the rest fetches from the network
// or deletes, so only where installs are allowed, or, for a download, which runs
// no code, always. A download and a tool by one id: the download.
//
//   GET  /api/tools            every tool, its state, size and progress
//   POST /api/tools/download   { id }: starts (or joins) a download: 202
//   POST /api/tools/remove     { id }: removes it once no render uses it: 202
//   POST /api/tools/parts      { id, names, by }: adds parts (LaTeX packages),
//                              recorded in the workspace, crediting `by`
import type { Context, Route } from './http-core.js';
import { z } from 'zod';
import { servedBy, withStatus } from './http-core.js';
import { TOOLS } from '@kuraa-writer/core-routes';
import type { HostPorts } from './host-ports.js';
import { body, opaque, passOver, personOf } from './input.js';
import { HttpError } from './base/errors.js';

/** A core route served from its definition (0831 R10e), answering through the host's ports. */
const served = servedBy<HostPorts>();

function idOf(c: Pick<Context, 'host'>, v: unknown): string {
  if (typeof v !== 'string' || !(c.host.downloads.get(v) || c.host.runner.hasTool(v))) throw new HttpError(404, 'This host has no such tool.');
  return v;
}

/** Whether people here may download or remove this one: a download (pandoc, Typst: 0135) always, as it runs no code. */
function allowed(c: Pick<Context, 'host'>, id: string): void {
  if (c.host.downloads.get(id)) return;
  if (!c.host.runner.enabled) throw new HttpError(403, 'Running code is turned off on this host, and tools are used only where code runs.');
  if (!c.host.runner.allowInstalls) throw new HttpError(403, 'Downloading tools is turned off in this host’s Settings (Let documents install packages and download tools).');
}

/** A tool asked for by id; for parts, their names (each under 100 characters; others passed over) and who asked. */
const ToolIn = body({ id: opaque, names: passOver(z.string().min(1).max(99)), by: opaque });

export const toolRoutes: Route[] = [
  served(TOOLS.list, async (c) => {
    // The downloads first, then the tools, as one list.
    const [downloads, listed] = await Promise.all([c.host.downloads.states(), c.host.runner.listTools()]);
    return { ...listed, tools: [...downloads, ...listed.tools] };
  }),

  served(TOOLS.download, async (c) => {
    const id = idOf(c, (await c.body(ToolIn)).id);
    allowed(c, id);
    const started = c.host.downloads.fetch(id) ?? (await c.host.runner.downloadTool(id));
    if (!started.ok) throw new HttpError(422, started.message);
    return withStatus(202, { ok: true, message: started.message });
  }),

  served(TOOLS.remove, async (c) => {
    const id = idOf(c, (await c.body(ToolIn)).id);
    allowed(c, id);
    const started = c.host.downloads.remove(id) ?? (await c.host.runner.removeTool(id));
    if (!started.ok) throw new HttpError(422, started.message);
    return withStatus(202, { ok: true, message: started.message });
  }),

  served(TOOLS.parts, async (c) => {
    const b = await c.body(ToolIn);
    const id = idOf(c, b.id);
    allowed(c, id);
    const result = await c.host.runner.addToolParts(id, b.names, personOf(b.by));
    return withStatus(result.ok ? 200 : 422, result);
  }),
];
