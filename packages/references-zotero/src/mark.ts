// A key's mark (0427): what Zotero keeps whose account a key reaches by, never the key itself. The core's move of the
// key it kept before (packages/host/src/references-moved.ts) marks it the same way.
import { createHash } from 'node:crypto';

/** The key's mark: the first 24 hex digits of its SHA-256. */
export const keyMark = (secret: string): string => createHash('sha256').update(secret.trim()).digest('hex').slice(0, 24);
