// What a release tells the host's command line (cli.ts) when it runs it as a host, not as a server (0311): the server
// package's release.ts puts it on globalThis before importing cli.ts. Installing and updating a release are the
// server package's (selfupdate.ts there): the host knows only whether it runs as a service, and how to update itself.

/** A release running the host's command line. */
export interface ReleasedHost {
  /** Run as an installed service, its output a log: its access code never printed there. */
  service: boolean;
  /** With --auto-update: look for releases and put each in place, then call `restart` for the service to start it. */
  updateItself(o: { log: (m: string) => void; restart: () => void }): void;
}

/** The release running this command line, if one is (none from the repository: pnpm dev, tests). */
export const releasedHost = (): ReleasedHost | null => (globalThis as { kuraaServer?: ReleasedHost }).kuraaServer ?? null;
