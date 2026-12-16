// What this device offers to do (0368), made in the sync core (0792 R2) from what its host's runner can do now
// (SyncRunner): apart from offers.ts, which reads what the others say and takes nothing of the host's ports.
import type { Offer, OfferedFor } from './offers.js';
import type { SyncRunner } from './sync-host.js';

/**
 * What a host can do now, offered to `forWhom` (0368): the renderers that need no environment, each to the formats it
 * can make here; and, where code runs and that place is there and sandboxed, the engines' renders and their chunks.
 * Never typed in by anyone: a program that goes (Podman stopped) takes its offer with it. For whom (`for`): as its
 * operator says. Runs, and renders that run code: `runFor` (nobody by default). Renders that run none: `renderFor` (its
 * own person's devices by default). Offered to nobody, it is still said, so the others can say who could do what they
 * cannot.
 */
export async function offersHere(runner: Pick<SyncRunner, 'standaloneRenderers' | 'enabled' | 'describe' | 'engineRenderers'>, forWhom: { render: OfferedFor; run: OfferedFor } = { render: 'nobody', run: 'nobody' }): Promise<Offer[]> {
  const out: Offer[] = [];
  for (const r of runner.standaloneRenderers) {
    const formats: string[] = [];
    for (const f of r.formats) if (!(await r.unavailable(f).catch(() => 'failed'))) formats.push(f);
    if (formats.length && r.extensions.length) out.push({ work: 'render', extensions: r.extensions.map((e) => e.toLowerCase()), formats, code: false, for: forWhom.render });
  }
  if (!runner.enabled) return out;
  const { environment, engines } = await runner.describe();
  // Only where code runs is there now, and sandboxed: code run for another device never runs unsandboxed (0018, 0368).
  if (!environment?.available || !environment.sandboxed) return out;
  for (const { renderer } of runner.engineRenderers) {
    if (renderer.extensions.length && renderer.formats.length) out.push({ work: 'render', extensions: renderer.extensions.map((e) => e.toLowerCase()), formats: [...renderer.formats], code: true, for: forWhom.run });
  }
  const running = engines.filter((e) => e.handles.length).map((e) => ({ id: e.id, label: e.label, handles: e.handles.map((h) => h.toLowerCase()) }));
  if (running.length) out.push({ work: 'run', engines: running, environment: { id: environment.id, label: environment.label }, for: forWhom.run });
  return out;
}
