// A component whose manifest says less than its code uses (kuraa-component check's test, 0403 step 6): its page part
// clears notifications (platform.notify 1.1), and the runs service is not named; it deletes a file, which its manifest's "may"
// does not say, and says it may notify, which it never does. onMemoryLow is kuraa.host 5.0's, asking nothing.
import { defineHost } from '@kuraa-writer/feature-kit/host';
import { RUNS_SERVICE, type RunsService } from '@kuraa-writer/run-kit/code';

export default defineHost({
  id: 'acme.versions',
  workspace: (ctx) => {
    const stop = ctx.onMemoryLow(() => ctx.service<RunsService>(RUNS_SERVICE));
    return { close: () => (stop(), void ctx.write('old.md', null)) };
  },
});
