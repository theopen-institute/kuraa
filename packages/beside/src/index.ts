// Side by side (docs/decisions/0178-a-document-beside.md): a second document beside the one open, or beside a
// folder's view, both written in, the page shared between them. A feature with a client half only; this, its host
// half, says what it is and that it is on by default. Each document is edited in its own room, by the core's own
// editor (`mountEditor`), in the place the core gives a pane beside the main area (a panel's `beside` place).
import { defineFeature } from '@kuraa/feature-kit/host';
import { S } from './strings.js';

export const besideFeature = defineFeature({
  id: 'beside',
  label: S.label,
  description: S.description,
  onByDefault: true,
});
