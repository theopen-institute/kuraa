// The annotations feature's client half (./index has its host half): the base (./base), with each type of annotation
// built on it: comments (./comments/client) and coding (./coding/client)
// (docs/decisions/0290-comments-and-coding-on-one-base.md). Each type is on or off for the workspace; what one does
// never reaches into the other.
//
// Yours are in the room, changed live; everyone else's are in the room while a device of theirs is, else read from
// their files and found again by quote. Drawn with the DOM alone: a feature does not depend on the client's framework.
import { defineClientFeature } from '@kuraa/feature-kit/client';
import { addStyles, baseEditor, mountSettings, type ClientKind } from './base.js';
import { commentsKind } from './comments/client.js';
import { codingKind } from './coding/client.js';

export { codesOf, type Codes } from './coding/client.js';
export { namesOf, type Names } from './people.js';

/** The types, in the order their commands, actions and panels are offered. */
const kinds: ClientKind[] = [commentsKind, codingKind];
for (const k of kinds) addStyles(k.css);

export const annotationsClient = defineClientFeature({
  id: 'annotations',
  uses: [...new Set(kinds.flatMap((k) => k.uses ?? []))],
  activate: (ctx) => {
    const stops = kinds.map((k) => k.activate?.(ctx));
    return () => {
      for (const stop of stops) if (stop) stop();
    };
  },
  editor: baseEditor(kinds),
  // A file shown as it is (0202: a PDF): the type that shows annotations there (comments).
  shown: (ctx) => kinds.find((k) => k.shown)?.shown?.(ctx),
  helpGroup: 'Comments and coding',
  commands: kinds.flatMap((k) => k.commands ?? []),
  panels: kinds.flatMap((k) => k.panels ?? []),
  documentMenu: (ctx) => kinds.flatMap((k) => k.documentMenu?.(ctx) ?? []),
  settings: { workspace: { label: 'Annotations', inline: true, mount: mountSettings(kinds) } },
});

export const clients = { annotations: annotationsClient };
