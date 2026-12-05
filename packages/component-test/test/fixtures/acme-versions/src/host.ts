// A component whose manifest says less than its code uses (kuraa-component check's test, 0403 step 6): onMemoryLow is
// feature 4.15, and the runs service is not named.
import { defineFeature } from '@kuraa/feature-kit/host';
import { RUNS_SERVICE, type RunsService } from '@kuraa/run-kit/code';

export default defineFeature({
  id: 'acme.versions',
  label: 'Versions',
  open: (ctx) => {
    const stop = ctx.onMemoryLow(() => ctx.service<RunsService>(RUNS_SERVICE));
    return { close: stop };
  },
});
