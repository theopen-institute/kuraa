// Whose the desktop app's windows are (0479), said to the shell ready-made (0613 §4.9; people.rs derived them before):
// each person by the tag the system is told whose a thing is by (`personTag`, 0391 step 3) and their window's label
// (`person-<tag>`); and for someone beside the window's person whose hub runs, the page their window loads: their hub's
// own, told how to connect as the main window's page is (shell.rs: `kuraa-shell`, and the connection in the fragment).
import { personTag } from '@kuraa-writer/host';

/** What a person's window's label starts with (people.rs's PREFIX). */
export const PERSON_WINDOW = 'person-';

/**
 * Someone kept on this computer as the shell is told them: their folder, tag and window; `first`, the device's first
 * person, by the tag they had before they had a folder of their own (0704: `first`), which their hub's notifications say.
 */
export function personWindow(folder: string, first = false): { folder: string; tag: string; window: string } {
  const tag = personTag(first ? '' : folder);
  return { folder, tag, window: `${PERSON_WINDOW}${tag}` };
}

/** The page a person's window loads: their hub's, at its address (`url`), told its access code. */
export function personPage(url: string, token: string): string {
  const at = new URL(`${url.replace(/\/+$/, '')}/`);
  at.searchParams.set('kuraa-shell', '1');
  const config = { hostUrl: url, token, name: '', email: '', managesHost: true };
  at.hash = `kuraa-config=${Buffer.from(JSON.stringify(config)).toString('base64url')}`;
  return at.toString();
}

/** A person's hub as the shell is told it: its address, and the page their window loads. */
export const personHub = (h: { url: string; token: string }): { url: string; page: string } => ({ url: h.url, page: personPage(h.url, h.token) });
