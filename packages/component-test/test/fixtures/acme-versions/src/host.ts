// A component whose manifest says less than its code uses (kuraa-component check's test, 0403 step 6): its page half
// uses the window (feature 4.22), and the runs service is not named. onMemoryLow is kuraa.host 5.0's, asking nothing.
import { defineHost } from '@kuraa/feature-kit/host';
import { RUNS_SERVICE, type RunsService } from '@kuraa/run-kit/code';

export default defineHost({
  id: 'acme.versions',
  workspace: (ctx) => {
    const stop = ctx.onMemoryLow(() => ctx.service<RunsService>(RUNS_SERVICE));
    return { close: stop };
  },
});
