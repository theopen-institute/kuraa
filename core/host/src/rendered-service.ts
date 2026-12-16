// The core's `rendered` service (0427 §5, `kuraa.rendered` 1.0): what the core renders, as a feature sends it on (the
// PDF a document is sent to a tablet as, 0242), and the workspace as such a PDF's origin names it (its first commit,
// 0181). Rendering is the core's, so these are, whoever sends (the Devices feature, since 0427 §4 the broker of devices).
import type { RenderedService } from '@kuraa-writer/host-kit';
import { readWorkspaceFile } from '@kuraa-writer/run-kit/node';
import type { HostPorts } from './host-ports.js';
import { HttpError } from './base/errors.js';
import { bookName } from './renders.js';

/** What the service needs of the host (0792 R1: its port). */
type RenderedHost = Pick<HostPorts, 'dir' | 'git' | 'name' | 'relPath' | 'renders' | 'typeFor'>;

/** The workspace's first commit: what names it in every copy (shared or not); null before anything is committed. */
export async function workspaceOrigin(host: RenderedHost): Promise<string | null> {
  return (await host.git.roots()).at(-1) ?? null;
}

/** A document's title (its header's, as its type reads it), else its file's name; a folder compiled, by its name. */
export async function titleOf(host: RenderedHost, path: string): Promise<string> {
  if (path.endsWith('/')) return path === '/' ? host.name : bookName(path);
  const file = path.split('/').pop() ?? path;
  try {
    const title = host.typeFor(path)?.header?.title?.read((await readWorkspaceFile(host.dir, path)).toString('utf8'));
    if (title && title.trim()) return title.trim();
  } catch { /* the file's name, then */ }
  return file.replace(/\.[^.]*$/, '');
}

/** A document's path, or a folder's to compile (ending in `/`, the top level `/`), as the workspace has it. */
export function renderedPathOf(host: RenderedHost, v: string): string {
  if (v === '/') return '/';
  if (v.endsWith('/')) return `${host.relPath(v.replace(/\/+$/, ''))}/`;
  return host.relPath(v);
}

/** The service, for one host's workspace: given on every host (Host.coreServices), as rendering is. */
export function renderedService(host: RenderedHost): RenderedService {
  return {
    pdf: async (asked) => {
      const path = renderedPathOf(host, asked);
      const pdf = await host.renders.output(path, 'pdf');
      if (!pdf) throw new HttpError(422, 'Render it as a PDF first.');
      const workspace = await workspaceOrigin(host);
      const made = await host.renders.madeFrom(path, 'pdf');
      const origin = { workspace: workspace ?? '', name: host.name, path, commit: made?.commit ?? null, sent: new Date().toISOString() };
      return { pdf: new Uint8Array(pdf), title: await titleOf(host, path), workspace: host.name, origin };
    },
    workspace: () => workspaceOrigin(host),
  };
}
