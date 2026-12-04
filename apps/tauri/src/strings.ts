// The words of the updates window (pages/updates.html, drawn by update-view.ts),
// apart from the client's (packages/client/src/strings.ts) and in the same plain
// words. The rest of the app's own words (its menus, its dialogs) are the shell's:
// src-tauri/src/strings.rs. British spelling.

export const D = {
  updates: {
    title: 'Updates',
    checking: 'Looking for a newer version of Kuraa…',
    latest: (version: string) => `Kuraa ${version} is the latest version.`,
    downloading: (version: string) => `Downloading Kuraa ${version}…`,
    starting: 'Starting the download…',
    /** How far a download has come: 12 MB of 98 MB · 4.1 MB a second. */
    progress: (done: string, total: string, speed: string | null) => `${done} of ${total}${speed ? ` · ${speed} a second` : ''}`,
    ready: (version: string) => `Kuraa ${version} is ready.`,
    readyDetail: 'Restart now to use it, or it is put in place when Kuraa next starts.',
    /** A release held for servers it would leave behind (0293). */
    held: (version: string) => `Kuraa ${version} is out.`,
    heldDetail: (servers: string, many: boolean) =>
      `It would no longer sync with ${servers} until ${many ? 'those servers are' : 'that server is'} updated. Update anyway, or wait for ${many ? 'them' : 'it'}: after a week it updates as usual.`,
    /** A server, as the warning names it: hub (Notes, 0.19.2). */
    server: (name: string, workspace: string, release: string | null) => `${name} (${workspace}${release ? `, ${release}` : ''})`,
    anyway: 'Update Anyway',
    /** A release not downloaded on its own while the device saves data (0379). */
    waitingDetail: 'It was not downloaded, as this device is saving data (a costly network, such as a phone’s hotspot, or Low Data Mode). Download it now, or it downloads once the network costs nothing.',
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
