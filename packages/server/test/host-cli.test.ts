// The host's command line (host-cli.ts: `pnpm host`, and a release's kuraa-host with no `server`), run as a program.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dirs: string[] = [];

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

async function until(cond: () => boolean | Promise<boolean>, ms = 10_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe('pnpm host', () => {
  it('with no folder flags serves your workspaces, in the settings’ folder for them, its list beside the settings', async () => {
    const base = temp('kuraa-cli-');
    const root = join(base, 'my workspaces');
    const settings = join(base, 'app', 'settings.json');
    mkdirSync(join(base, 'app'));
    writeFileSync(settings, JSON.stringify({ workspaces: root, runCode: false }));
    const child = spawn(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['packages/server/src/host-cli.ts', '--settings', settings, '--port', '0', '--token', 'cli-token'], {
      cwd: join(import.meta.dirname, '../../..'),
      env: { ...process.env },
    });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (out += d.toString()));
    try {
      await until(() => /url: +http/.test(out), 30_000, 'the host to start');
      expect(out).toContain(`workspaces: ${root}`);
      const url = /url: +(\S+)/.exec(out)![1]!;
      const res = await fetch(`${url}/hub/api/workspaces`, { headers: { authorization: 'Bearer cli-token', 'content-type': 'application/json' } });
      expect(await res.json()).toMatchObject({ canAdd: true, canOpenFolder: true, canChangeSettings: true });
      const made = await fetch(`${url}/hub/api/workspaces`, { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Thesis' }), headers: { authorization: 'Bearer cli-token', 'content-type': 'application/json' } });
      expect(made.status).toBe(201);
      expect(existsSync(join(root, 'thesis', '.git'))).toBe(true);
      expect(existsSync(join(base, 'app', 'host-workspaces.json'))).toBe(true);
      const view = (await (await fetch(`${url}/hub/api/settings`, { headers: { authorization: 'Bearer cli-token' } })).json()) as { settings: { runCode: boolean }; fromFlags: string[] };
      expect(view.settings.runCode).toBe(false);
      // KURAA_GIT, where the tests run with it (CI), gives gitProgram as a flag does (0283).
      expect(view.fromFlags.filter((k) => k !== 'gitProgram')).toEqual([]);
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => child.once('exit', r));
    }
  });

  it('as an installed service, never prints its access code into its log', async () => {
    const base = temp('kuraa-cli-service-');
    const dir = join(base, 'notes');
    mkdirSync(dir);
    const settings = join(base, 'settings.json');
    writeFileSync(settings, JSON.stringify({ runCode: false }));
    // Run as a release's service runs it (0311: release.ts tells the command line, host-released.ts).
    const asService = 'data:text/javascript,globalThis.kuraaServer={service:true,updateItself(){}}';
    const child = spawn(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['--import', asService, 'packages/server/src/host-cli.ts', '--dir', dir, '--init', '--settings', settings, '--port', '0', '--static', base], {
      cwd: join(import.meta.dirname, '../../..'),
      env: { ...process.env, KURAA_TOKEN: 'service-secret-token' },
    });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (out += d.toString()));
    try {
      await until(() => /git clone: /.test(out), 30_000, 'the host to start');
      expect(out).toContain('token:     KURAA_TOKEN in the service');
      expect(out).toContain('/?token=<token>');
      expect(out).not.toContain('service-secret-token');
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => child.once('exit', r));
    }
  });

  it('refuses an empty access code at start, as a service file with KURAA_TOKEN= left empty gives', () => {
    const r = (() => {
      try {
        // Its own settings, and a time to give up: started, it would run until stopped.
        const settings = join(temp('kuraa-empty-token-'), 'settings.json');
        execFileSync(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['packages/server/src/host-cli.ts', '--settings', settings, '--port', '0', '--host', '0.0.0.0'], {
          cwd: join(import.meta.dirname, '../../..'), encoding: 'utf8', stdio: 'pipe', env: { ...process.env, KURAA_TOKEN: '', KURAA_YOU: 'off' }, timeout: 30_000,
        });
        return { status: 0, stderr: '' };
      } catch (e) {
        return e as { status: number; stderr: string };
      }
    })();
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('The access code (--token, or KURAA_TOKEN) is empty');
  });

  it('refuses the flags that are gone, saying why', () => {
    const r = (() => {
      try {
        execFileSync(join(import.meta.dirname, '../../../node_modules/.bin/tsx'), ['packages/server/src/host-cli.ts', '--manage-person'], { cwd: join(import.meta.dirname, '../../..'), encoding: 'utf8', stdio: 'pipe' });
        return '';
      } catch (e) {
        return String((e as { stderr: string }).stderr);
      }
    })();
    expect(r).toContain('--manage-person is no longer needed');
  });
});
