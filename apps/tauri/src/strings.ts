// The words of the updates window (pages/updates.html, drawn by update-view.ts),
// apart from the client's (core/client/src/strings.ts) and in the same plain
// words. The rest of the app's own words (its menus, its dialogs) are the shell's:
// src-tauri/src/strings.rs. British spelling.

export const D = {
  updates: {
    title: 'Updates',
    checking: 'Checking for updates…',
    latest: (version: string) => `Kuraa ${version} is the latest version.`,
    downloading: (version: string) => `Downloading Kuraa ${version}…`,
    starting: 'Starting the download…',
    /** How far a download has come: 12 MB of 98 MB · 4.1 MB a second. */
    progress: (done: string, total: string, speed: string | null) => `${done} of ${total}${speed ? ` · ${speed} a second` : ''}`,
    ready: (version: string) => `Kuraa ${version} is ready.`,
    readyDetail: 'Restart now, or it installs when Kuraa next starts.',
    /** A release held for servers it would leave behind (0293). */
    held: (version: string) => `Kuraa ${version} is out.`,
    heldDetail: (servers: string, many: boolean) =>
      `It won’t sync with ${servers} until ${many ? 'they are' : 'it is'} updated. It installs in a week anyway.`,
    /** A server, as the warning names it: hub (Notes, 0.19.2). */
    server: (name: string, workspace: string, release: string | null) => `${name} (${workspace}${release ? `, ${release}` : ''})`,
    anyway: 'Update Anyway',
    /** A release not downloaded on its own while the device saves data (0389). */
    waitingDetail: 'Not downloaded yet, to save data on this network.',
    download: 'Download Now',
    failedTitle: 'Could not update Kuraa.',
    off: (why: string) => `This copy of Kuraa does not update itself${why ? ` (${why})` : ''}.`,
    restart: 'Restart Now',
    /** Opens the release's notes in the browser; the window stays. */
    notes: 'Release Notes',
    /** The same, where the window shows the notes (0262): their page, on GitHub. */
    notesPage: 'View on GitHub',
    /** A release's heading where the window shows several releases' notes (0296). */
    version: (version: string) => `Kuraa ${version}`,
    later: 'Later',
    /** Closes the window; the download goes on, and the page says when it is ready. */
    hide: 'Hide',
    ok: 'OK',
  },
};
