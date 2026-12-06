// The comments and origin the "same as before" test sends the field note with (0242).
import type { PdfOrigin, SentComment } from '@kuraa-writer/devices/contract';

export const COMMENTS: SentComment[] = [
  { quote: { exact: 'I never trusted the council' }, by: 'Ana', text: 'Is this the 2019 council, or the new one?', replies: [{ by: 'Ben', text: 'The new one: she moved in 2021.' }] },
  { quote: { exact: 'Nobody came for three days.' }, by: 'Ana', text: 'Three days is in every account. Ελέγξτε τις ημερομηνίες.', replies: [] },
  { quote: { exact: 'the officials were not cruel, only *overwhelmed*' }, by: 'Ben', text: 'هذا مهم جدا', replies: [] },
  { quote: { exact: 'reached the affluent streets first' }, by: 'Ana', text: '', highlightOnly: true, replies: [] },
  { quote: { exact: 'A sentence that is not in this version at all' }, by: 'Ana', text: 'Where did this go?', replies: [] },
  { quote: null, by: 'Ben', text: 'Overall: strong, but the second half needs the dates.', replies: [] },
  ...Array.from({ length: 8 }, (_, i) => ({ quote: { exact: 'I never trusted the council' }, by: 'Cy', text: `Comment ${i + 1}, long enough to take many lines in the narrow margin of the page: it goes on, and on, about the council and the flood.`, replies: [] })),
];

export const ORIGIN: PdfOrigin = { workspace: 'f00dfeed', name: 'Fieldwork', path: 'notes/field-note.md', commit: 'abc123', sent: '2026-12-02T10:00:00.000Z' };
