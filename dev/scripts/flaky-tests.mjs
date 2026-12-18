// A vitest reporter (vitest.config.ts, in CI): each test that passed only when tried again (vitest's `retry`, 0341) is a
// warning on the run, as Playwright's flaky tests are (0188), to be fixed rather than left to the retry. The job's summary
// lists them too ("Flaky Tests", vitest's own github-actions reporter). A failure on every try fails as before.
import { relative } from 'node:path';
import process from 'node:process';

/** A workflow command's message: its own characters escaped. */
const escape = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

export default class FlakyTests {
  root = process.cwd();

  onInit(vitest) {
    this.root = vitest.config.root;
  }

  onTestCaseResult(test) {
    const d = test.diagnostic();
    if (!d?.flaky) return;
    const file = relative(this.root, test.module.moduleId);
    // What each try that failed said, and how long it ran: vitest's own output shows only the try that passed, and a
    // flake is fixed by knowing which wait ran out (0341).
    const failed = test.attempts().filter((a) => a.state === 'failed').map((a) => {
      const error = a.errors?.[0];
      const said = error ? (error.message ?? String(error)).split('\n')[0] : 'no error said';
      return `try ${a.retryIndex + 1} failed after ${Math.round(a.duration)} ms: ${said}`;
    });
    process.stdout.write(`::warning file=${file},title=Flaky test::${escape([`${test.fullName}: passed on try ${d.retryCount + 1}`, ...failed].join('\n'))}\n`);
  }
}
