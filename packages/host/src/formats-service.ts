// The core's service of document types on the host (0426 H6; `kuraa.document-types` 1.0, apart from the page's `kuraa.formats` since 0434 §5): a document type
// by its id, as this host has it among its formats, for a part that reads or writes text in that type without
// importing the format (references-zotero turns a Zotero note into Pandoc Markdown and back). The type is the host's own
// copy, the one it reads and writes documents with, so its schema's nodes are the ones the shared ProseMirror knows.
import type { DocumentTypesService } from '@kuraa-writer/host-kit';
import type { HostPorts } from './host-ports.js';

/** What the service needs of the host (0792 R1: its port). */
type FormatsHost = Pick<HostPorts, 'registry'>;

/** The service, for one host: given to every part (Host.coreServices), a person part's too. */
export function formatsService(host: FormatsHost): DocumentTypesService {
  return {
    type: (id) => host.registry.get(id) ?? null,
  };
}
