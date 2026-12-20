// A code good once, for a minute, that a page trades for its hub's access code (0974): what the desktop app's Open in
// Browser gives the browser, in the address's fragment (`#once=…`), so that no lasting code is on the browser's command
// line, which other accounts on the computer can read. The hub makes it at the app's ask and answers the trade
// (core/host's once-codes.ts); the web page reads it and trades it (apps/web's once.ts). Its name is its own: a link's
// `#token=` is the access code itself, and the two are never read for each other.

/** Where the page trades a code for the access code: a POST of `{ code }`, answered `{ token }` or refused (401). */
export const ONCE_PATH = '/hub/api/once';

/** The fragment's name for it: `#once=<code>`. */
export const ONCE_PARAM = 'once';
