// The Library's part for the person (0298; since 0427 the libraries are References', switched in References' panel):
//
// - what is typed into a note edited in place, kept beside the person's key until the library has taken it
//   (`drafts/`), once for every workspace, as its service (`library.drafts`) that its workspace parts ask for;
// - its pages told as the libraries switched on change (`references.libraries`' `onChoices`: a library switched in
//   References' panel, a key added or removed), so that the Library's view looks again.
import { offer, servicePoint } from '@kuraa-writer/feature-kit';
import type { Kept, PersonContext, PersonPart } from '@kuraa-writer/host-kit';
import { REFERENCE_LIBRARIES, type ReferenceLibraries } from '@kuraa-writer/references/contract';
import { createHash } from 'node:crypto';
import { LIBRARIES_CHANGED } from './routes.js';

/** `library.drafts` 1.x, a service point: the Library's drafts service (its own: its manifest provides it). */
export const DRAFTS_SERVICE = servicePoint<LibraryDrafts>('library.drafts', 1);

/** What is typed into a note edited in place, kept by the note's address until its library has taken it. */
export interface LibraryDrafts {
  /** The file a note's draft is kept in. */
  of(uri: string): Kept;
}

/** The part, as the person's Kuraa starts it. */
export function libraryPart(ctx: PersonContext): PersonPart {
  const drafts: LibraryDrafts = { of: (uri) => ctx.kept(`drafts/${createHash('sha256').update(uri).digest('hex').slice(0, 32)}`) };
  // References' service is there once every person part has started (told by onContributions), and gone with it.
  let heard: ReferenceLibraries | null = null;
  let stop: (() => void) | null = null;
  const listen = () => {
    const refs = ctx.service(REFERENCE_LIBRARIES);
    if (refs === heard) return;
    stop?.();
    heard = refs;
    stop = refs ? refs.onChoices(() => ctx.tell(LIBRARIES_CHANGED)) : null;
    ctx.tell(LIBRARIES_CHANGED);
  };
  ctx.onContributions(listen);
  return {
    services: [offer(DRAFTS_SERVICE, drafts)],
    close: () => stop?.(),
  };
}
