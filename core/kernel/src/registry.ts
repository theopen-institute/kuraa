// The document types a host or a page has (0201), and which of them a file is read by: the core's rule, which merging
// reads by (the host's merging.ts), so that every device takes the same type for a file. A part of its own, so that the
// sync core takes it without the kernel's entry (0601).
import type { DocumentType } from './index.js';

export class TypeRegistry {
  private readonly types = new Map<string, DocumentType>();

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
   * The best type for a file, or undefined if none claims it: the highest priority, and of types with the same, the
   * first by id (by code unit), never by the order they were registered in, which may differ between devices, and
   * which type a file has decides how it is merged (the host's merging.ts).
   */
  resolve(path: string, head = ''): DocumentType | undefined {
    let best: DocumentType | undefined;
    for (const t of this.types.values()) {
      if (!t.match(path, head)) continue;
      const [p, q] = [t.priority ?? 0, best?.priority ?? 0];
      if (!best || p > q || (p === q && t.id < best.id)) best = t;
    }
    return best;
  }
}
