// `kuraa.formats` 1 → 2 (0434 §4, §6): what a page part whose manifest names `kuraa.formats` 1 is given, the newest's
// service speaking 2. 2 is 1 without a type's editor module (`editor`, prosemirror-kit's `FormatEditor`), now
// `kuraa.prosemirror`'s, so that a ProseMirror major majors that point alone. The service is the same object: only
// whose member the module is changed, so this step says the point (`names`), as `kuraa.page` 5's does
// (kuraa-page-5.ts).
import { translation } from '@kuraa-writer/feature-kit';
import type { FormatsService, FormatsService1 } from '../formats.js';

/** The points `kuraa.formats` 2 left 1's members to, at the version they started at: a part naming 1 names them. */
export const MOVED_FROM_FORMATS_1 = Object.freeze({
  // A type's editor module (0434 §6).
  'kuraa.prosemirror': '1.2',
} as const);

/** The step: the same service, and the point it named in 1 without saying so. */
export const KURAA_FORMATS_1 = translation<FormatsService, FormatsService1>('kuraa.formats', 1, {
  given: (formats) => formats,
  names: MOVED_FROM_FORMATS_1,
});
