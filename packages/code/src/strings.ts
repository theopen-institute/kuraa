// What Running code says (0092), in the client's voice (0044): moved with it from the client.
const rules = new Intl.PluralRules('en');
/** A count with its noun: count(3, 'row', 'rows') → '3 rows'. */
const count = (n: number, one: string, other: string): string => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

export const S = {
  session: { none: 'not started', starting: 'starting…', ready: 'ready', busy: 'running', stopped: 'stopped', failed: 'failed' } as Record<string, string>,
  notAvailable: (label: string) => `${label}: not available`,
  runAll: 'Run all',
  runAllTitle: 'Run every chunk, top to bottom',
  interrupt: 'Interrupt',
  interruptTitle: 'Interrupt, and drop queued runs',
  restart: 'Restart',
  restartTitle: 'A fresh session: everything defined so far is gone',
  packagesItem: 'Packages…',
  panel: 'Packages',
  settings: {
    label: 'Packages',
    about: 'The R packages this workspace’s documents use, recorded in the workspace.',
    none: 'Open a document that runs code to see the packages its language uses.',
  },
  packages: {
    title: (label: string) => `${label} packages`,
    toInstall: 'Packages to install',
    placeholder: 'dplyr, fixest@0.12.1, bioc::limma, owner/repo',
    installing: 'Installing…',
    install: 'Install',
    off: 'Installing packages is turned off on this host.',
    inWorkspace: 'In this workspace',
    noneYet: 'None installed yet. The environment’s own packages are available too.',
    removeTitle: (name: string) => `Remove ${name} from this workspace`,
    fromEnvironment: (n: number) => `From the environment (${n.toLocaleString()})`,
    environmentAbout: 'Part of the environment itself, and listed because this workspace uses them.',
    kept: 'The workspace keeps a list of its packages, so everyone who works on it gets the same ones. In a chunk, install.packages() works too.',
    keptDetails: 'The list is .kuraa/r-packages.json, saved with the workspace.',
  },
  common: { close: 'Close', remove: 'Remove', details: 'Details', loading: 'Loading…' },
  /** A chunk's run controls and output (0322, chunks.ts): moved with them from the client. */
  run: {
    run: '▶ Run',
    runTitle: (chunkKeys: string, lineKeys: string) => `Run this chunk (${chunkKeys}). ${lineKeys} runs the current line or selection.`,
    stop: 'Stop',
    stopTitle: 'Interrupt R, and drop queued runs',
    queued: 'Queued…',
    running: (secs: number) => `Running… ${secs > 0 ? `${secs} s` : ''}`,
    /** A run on another device of the workspace, waiting or under way there (0062). */
    queuedOn: (device: string) => `Queued on ${device}…`,
    runningOn: (device: string, secs: number) => `Running on ${device}… ${secs > 0 ? `${secs} s` : ''}`,
    /** Where a chunk run from here goes, where this device does not run it (0368). */
    runOn: (device: string) => `Runs on ${device}, which runs code for this device.`,
    /** Where a chunk run from here will go once that device is online (0368): it waits here till then. */
    waitsFor: (device: string) => `Runs on ${device} once it is online: it runs code for this device. Waits a day at most.`,
    waitingFor: (device: string) => `Waiting for ${device}…`,
    codeChanged: 'code changed since',
    codeChangedTitle: 'The chunk has been edited since this output was produced',
    clear: 'Clear this output',
    noOutput: 'No output.',
    plot: 'Plot',
    ranPart: 'Ran part · ',
    /** Where a run from another device of the workspace ran. */
    onDevice: (device: string) => `on ${device}`,
    rows: (shown: number, all: number, cols: number) => `${shown < all ? `${shown.toLocaleString()} of ` : ''}${count(all, 'row', 'rows')} · ${count(cols, 'column', 'columns')}`,
  },
  /** The shortcuts sheet's lines for a chunk's run keys (moved from the client's with them). */
  help: { group: 'Code chunks', runChunk: 'Run the chunk', runLine: 'Run the line or selection' },
  /** Whether code ran on the chunks above as they now read (0320, behind.ts): moved with it from the client. */
  behind: {
    chunkLabel: (label: string) => `chunk “${label}”`,
    chunkIndex: (n: number) => `chunk ${n}`,
    changed: (name: string) => `${name} changed since`,
    notRun: (name: string) => `ran without ${name}`,
    incomplete: (name: string) => `${name} had not run in full`,
    markerTitle: (name: string, why: 'not-run' | 'changed' | 'incomplete') =>
      `This output was produced before ${name} ${why === 'not-run' ? 'had run' : why === 'changed' ? 'was last edited' : 'had run in full'}, so it may not match the code above. Run the chunks above and this one again to bring it up to date.`,
    runAbove: 'Run above',
    rebuildAbove: 'Rebuild above',
    runAboveTitle: (n: number) => `Nothing has run in this session yet: run ${n === 1 ? 'the chunk above' : `the ${n} chunks above`}, so this chunk has what they define.`,
    rebuildTitle: (name: string, why: 'not-run' | 'changed' | 'incomplete', n: number) => {
      const reason = why === 'not-run' ? `${name} has not run in this session`
        : why === 'changed' ? `${name} has changed since it ran in this session`
          : `${name} did not run in full`;
      return `${reason[0]!.toUpperCase()}${reason.slice(1)}: run ${n === 1 ? 'it' : `it and the ${n - 1} below it`} again, so this chunk sees the code above as it now reads.`;
    },
  },
};
