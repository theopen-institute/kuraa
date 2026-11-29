// The HTTP routes for tools (decision 0045; tools.ts keeps them, runner.ts
// decides who may), added to http.ts's table, and for what renderers download
// when first needed (0135: pandoc, Typst; render-downloads.ts). Listing is for
// everyone; the rest fetches from the network or deletes, so only where installs
// are allowed, or, for a renderer's download, which runs no code, always.
//
//   GET  /api/tools            every tool, its state, size and progress
//   POST /api/tools/download   { id }: starts (or joins) a download: 202
//   POST /api/tools/remove     { id }: removes it once no render uses it: 202
//   POST /api/tools/parts      { id, names, by }: adds parts (LaTeX packages),
//                              recorded in the workspace, crediting `by`
import type { Context, Route } from './http.js';
import { z } from 'zod';
import { readChecked, send } from './http.js';
import { body, opaque, passOver, personOf } from './input.js';
import { HttpError } from './errors.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

function idOf(c: Context, v: unknown): string {
  if (typeof v !== 'string' || !c.host.runner.hasTool(v)) throw new HttpError(404, 'This host has no such tool.');
  return v;
}

/** Whether people here may download or remove this one: a renderer's download (pandoc, Typst: 0135) always, as it runs no code. */
function allowed(c: Context, id: string): void {
  if (c.host.runner.renderDownload(id)) return;
  if (!c.host.runner.enabled) throw new HttpError(403, 'Running code is turned off on this host, and tools are used only where code runs.');
  if (!c.host.runner.allowInstalls) throw new HttpError(403, 'Downloading tools is turned off in this host’s Settings (Let documents install packages and download tools).');
}

/** A tool asked for by id; for parts, their names (each under 100 characters; others passed over) and who asked. */
const ToolIn = body({ id: opaque, names: passOver(z.string().min(1).max(99)), by: opaque });

export const toolRoutes: Route[] = [
  route('GET', '/api/tools', async (c) => send(c.res, 200, await c.host.runner.listTools())),

  route('POST', '/api/tools/download', async (c) => {
    const id = idOf(c, (await readChecked(c.req, ToolIn)).id);
    allowed(c, id);
    const started = await c.host.runner.downloadTool(id);
    if (!started.ok) throw new HttpError(422, started.message);
    send(c.res, 202, { ok: true, message: started.message });
  }),

  route('POST', '/api/tools/remove', async (c) => {
    const id = idOf(c, (await readChecked(c.req, ToolIn)).id);
    allowed(c, id);
    const started = await c.host.runner.removeTool(id);
    if (!started.ok) throw new HttpError(422, started.message);
    send(c.res, 202, { ok: true, message: started.message });
  }),

  route('POST', '/api/tools/parts', async (c) => {
    const b = await readChecked(c.req, ToolIn);
    const id = idOf(c, b.id);
    allowed(c, id);
    const result = await c.host.runner.addToolParts(id, b.names, personOf(b.by));
    send(c.res, result.ok ? 200 : 422, result);
  }),
];
