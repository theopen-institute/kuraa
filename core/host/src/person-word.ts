// Whose something given to the device's own services is (0479): on a device several people are signed in on at once,
// each hub gives its person's documents to the system's search and its notifications as theirs, by a word naming them.

/**
 * Whose a document or notification is, as the system is told (0479): a person's folder on the device, the first
 * person's (`''`) as `first`. A word of letters and digits, as the platform asks.
 */
export function personTag(folder: string | undefined): string {
  return folder || 'first';
}
