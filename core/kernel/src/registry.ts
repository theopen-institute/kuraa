// The document types a host or a page has (0201), and which of them a file is read by: the core's rule, which merging
// reads by (the host's merging.ts), so that every device takes the same type for a file. A part of its own, so that the
// sync core takes it without the kernel's entry (0601).
import type { DocumentType } from './index.js';

/** A file's extension as `reads` names it (0888): lowercase, with its dot; '' for none (`Makefile`, `.gitignore`). */
export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot).toLowerCase() : '';
}

export class TypeRegistry {
  private readonly types = new Map<string, DocumentType>();
  /** Extensions read by a type whatever else claims them (readAs, 0888): extension → the type's id. */
  private reads = new Map<string, string>();

  register(type: DocumentType): void {
    if (this.types.has(type.id)) throw new Error(`Document type already registered: ${type.id}`);
    this.types.set(type.id, type);
  }

  get(id: string): DocumentType | undefined {
    return this.types.get(id);
  }

  all(): DocumentType[] {
    return [...this.types.values()];
  }

  /**
   * Files read by a given type, whatever else claims them (0888: a workspace's `reads` parameter): extension (as
   * `extensionOf` gives it) → the type's id. One naming a type not held here is passed over (`readsInForce`).
   */
  readAs(reads: Readonly<Record<string, string>>): void {
    this.reads = new Map(Object.entries(reads).map(([e, id]) => [e.toLowerCase(), id]));
  }

  /** The extensions read so by a type held here (readAs), by extension. */
  readsInForce(): Record<string, string> {
    return Object.fromEntries([...this.reads].filter(([, id]) => this.types.has(id)));
  }

  /**
   * The best type for a file, or undefined if none claims it: the type its extension is read by (readAs), else the highest priority, and of types with the same, the
   * first by id (by code unit), never by the order they were registered in, which may differ between devices, and
   * which type a file has decides how it is merged (the host's merging.ts).
   */
  resolve(path: string, head = ''): DocumentType | undefined {
    const read = this.reads.size ? this.types.get(this.reads.get(extensionOf(path)) ?? '') : undefined;
    if (read) return read;
    let best: DocumentType | undefined;
    for (const t of this.types.values()) {
      if (!t.match(path, head)) continue;
      const [p, q] = [t.priority ?? 0, best?.priority ?? 0];
      if (!best || p > q || (p === q && t.id < best.id)) best = t;
    }
    return best;
  }
}
