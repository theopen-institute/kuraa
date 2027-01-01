// Running code's page part (0092; 0417 §3): the open document's code session in its ⋯ menu (how it stands, Run all,
// Interrupt, Restart, Packages…) (`shell.menus`), the Packages dialog (`shell.surfaces`, the dialog layer), a way to it
// in Settings › Components, in its row (`shell.settings`), and each chunk's run controls and output (0322, chunks.ts),
// with what is said beside one whose output or session misses the code above (0320, behind.ts). Since 1000 M2 the
// documents' runners are its own too (runners.ts, runner.ts), offered to the editor that finds a document's chunks
// (`code.runner`, contract.ts), asking the core's `kuraa.running`; the open document's session, for Settings and the
// Packages dialog, is asked of the core (`kuraa.code`), which knows which document is open, and asks this for it.
//
// Sealed (0426): it imports only what the page shares (the kit, Vue) and its own files; its look is its own (`styles`,
// from styles.css, every class it draws starting "code-", beside feature-ui's common ones), the chunks' controls and
// output it draws in the editor's code blocks among it. Its host half imports the kit and run-kit, which the host
// shares. dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { createApp } from 'vue';
import { KURAA_CODE_2, KURAA_RUNNING, CODE_RUN_KEYS, contribute, definePage, offer, SHELL_MENUS_2, SHELL_SETTINGS, SHELL_SURFACES_2, type CodeSession, type FeatureMenuEntry, type PageContext } from '@kuraa-writer/page-kit';
import PackagesPanel from './PackagesPanel.vue';
import { drawChunk } from './chunks.js';
import { CODE_RUNNER, type CodeRun } from './contract.js';
import { codeRunners } from './runners.js';
import { addChunkDrawer } from './session.js';
import { S } from './strings.js';
import STYLES from './styles.css?inline';

/** The Packages dialog's id; its command, `packages`. */
const PACKAGES = 'code.packages';

const swallow = (p: Promise<unknown>) => void p.catch(() => undefined);

/** The session's line, as the menu says it: "R ready · in a Podman container". */
function stateLine(session: CodeSession): FeatureMenuEntry {
  const st = session.status();
  const env = st.environment;
  const state = S.session[st.state] ?? st.state;
  const starting = st.state === 'starting' && st.message ? ` · ${st.message}` : '';
  const where = env ? ` · ${env.available ? env.label : S.notAvailable(env.label)}` : '';
  return {
    note: `${st.engine} ${state}${starting}${where}`,
    title: env?.message ?? '',
    testid: 'r-state',
    className: ['code-state', `code-state-${st.state}`, env && !env.sandboxed ? 'code-unsandboxed' : '', env && !env.available ? 'code-unavailable' : ''].filter(Boolean).join(' '),
  };
}

/** Settings › Components, in its row: the way to the packages, while a document that runs code is open. */
function mountSettings(el: HTMLElement, ctx: PageContext): () => void {
  const code = ctx.service(KURAA_CODE_2);
  let offChange: (() => void) | undefined;
  const draw = () => {
    offChange?.();
    const session = code.session();
    offChange = session?.onChange(() => drawOnly(session));
    drawOnly(session);
  };
  const drawOnly = (session: CodeSession | null) => {
    const engine = session?.status().packageEngine ?? null;
    const note = document.createElement('p');
    note.className = 'pref-note';
    note.textContent = engine ? S.settings.about : S.settings.none;
    const parts: HTMLElement[] = [note];
    if (engine) {
      const row = document.createElement('div');
      row.className = 'pref-row';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = S.packagesItem;
      button.dataset.testid = 'settings-packages';
      button.onclick = () => ctx.window.open(PACKAGES);
      row.append(button);
      parts.push(row);
    }
    el.replaceChildren(...parts);
  };
  draw();
  const offSession = code.onSession(draw);
  return () => {
    offChange?.();
    offSession();
    el.replaceChildren();
  };
}

export const codeClient = definePage('code', (ctx) => {
  // Each chunk's run controls and output, and whether they miss the code above as it reads (0320, 0322): its own, first.
  const stopChunks = addChunkDrawer((chunk) => drawChunk(chunk, (keys) => ctx.keyLabel(keys), (run) => void saveFiles(run)));
  /** The files a run's output was made from, saved where the person says (1155), as a render's are. */
  async function saveFiles(run: CodeRun) {
    const path = run.path;
    const running = ctx.service(KURAA_RUNNING);
    if (!path || !running) return;
    try {
      const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
      await ctx.platform('save')?.save({ name: `${name}-run-made-from.zip`, data: await running.madeFrom(path, run.id) });
    } catch (e) {
      ctx.notify(ctx.explain(e).text, 'warn');
    }
  }
  // Documents' runners (1000 M2), for the editor.
  const runners = codeRunners(ctx);
  return {
    styles: STYLES,
    services: [offer(CODE_RUNNER, runners.service)],
    contributes: [
      contribute(SHELL_SURFACES_2, {
        id: PACKAGES,
        label: S.panel,
        place: { layer: 'dialog' },
        about: 'document',
        opens: {},
        mount(element, surface) {
          const app = createApp(PackagesPanel, { ctx, surface });
          app.mount(element);
          return () => app.unmount();
        },
      }),
      contribute(SHELL_MENUS_2, {
        // The run keys are the core's, in a chunk's code, where this draws it.
        help: [
          { group: S.help.group, does: S.help.runChunk, keys: [CODE_RUN_KEYS.chunk] },
          { group: S.help.group, does: S.help.runLine, keys: [CODE_RUN_KEYS.line] },
        ],
        documentMenu(document) {
          const session = runners.service.session(document.path);
          const st = session?.status();
          if (!session || !st?.runnable) return [];
          const lines: FeatureMenuEntry[] = [stateLine(session)];
          // Where code cannot run now (Podman missing, say): why, and what to do, instead of a Run that fails.
          if (st.unavailable) lines.push({ note: st.unavailable, testid: 'run-unavailable', className: 'code-run-unavailable' });
          lines.push({ label: S.runAll, title: S.runAllTitle, testid: 'menu-run-all', disabled: !!st.unavailable, run: () => swallow(session.runAll()) });
          // What is out of date, run from the nearest state kept (0842), where the core offers it.
          if (session.runOutOfDate && st.outOfDate) lines.push({ label: S.runOutOfDate(st.outOfDate), title: S.runOutOfDateTitle, testid: 'menu-run-out-of-date', disabled: !!st.unavailable, run: () => swallow(session.runOutOfDate!()) });
          if (st.busy) lines.push({ label: S.interrupt, title: S.interruptTitle, testid: 'menu-interrupt', run: () => swallow(session.interrupt()) });
          if (st.state !== 'none') lines.push({ label: S.restart, title: S.restartTitle, testid: 'menu-restart', run: () => swallow(session.restart()) });
          if (st.packageEngine) lines.push({ command: 'packages', label: S.packagesItem, testid: 'menu-packages' });
          return lines;
        },
      }),
      contribute(SHELL_SETTINGS, { place: 'workspace', label: S.settings.label, inline: true, mount: (element) => mountSettings(element, ctx) }),
    ],
    close: () => {
      stopChunks();
      runners.stop();
    },
  };
});

export const clients = { code: codeClient };

// Its manifest's page module (0333): the feature's page part.
export default codeClient;
