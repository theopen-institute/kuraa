// A feature's context is the same in every workspace of a page (0189): an answer
// asked of one is never given once another is open, and what an activation
// subscribed to is undone with it.
import { describe, expect, it } from 'vitest';
import { type CoreHost, type PageContext, type ToolService } from '@kuraa-writer/page-kit';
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
    const tools = { onChanged: sub('tools'), list: async () => ({ tools: [] }) };
    const none = () => () => undefined;
    const ctx = {
      onMessage: sub('message'), onContributions: sub('contributions'), onBudget: none, onMoment: none, onCredentialsChange: none,
      files: { onChange: sub('files') },
      window: { onPageAlone: sub('alone'), onCommandListChange: none, popover: none, dialog: none },
      drag: { item: sub('drag'), target: none, scroll: none, onDrag: none },
      you: { get: () => ({}), set: () => undefined, onChanged: sub('you') },
      settings: { onChanged: none },
      service: (name: string) => (name === 'kuraa.tools' ? tools : null),
      route: async () => null,
    } as unknown as PageContext;
    const t = trackedContext(ctx);
    t.ctx.onMessage(() => undefined);
    t.ctx.window.onPageAlone(() => undefined);
    t.ctx.files.onChange(() => undefined);
    t.ctx.onContributions(() => undefined);
    t.ctx.you.onChanged(() => undefined);
    t.ctx.drag.item({} as HTMLElement, { data: 'row' });
    const stopTools = t.ctx.service<ToolService>('kuraa.tools')!.onChanged(() => undefined);
    // Everything else is the context's own.
    expect(t.ctx.route).toBe(ctx.route);
    expect([...live].sort()).toEqual(['alone', 'contributions', 'drag', 'files', 'message', 'tools', 'you']);
    // One the feature stopped itself is not stopped again.
    stopTools();
    stopTools();
    t.undo();
    expect(live.size).toBe(0);
    expect(stopped).toBe(7);
  });

  it('gives a service as it is offered, never a copy of its own properties: a class’s methods, a getter read each time, a frozen one (1000 K10)', async () => {
    const stops: string[] = [];
    class Counter {
      #n = 0;
      get now() {
        return this.#n;
      }
      add() {
        return ++this.#n;
      }
      onAdded(fn: () => void) {
        void fn;
        return () => void stops.push('added');
      }
      async total() {
        return this.#n;
      }
    }
    const counter = new Counter();
    const frozen = Object.freeze({ list: async () => ({ tools: [] }), onChanged: () => () => void stops.push('tools') });
    const none = () => () => undefined;
    const ctx = {
      onMessage: none, onContributions: none, onBudget: none, onMoment: none, onCredentialsChange: none, files: { onChange: none },
      window: { onPageAlone: none, onCommandListChange: none, popover: none, dialog: none }, drag: { item: none, target: none, scroll: none, onDrag: none },
      you: { onChanged: none }, settings: { onChanged: none },
      service: (name: string) => (name === 'acme.counter' ? counter : name === 'kuraa.tools' ? frozen : null),
    } as unknown as PageContext;
    const t = trackedContext(ctx);
    const given = t.ctx.service<Counter>('acme.counter')!;
    expect(given.add()).toBe(1);
    expect(given.now).toBe(1);
    expect(given.add()).toBe(2);
    expect(given.now).toBe(2);
    expect(given.add).toBe(given.add);
    given.onAdded(() => undefined);
    t.ctx.service<ToolService>('kuraa.tools')!.onChanged(() => undefined);
    await expect(t.ctx.service<ToolService>('kuraa.tools')!.list()).resolves.toEqual({ tools: [] });
    t.undo();
    expect(stops.sort()).toEqual(['added', 'tools']);
    // And as the host's services are given, for this workspace only.
    const host = { renders: counter } as unknown as CoreHost;
    const services = servicesFor({ id: 'a' }, () => ({ requires: {}, uses: { 'kuraa.renders': '1.0' }, provides: {}, may: [] }), host, () => 1);
    const renders = services.renders as unknown as Counter;
    expect(renders.add()).toBe(3);
    expect(renders.now).toBe(3);
    await expect(renders.total()).resolves.toBe(3);
  });
});
