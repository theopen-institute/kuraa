// The core's words said both by the page and by the host (0995 step 8): what keeps a workspace from syncing as it
// should (0377), the light's lines beside its name and in the workspaces' menu, and the system's notices of the red
// ones, which the host gives while no page is open. Made with `messages('core', …, 'syncTrouble')` (0269), so a
// language pack may give its plain strings; the page's `S.syncTrouble` is this table.
//
// Each line ends with what to do, or, where nothing here can be done, who does it or what happens by itself (0995).
// A server's trouble is said in full to whoever runs it (owner or admin): `yourServer…`; to others, whose it is.
import { messages } from '@kuraa-writer/language-kit';

const settingsYourServers = 'Settings › You › Your servers';
const stop = (error: string) => (/[.!?…]$/.test(error) ? '' : '.');

export const syncTroubleWords = messages('core', {
  /** Where to look said once (0924): not where the error says it already. */
  online: (error: string) => `Your personal backup did not sync: ${error}${stop(error)} Kuraa will try again${error.includes('Settings ›') ? '.' : '. If this lasts, check Settings › Connections › Personal backup.'}`,
  /** A failure that may pass, being tried again (0782): nothing to do yet. */
  onlineRetrying: (error: string) => `Your personal backup did not sync. Trying again: ${error}${stop(error)}`,
  removed: 'This device was removed from the workspace and no longer syncs. Ask an admin for a new invite link.',
  newer: (device: string) => `${device} runs a newer Kuraa. Update Kuraa here to sync with it.`,
  /** Every server apart, one on an older Kuraa (0995): one you run, yours to update; another's, whoever runs it. */
  yourServerOlder: (server: string) => `Your server ${server} runs an older Kuraa, so this device can’t sync with it. Update it in ${settingsYourServers}.`,
  serverOlder: (server: string) => `The server ${server} runs an older Kuraa. This device can’t sync with it until whoever runs it updates it.`,
  /**
   * Missing your work since it was first seen so (0890): not that it took nothing since, but not all of it. The
   * server, not a person's device on it (0920). People says it of the server in the same words (0995 step 3).
   */
  yourServerBehind: (server: string, since: string) => `Your server ${server} has been missing some of your work since ${since}. Check that it is running and up to date in ${settingsYourServers}.`,
  serverBehind: (server: string, since: string) => `The server ${server} has been missing some of your work since ${since}. Kuraa keeps sending it. If this lasts, tell whoever runs it.`,
  /** Its disk nearly full (0121, 0995 step 2): it takes in no one's work. */
  yourServerFull: (server: string) => `Your server ${server} has stopped taking in work: its disk is nearly full. Free space on the computer it runs on. ${settingsYourServers} shows what it keeps.`,
  serverFull: (server: string) => `The server ${server} has stopped taking in work: its disk is nearly full. Whoever runs it has to free space on it.`,
  /** No device connected for long, while online, where a server is among them (0995 step 4): what to check, not a guess. */
  noServer: (since: string) => `No server or other device has connected since ${since}. Check that this computer can reach the server. If it can, ask an admin whether this device is still in the workspace.`,
  keyAwaited: 'Some work shared with you can’t open here yet. It opens once someone else it is shared with is online.',
  /** This device has not its person's own key yet (1041): what gives it. */
  ownKeyAwaited: 'Waiting for another of your devices to be online once, or for your recovery key.',
  /** Their own key still to be named by their identity (1041), after an update or a device removed: where it is kept. */
  ownKeyOwedHere: 'Confirm it is you under Settings › You to finish updating your devices.',
  ownKeyOwedElsewhere: 'Waiting for the device that keeps your identity to be opened once.',
  ownKeyOwedServer: 'Sign in again under Settings › You to finish updating your devices.',
  /** Work held back for part of the workspace's policy no device online holds (0899, R2); `branch` null: work in a space. */
  policyAwaited: (device: string, branch: string | null, since: string) => `Work from ${device}${branch ? ` on ${branch}` : ''} has been waiting since ${since} for a permissions change to reach this device. It comes in once a device that has it is online.`,
  /** The light's words for what clicking it does. */
  more: 'Click to try again and see more.',
  /** A workspace not open: clicking its warning opens it. */
  open: 'Click to open it.',
}, 'syncTrouble');
