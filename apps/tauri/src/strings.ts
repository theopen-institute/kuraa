// The words of the updates window (pages/updates.html, drawn by update-view.ts),
// apart from the client's (core/client/src/strings.ts) and in the same plain
// words. The rest of the app's own words (its menus, its dialogs) are the shell's:
// src-tauri/src/strings.rs. British spelling.

/** Names as words: "Ada", "Ada and Bo", "Ada, Bo and Cy". */
const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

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
    /** Each server once, by its name, with the workspaces it holds here (0937): "the server kuraa.example.org (Notes and Book)". */
    heldDetail: (servers: readonly { server: string; workspace: string }[]) => {
      const by = new Map<string, string[]>();
      for (const s of servers) if (!by.get(s.server)?.includes(s.workspace)) by.set(s.server, [...(by.get(s.server) ?? []), s.workspace]);
      const named = list([...by].map(([server, ws]) => `${server} (${list(ws)})`));
      return by.size > 1
        ? `It can’t sync with the servers ${named}: they run an older Kuraa and don’t update themselves. Update the servers first, or those workspaces stop syncing with them. It installs anyway in a week.`
        : `It can’t sync with the server ${named}: it runs an older Kuraa and doesn’t update itself. Update the server first, or ${[...by.values()][0]!.length > 1 ? 'those workspaces stop' : 'that workspace stops'} syncing with it. It installs anyway in a week.`;
    },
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
