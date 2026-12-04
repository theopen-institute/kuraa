// Running code (docs/decisions/0092-running-code-is-a-component.md): the open
// document's code session in its ⋯ menu (how it stands, Run all, Interrupt,
// Restart) and the workspace's packages (Packages…, and in Settings ›
// Workspace). Running a chunk from the document, and the session on the host,
// stay the core's (0011, 0019).
//
// Its host half shares the runs with the workspace's other devices (0058, 0062;
// 0319: on its shelf of each device's data, through the core's `runs`
// service): outputs.ts.
import { defineFeature } from '@kuraa/feature-kit/host';
import { RUNS_SERVICE, type RunsService } from '@kuraa/run-kit';
import { MAX_OUTPUTS_BYTES, SharedOutputs } from './outputs.js';

export { MAX_LIVE_BYTES, MAX_OUTPUTS_BYTES, MAX_SHARED_BYTES, OUTPUTS_SHELF, SharedOutputs, liveRun, readRun, type SharedOutputsDeps } from './outputs.js';

/**
 * How soon outputs are published, in ms (SharedOutputsDeps): after a first change, and at the least between two. For
 * tests, which make them longer to see what comes as it happens alone.
 */
export const outputTimings: { publishMs?: number; gapMs?: number } = {};

export const codeFeature = defineFeature({
  id: 'code',
  label: 'Running code',
  description: 'The document’s code session in its menu (Run all, Interrupt, Restart), the workspace’s packages, and runs shared with your other devices.',
  onByDefault: true,
  uses: [RUNS_SERVICE],
  deviceData: { maxBytes: MAX_OUTPUTS_BYTES },
  open(ctx) {
    const runs = ctx.service<RunsService>(RUNS_SERVICE);
    if (!runs || !ctx.deviceData) return {};
    const outputs = new SharedOutputs({
      shelf: ctx.deviceData,
      store: ctx.store,
      cached: () => runs.cached(),
      pending: (path) => runs.pending(path),
      forget: (ids) => runs.forget(ids),
      changed: (path, added, removed) => runs.changed(path, added, removed),
      log: (m) => ctx.log(m),
      ...outputTimings,
    });
    const stops = [
      runs.onCacheChanged(() => outputs.publish()),
      runs.onRun((run) => outputs.ran(run)),
      runs.share(outputs),
    ];
    void outputs.start().catch((e: Error) => ctx.log(`outputs: could not start: ${e.message}`));
    return {
      close() {
        for (const stop of stops) stop();
        outputs.close();
      },
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default codeFeature;
