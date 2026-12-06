// The core's `formats` service on the host (0426 H6, `kuraa.formats` 1.0, one service with the page's): a document type
// by its id, as this host has it among its formats, for a part that reads or writes text in that type without
// importing the format (references-zotero turns a Zotero note into Pandoc Markdown and back). The type is the host's own
// copy, the one it reads and writes documents with, so its schema's nodes are the ones the shared ProseMirror knows.
import type { HostFormatsService } from '@kuraa-writer/feature-kit/host';
import type { Host } from './host.js';

/** The service, for one host: given to every part (Host.coreServices), a person part's too. */
export function formatsService(host: Host): HostFormatsService {
  return {
    type: (id) => host.registry.get(id) ?? null,
  };
}
