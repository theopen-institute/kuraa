// What starting programs does here, as the host and a run component's engine (env-podman) start them (0366): run by
// bare.test.ts under Node (Node's child_process) and under Bare (Node's names filled from bare-subprocess,
// src/child-process.ts), each saying on one line, as JSON, what it saw, to be the same. KURAA_PROBE_NODE is a Node to
// start, with a script, as the program (everywhere, and as Windows has no sh).
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const NODE = process.env.KURAA_PROBE_NODE!;
const run = promisify(execFile);
const saw: Record<string, unknown> = {};
const fields = (e: unknown, ...names: string[]) => Object.fromEntries(names.map((n) => [n, (e as Record<string, unknown>)[n] ?? null]));

// (Bundled as CommonJS for Bare: no await at the top.)
async function main(): Promise<void> {
  const ok = await run(NODE, ['-e', 'process.stdout.write("out"); process.stderr.write("err")']);
  saw.ran = { stdout: ok.stdout, stderr: ok.stderr };
  saw.failed = await run(NODE, ['-e', 'process.stdout.write("o"); process.exit(3)']).then(() => null, (e) => fields(e, 'code', 'killed', 'signal', 'stdout'));
  saw.missing = await run('/no/such/program', []).then(() => null, (e) => fields(e, 'code', 'syscall', 'path'));
  saw.timedOut = await run(NODE, ['-e', 'setTimeout(() => {}, 10000)'], { timeout: 200 }).then(() => null, (e) => fields(e, 'killed', 'signal'));
  saw.bytes = await new Promise((resolve) => execFile(NODE, ['-e', 'process.stdout.write("b")'], { encoding: 'buffer' }, (e, stdout) => resolve(!e && Buffer.isBuffer(stdout) && stdout.toString())));

  saw.sync = execFileSync(NODE, ['-e', 'process.stdout.write("said")'], { encoding: 'utf8' });
  saw.syncQuiet = execFileSync(NODE, ['-e', 'process.stdout.write("said")'], { stdio: 'ignore' }) ?? null;
  const thrown = (f: () => unknown, ...names: string[]) => {
    try {
      f();
      return null;
    } catch (e) {
      return fields(e, ...names);
    }
  };
  saw.syncFailed = thrown(() => execFileSync(NODE, ['-e', 'process.exit(2)'], { stdio: 'ignore' }), 'status', 'signal');
  saw.syncMissing = thrown(() => execFileSync('/no/such/program', [], { stdio: 'ignore' }), 'code');

  // Talked to: what it is given, said back.
  saw.echoed = await new Promise((resolve) => {
    const child = spawn(NODE, ['-e', 'process.stdin.pipe(process.stdout)'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d: string) => (out += d));
    child.on('close', (code) => resolve({ out, code }));
    child.stdin.end('echoed');
  });
  // Not there: an error event, its streams there all the same.
  saw.spawnMissing = await new Promise((resolve) => {
    const child = spawn('/no/such/program', [], { stdio: ['pipe', 'pipe', 'pipe'] });
    child.on('error', (e) => resolve({ ...fields(e, 'code'), streams: !!child.stdout && !!child.stdin }));
  });
  // In a group of its own, ended with what it started (as env-podman ends a build): not on Windows, which has no groups.
  if (process.platform !== 'win32') {
    saw.group = await new Promise((resolve) => {
      const child = spawn(NODE, ['-e', `const c = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' }); console.log(c.pid); setTimeout(() => {}, 30000)`], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (d: string) => {
        out += d;
        if (!out.includes('\n')) return;
        const grandchild = Number(out.trim());
        process.kill(-child.pid!, 'SIGTERM');
        child.on('close', (code, signal) => {
          setTimeout(() => {
            let left: unknown = true;
            try {
              process.kill(grandchild, 0);
            } catch (e) {
              left = (e as NodeJS.ErrnoException).code;
            }
            resolve({ code, signal, grandchild: left });
          }, 200);
        });
      });
    });
  }
  // Whether a process is there, as callers ask it: by whether it throws (Bare's returns nothing, Node's true).
  saw.alive = (() => {
    try {
      process.kill(process.pid, 0);
      return 'there';
    } catch (e) {
      return (e as NodeJS.ErrnoException).code;
    }
  })();
  console.log(`PROBE ${JSON.stringify(saw)}`);
  process.exit(0);
}
void main();
