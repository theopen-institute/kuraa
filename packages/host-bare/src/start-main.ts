// main.ts (the host of one workspace, as measure.ts starts it) with its CPU profiled (profiled.ts), from before the
// host's code is evaluated: to serving with KURAA_PROFILE_EXIT=1 (the profile written, the process ended); else until
// a file named as the profile with `.stop` after it appears (profile.ts's measureprofile makes it once its requests are
// done), the host going on. And the time to each mark (`KURAA_MARK <what> <Date.now()>`, which profile.ts sets beside
// when it started the process): this file running, the host's code evaluated, serving.
import { existsSync } from 'node:fs';
import { profiled } from './profiled.js';

const mark = (what: string) => console.log(`KURAA_MARK ${what} ${Date.now()}`);

async function main(): Promise<void> {
  mark('entry');
  const stop = await profiled();
  const log = console.log;
  const exit = process.env.KURAA_PROFILE_EXIT === '1';
  console.log = (...a: unknown[]) => {
    if (typeof a[0] === 'string' && a[0].startsWith('KURAA_READY')) {
      mark('serving');
      if (!exit) return log(...a);
      void stop().then(() => {
        log(...a);
        process.exit(0);
      });
      return;
    }
    log(...a);
  };
  const file = process.env.KURAA_PROFILE;
  if (file && !exit) {
    const poll = setInterval(() => {
      if (!existsSync(`${file}.stop`)) return;
      clearInterval(poll);
      void stop().then(() => log('KURAA_PROFILED'));
    }, 100);
  }
  await import('./main.js');
  mark('evaluated');
}

void main();
