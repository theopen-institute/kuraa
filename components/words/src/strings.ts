// Word counts' words, in English: the language chosen in Settings › You where a pack gives them (0269). Messages
// that take values are ICU MessageFormat (`{net, number, ::sign-except-zero}`: +12, 0, −3).
import { message, messages } from '@kuraa-writer/language-kit';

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
  documentTargetAbout: 'Shared with everyone who opens it.',
  noHeader: 'This kind of document can’t have a target.',
  todayTitle: 'Today',
  net: 'net',
  added: 'added',
  netAbout: 'Net is the change in length. Added counts every word written, rewrites too.',
  dayTarget: 'Target for a day, in words added',
  dayAbout: 'Counted on all your devices.',
  daysTitle: 'The last seven days',
  everyone: 'Everyone today',
  you: ' (you)',
  noDays: 'Nothing written yet.',
  none: 'None',
  /** A day's net words, signed: +12, 0, −3. */
  signed: message('{net, number, ::sign-except-zero}', 'net'),
  folders: 'For a folder’s words, right-click it and choose Export….',
});
