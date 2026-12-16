// `kuraa.rooms` 1 → 2 (0434 §4, §6): what a page part whose manifest names `kuraa.rooms` 1 is given, the newest's
// service speaking 2. 2 is 1 without ProseMirror's binding (`room.prosemirror`, prosemirror-kit's `ProseMirrorRoom`),
// now `kuraa.prosemirror`'s, so that a ProseMirror major majors that point alone. The service is the same object: only
// whose member the binding is changed, so this step says the point (`names`), as `kuraa.page` 5's does
// (kuraa-page-5.ts).
import { translation } from '@kuraa-writer/feature-kit';
import type { RoomsService, RoomsService1 } from '../rooms.js';

/** The points `kuraa.rooms` 2 left 1's members to, at the version they started at: a part naming 1 names them. */
export const MOVED_FROM_ROOMS_1 = Object.freeze({
  // A room's ProseMirror binding (0434 §6).
  'kuraa.prosemirror': '1.2',
} as const);

/** The step: the same service, and the point it named in 1 without saying so. */
export const KURAA_ROOMS_1 = translation<RoomsService, RoomsService1>('kuraa.rooms', 1, {
  given: (rooms) => rooms,
  names: MOVED_FROM_ROOMS_1,
});
