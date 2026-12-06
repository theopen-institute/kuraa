// Word counts' words, in English: the language chosen in Settings › You where a pack gives them (0269). Messages
// that take values are ICU MessageFormat (`{net, number, ::sign-except-zero}`: +12, 0, −3).
import { message, messages } from '@kuraa-writer/feature-kit/language';

export const S = messages('words', {
  panel: 'Words',
  /** The ⋯ menu's foot: the document's words, and your total today in every document (net). */
  footerTitle: 'Targets, and the days before',
  footer: message('Word count: {words, number} (Total today: {today, number, ::sign-except-zero})', 'words', 'today'),
  thisDocument: 'This document',
  words: 'words',
  section: 'Words',
  ofTarget: message('of {target, number} ({percent, number}%)', 'target', 'percent'),
  todayLine: message('Your total today: {net, number, ::sign-except-zero}', 'net'),
  more: 'More…',
  documentTarget: 'Target for this document',
  documentTargetAbout: 'Kept in the document’s header (target-words), for everyone who opens it.',
  noHeader: 'This kind of document has no header to keep a target in.',
  todayTitle: 'Today',
  net: 'net',
  added: 'added',
  netAbout: 'Net: how many more words there are. Added: the words written, so rewriting counts even where the length stays.',
  dayTarget: 'Target for a day, in words added',
  dayAbout: 'From the workspace’s history, on every device: each save counts on the day it was made, for everyone it names. Your target is kept on this device.',
  daysTitle: 'The last seven days',
  everyone: 'Everyone today',
  you: ' (you)',
  noDays: 'Nothing written yet.',
  none: 'None',
  /** A day's net words, signed: +12, 0, −3. */
  signed: message('{net, number, ::sign-except-zero}', 'net'),
  folders: 'A folder’s words, and a target for a book, are in Compile (right-click a folder, Compile…).',
});
