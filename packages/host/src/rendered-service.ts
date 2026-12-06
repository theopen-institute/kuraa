// The core's `rendered` service (0427 §5, `kuraa.rendered` 1.0): what the core renders, as a feature sends it on (the
// PDF a document is sent to a tablet as, 0242), and the workspace as such a PDF's origin names it (its first commit,
// 0181). Rendering is the core's, so these are, whoever sends: until the Devices feature brokers its own devices they
// are the core's `devices` service's `rendered` and `workspace` too (devices-service.ts).
import type { RenderedService } from '@kuraa-writer/feature-kit/host';
import type { Host } from './host.js';
import { titleOf, workspaceOrigin } from './devices.js';
import { HttpError } from './errors.js';

/** A document's path, or a folder's to compile (ending in `/`, the top level `/`), as the workspace has it. */
export function renderedPathOf(host: Host, v: string): string {
  if (v === '/') return '/';
  if (v.endsWith('/')) return `${host.relPath(v.replace(/\/+$/, ''))}/`;
  return host.relPath(v);
}

/** The service, for one host's workspace: given on every host (Host.coreServices), as rendering is. */
export function renderedService(host: Host): RenderedService {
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
