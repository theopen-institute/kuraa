// `kuraa.host` 5 → 6 (0434 §4, §5): what a host half whose manifest names `kuraa.host` 5 is given, the newest's context
// speaking 6. 6 is 5 without the members that left it for points of their own, each given only to a feature whose
// manifest names that point; a feature naming 5 never names them, so this step says them (`names`), and the host gives
// it those members as though its manifest named them (feature-kit's `namedAs`, read wherever the host asks whether a
// manifest names a point). The context itself is the same object: its shape did not change, only who is given what.
// As page-kit's `kuraa.page` 5 → 6 (`kuraa.drag`), which it mirrors.
import { translation } from '@kuraa-writer/feature-kit';
import type { WorkspaceContext, WorkspaceContext5 } from '../index.js';

/** The points `kuraa.host` 6 left 5's members to, at the version they started at: a feature naming 5 is given them. */
export const MOVED = Object.freeze({
  // Its part for its person (0298: `HostFeature.person`, `PersonContext`, `PersonPart`).
  'kuraa.host.person': '1.0',
  // What it asks the person for (`HostFeature.credentials`, `credential(name)`, `onCredentialsChange`).
  'kuraa.host.credentials': '1.0',
  // What it fetches when first needed (`HostFeature.downloads`, `download(id)`).
  'kuraa.host.downloads': '1.0',
} as const);

/** The step: the same context, and the points it named in 5 without saying so. */
export const KURAA_HOST_5 = translation<WorkspaceContext, WorkspaceContext5>('kuraa.host', 5, {
  given: (ctx) => ctx,
  names: MOVED,
});
