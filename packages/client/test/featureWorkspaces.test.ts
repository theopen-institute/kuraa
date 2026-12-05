// A feature's context is the same in every workspace of a page (0189): an answer
// asked of one is never given once another is open, and what an activation
// subscribed to is undone with it.
import { describe, expect, it } from 'vitest';
import { type CoreHost, type FeatureClientContext } from '@kuraa/feature-kit/client';
import { forThisWorkspace, servicesFor, trackedContext, WorkspaceChanged } from '../src/features.js';

describe('a feature’s context across workspaces', () => {
  it('never gives an answer asked of one workspace once another is open', async () => {
    let current = 'a';
    let answer: (v: string) => void = () => undefined;
    const asked = forThisWorkspace(() => current, () => new Promise<string>((r) => { answer = r; }));
    current = 'b';
    answer('a’s ids');
    await expect(asked).rejects.toBeInstanceOf(WorkspaceChanged);
    await expect(forThisWorkspace(() => current, async () => 'b’s ids')).resolves.toBe('b’s ids');
  });

  it('refuses the host’s services’ answers that come once another workspace is open, and still those it did not say it uses', async () => {
    let current = 1;
    let answer: (v: unknown) => void = () => undefined;
    const host = { renders: { info: () => new Promise((r) => { answer = r; }), output: async () => 'now' }, tools: { list: async () => ({ tools: [] }) } } as unknown as CoreHost;
    const services = servicesFor({ id: 'a' }, () => ({ requires: {}, uses: { 'kuraa.renders': '1.0' }, provides: {}, may: [] }), host, () => current);
    const info = services.renders.info('notes.md');
    current = 2;
    answer({ formats: [] });
    await expect(info).rejects.toThrow(/Another workspace/);
    await expect(services.renders.output('notes.md', 'html')).resolves.toBe('now');
    expect(services.renders).toBe(services.renders);
    expect(() => services.tools).toThrow(/uses the host's tools without its manifest saying so/);
  });

  it('undoes, with an activation, every subscription made through its context, once', () => {
    const live = new Set<string>();
    let stopped = 0;
    const sub = (name: string) => () => {
      live.add(name);
      return () => {
        stopped++;
        live.delete(name);
      };
    };
    const ctx = {
      onMessage: sub('message'), onPageAlone: sub('alone'), onFilesChange: sub('files'), onContributions: sub('contributions'),
      you: { get: () => ({}), set: () => undefined, onChanged: sub('you') },
      host: { tools: { onChanged: sub('tools'), list: async () => ({ tools: [] }) } },
      request: async () => null,
    } as unknown as FeatureClientContext;
    const t = trackedContext(ctx);
    t.ctx.onMessage(() => undefined);
    t.ctx.onPageAlone(() => undefined);
    t.ctx.onFilesChange!(() => undefined);
    t.ctx.onContributions!(() => undefined);
    t.ctx.you.onChanged(() => undefined);
    const stopTools = t.ctx.host.tools.onChanged(() => undefined);
    // Everything else is the context's own.
    expect(t.ctx.request).toBe(ctx.request);
    expect([...live].sort()).toEqual(['alone', 'contributions', 'files', 'message', 'tools', 'you']);
    // One the feature stopped itself is not stopped again.
    stopTools();
    stopTools();
    t.undo();
    expect(live.size).toBe(0);
    expect(stopped).toBe(6);
  });
});
