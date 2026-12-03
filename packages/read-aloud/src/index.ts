// Read aloud (docs/decisions/0254-read-aloud-and-voices.md): a document read aloud, the sentence and the word
// being said marked as they are said, a click moving the reading. All of it is its client half's (client.ts); the
// host half only names it, for Settings › Components. It keeps nothing in the workspace: the speed and the voice
// chosen are each person's, in their browser.
import { defineFeature } from '@kuraa/feature-kit/host';

export const readAloudFeature = defineFeature({
  id: 'read-aloud',
  label: 'Read aloud',
  description: 'Reads a document aloud, each word marked as it is said; a click on a word goes there: ⌥⌘R, or the document’s ⋯ menu.',
  onByDefault: true,
});
