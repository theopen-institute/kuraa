// A Pandoc header's YAML read as fields: once for each text (0983), for the header's fields and its title alike.
import { isMap, parseDocument } from 'yaml';
import { remembered } from './remembered.js';

/** A header's YAML read as fields, or null where it cannot be read as fields. */
function readYaml(yaml: string): Record<string, unknown> | null {
  try {
    const doc = parseDocument(yaml);
    if (doc.errors.length) return null;
    if (doc.contents === null) return {};
    if (!isMap(doc.contents)) return null;
    const v = doc.toJS() as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The same, kept by the YAML read (0983): as a host starts, the files' list, the links, the details and the
 * workspace's index each read every document's header, and reading YAML is most of what that costs. What it gives is
 * never changed by who gets it, nor handed out of this component.
 */
export const fieldsRead = remembered(readYaml);
