// Rendering from the browser: the Preview panel shows the document knitted in a
// Podman container, in a frame where nothing in it runs; ⇧⌘R renders what was
// just typed; Word is saved as a file, and the files it was made from as a zip. Skipped where Podman is not installed and running.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { podmanWorks } from '../../../components/env-podman/src/index.js';
import { E2E } from './env.js';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const DOC = [
  '---',
  'title: "Tidal report"',
  '---',
  '',
  '# Results',
  '',
  'The answer is `r 6 * 7`.',
  '',
  '<script>document.body.append("SCRIPT RAN")</script>',
  '',
].join('\n');

test.skip(!podmanWorks(), 'Podman is not installed and running');

// Failed on Linux: what Podman and what it started were doing, attached (0.28.0's and 0.28.1's candidates: the render
// after the R image's build, then every podman command, waited for ever, and the runner's report said no more).
test.afterEach(async ({ page }, info) => {
  if (info.status === info.expectedStatus || process.platform !== 'linux') return;
  const said = (cmd: string, args: string[]) => {
    try {
      return execFileSync(cmd, args, { encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string; message: string };
      return `(${err.message.split('\n')[0]})\n${err.stdout ?? ''}${err.stderr ?? ''}`;
    }
  };
  const status = await page.getByTestId('render-status').textContent({ timeout: 2_000 }).catch(() => '(none shown)');
  const body = [
    `render status: ${status}`,
    '== processes', said('ps', ['-eo', 'pid,ppid,pgid,stat,etime,args', '--forest']).split('\n').filter((l) => /podman|conmon|crun|runc|catatonit|slirp|pasta|Rscript|buildah|PID/.test(l)).join('\n'),
    '== podman ps -a', said('podman', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.Status}} {{.Labels}}']),
    '== podman info', said('podman', ['info', '--format', '{{.Host.Arch}} {{.Store.GraphDriverName}}']),
  ].join('\n');
  await info.attach('podman, at the failure', { body, contentType: 'text/plain' });
  console.log(body);
});

test('the Preview panel renders the document as it is now, and saves Word', async ({ page }) => {
  test.setTimeout(600_000);
  const path = `runs/render-${Date.now().toString(36)}.Rmd`;
  const res = await fetch(`${E2E.url}/api/files`, {
    method: 'POST',
    headers: { authorization: `Bearer ${E2E.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ path, content: DOC }),
  });
  expect(res.status).toBe(201);
  await page.goto(`/?token=${E2E.token}&name=Renderer&email=r%40example.org`);
  await page.getByTestId(`file:${path}`).click();
  await expect(page.getByTestId('status')).toContainText('Connected');

  await page.getByTestId('document-menu-button').click();
  await page.getByTestId('menu-export').click();
  const panel = page.getByTestId('preview-panel');
  await expect(panel.getByTestId('render-status')).toContainText('Rendered to HTML.', { timeout: 240_000 });
  const frame = page.getByTestId('render-frame');
  await expect(frame).toHaveAttribute('sandbox', '');
  const body = page.frameLocator('[data-testid="render-frame"]').locator('body');
  await expect(body).toContainText('The answer is 42.');
  // Nothing in the document runs in the app.
  await expect(body).not.toContainText('SCRIPT RAN');

  // Typed a moment ago (Export closed: a dialog, 0816), rendered as ⇧⌘R opens it again.
  await panel.getByTestId('preview-close').click();
  await page.getByTestId('editor').locator('p', { hasText: 'The answer is' }).click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.type(' Typed just now.');
  await page.keyboard.press(`${MOD}+Shift+R`);
  await expect(body).toContainText('Typed just now.', { timeout: 120_000 });

  // Word, saved as a file named after the document.
  const download = page.waitForEvent('download', { timeout: 120_000 });
  await panel.getByTestId('save-docx').click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(path.slice(path.lastIndexOf('/') + 1).replace(/\.Rmd$/, '.docx'));

  // The files it was made from (0081), as they were, in a zip: the document with what was typed.
  const zipped = page.waitForEvent('download', { timeout: 60_000 });
  await panel.getByTestId('render-made-from').click();
  const zip = await zipped;
  expect(zip.suggestedFilename()).toBe(path.slice(path.lastIndexOf('/') + 1).replace(/\.Rmd$/, '-docx-made-from.zip'));
  const inside = execFileSync('unzip', ['-p', await zip.path(), `${zip.suggestedFilename().replace(/\.zip$/, '')}/${path}`], { encoding: 'utf8' });
  expect(inside).toContain('Typed just now.');

  // A failure says why, with the log behind Details.
  await panel.getByTestId('preview-close').click();
  await page.getByTestId('editor').locator('p', { hasText: 'The answer is' }).click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End');
  await page.keyboard.type(' `r stop("no tide data")`');
  await page.keyboard.press(`${MOD}+Shift+R`);
  await expect(panel.getByTestId('render-status')).toContainText('no tide data', { timeout: 120_000 });
  await panel.getByText('Details').click();
  await expect(panel.getByTestId('render-log')).toBeVisible();

  // Nothing was written beside the document: nothing named after it (what other specs left in runs/ is theirs, a PDF of
  // read-aloud.spec's not yet committed, say).
  const stem = path.replace(/\.Rmd$/, '');
  const beside = execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'runs'], { cwd: E2E.dir, encoding: 'utf8' }).split('\n').filter((l) => l.includes(stem));
  expect(beside.filter((l) => /\.(html|docx|pdf)$/.test(l))).toEqual([]);
});
