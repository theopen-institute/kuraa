// What Running code says (0092), in the client's voice (0044): moved with it from the client.
const rules = new Intl.PluralRules('en');
/** A count with its noun: count(3, 'row', 'rows') → '3 rows'. */
const count = (n: number, one: string, other: string): string => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

export const S = {
  /** What runs the code, where no engine's own name is known (the core's until 1000 M2). */
  engine: 'Code',
  cannotRun: 'Code cannot run here now.',
  outputsFailed: 'Could not load the outputs of the code chunks.',
  session: { none: 'not started', starting: 'starting…', ready: 'ready', busy: 'running', stopped: 'stopped', failed: 'failed' } as Record<string, string>,
  notAvailable: (label: string) => `${label}: not available`,
  runAll: 'Run all',
  runAllTitle: 'Run every chunk, top to bottom',
  interrupt: 'Interrupt',
  interruptTitle: 'Interrupt, and drop queued runs',
  restart: 'Restart',
  restartTitle: 'Start a fresh session, losing what is defined so far',
  packagesItem: 'Packages…',
  panel: 'Packages',
  settings: {
    label: 'Packages',
    about: 'The R packages this workspace’s documents use.',
    none: 'Open a document that runs code to see its packages.',
  },
  packages: {
    title: (label: string) => `${label} packages`,
    toInstall: 'Packages to install',
    placeholder: 'dplyr, fixest@0.12.1, bioc::limma, owner/repo',
    installing: 'Installing…',
    install: 'Install',
    off: 'Installing packages is off on this host.',
    inWorkspace: 'In this workspace',
    noneYet: 'None installed yet.',
    removeTitle: (name: string) => `Remove ${name} from this workspace`,
    fromEnvironment: (n: number) => `From the environment (${n.toLocaleString()})`,
  },
  common: { close: 'Close', remove: 'Remove', details: 'Details', loading: 'Loading…' },
  /** A chunk's run controls and output (0322, chunks.ts): moved with them from the client. */
  run: {
    run: '▶ Run',
    runTitle: (chunkKeys: string, lineKeys: string) => `Run this chunk (${chunkKeys}). ${lineKeys} runs the line or selection.`,
    stop: 'Stop',
    stopTitle: 'Interrupt, and drop queued runs',
    queued: 'Queued…',
    running: (secs: number) => `Running… ${secs > 0 ? `${secs} s` : ''}`,
    /** A run on another device of the workspace, waiting or under way there (0062). */
    queuedOn: (device: string) => `Queued on ${device}…`,
    runningOn: (device: string, secs: number) => `Running on ${device}… ${secs > 0 ? `${secs} s` : ''}`,
    /** Where a chunk run from here goes, where this device does not run it (0368). */
    runOn: (device: string) => `Runs on ${device}.`,
    /** Where a chunk run from here will go once that device is online (0368): it waits here till then. */
    waitsFor: (device: string) => `Runs on ${device} once it is online. Waits a day at most.`,
    waitingFor: (device: string) => `Waiting for ${device}…`,
    codeChanged: 'code changed since',
    codeChangedTitle: 'Edited since this output was made',
    clear: 'Clear this output',
    files: 'Files…',
    filesTitle: 'Files it was made from: a zip of the workspace’s files as it ran',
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
      `Made before ${name} ${why === 'not-run' ? 'had run' : why === 'changed' ? 'was last edited' : 'had run in full'}. Run the chunks above and this one again.`,
    runAbove: 'Run above',
    rebuildAbove: 'Rebuild above',
    runAboveTitle: (n: number) => `Run ${n === 1 ? 'the chunk above' : `the ${n} chunks above`} first`,
    rebuildTitle: (name: string, why: 'not-run' | 'changed' | 'incomplete', n: number) => {
      const reason = why === 'not-run' ? `${name} has not run`
        : why === 'changed' ? `${name} has changed since it ran`
          : `${name} did not run in full`;
      return `${reason[0]!.toUpperCase()}${reason.slice(1)}. Run ${n === 1 ? 'it' : `it and the ${n - 1} below it`} again.`;
    },
    /** Rebuild above from a state the session holds or keeps (0842): after a chunk (`after`), or a fresh session (null). */
    rebuildFromTitle: (n: number, after: string | null, _kept: boolean) =>
      `Run ${n === 1 ? 'the chunk above' : `the ${n} chunks above`} again, ${after === null ? 'in a fresh session' : `from after ${after}`}.`,
    aboveChanged: 'chunks above changed since',
    aboveChangedTitle: 'Made before the chunks above last changed. Run them and this one again.',
    optionsChanged: 'options changed since',
    optionsChangedTitle: 'Made before this chunk’s options changed. Run it again.',
    outOfOrder: 'ran out of order',
    outOfOrderTitle: 'Chunks above had run out of order, failed or been stopped. Rebuild above, then run it again.',
    /** Nothing but it and chunks below had run since the chunks above (1111): said more quietly than out of order. */
    ranAgain: 'run again',
    ranAgainTitle: 'It ran on what it or a chunk below had left. To be sure of it, rebuild above, then run it again.',
    /** Where Run starts, where not on what the session holds (0842): said in Run's title. */
    startsFresh: 'Runs in a fresh session.',
    startsKept: (name: string) => `Runs from after ${name}.`,
  },
  /** How a chunk's output stands (0842), beside Run. */
  standing: {
    fresh: 'Up to date.',
    again: (why: string) => `Run again. ${why}`,
    none: 'Not run yet.',
    old: (why: string) => `Out of date. ${why}`,
    partial: 'Only part of it ran.',
    failed: 'It failed or was stopped.',
    kept: 'kept',
    keptTitle: 'Chunks below start from here, without running those above again.',
    here: 'The session is here.',
  },
  runOutOfDate: (n: number) => `Run out of date (${n.toLocaleString()})`,
  runOutOfDateTitle: 'Run every chunk whose output is out of date',
};
