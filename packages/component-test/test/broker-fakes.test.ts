// The fakes of the core's hooks for brokers (0427 §5, H8a): a person part's points read and told, a part's downloads,
// a workspace part's file beside the person's keys, and the core's `kuraa.rendered`, each as the host has them.
import { describe, expect, it } from 'vitest';
import { contribute, defineHost, extensionPoint, RENDERED_SERVICE, servicesByName, type RenderedService } from '@kuraa-writer/host-kit';
import { fakeHostContext, fakePersonContext, fakeRendered } from '../src/fakes.js';

interface Kind {
  id: string;
}
const KINDS = extensionPoint<Kind>('acme.kinds', 1);

const broker = defineHost({
  id: 'acme.broker',
  downloads: [{ id: 'acme-model', label: 'A model', description: 'What it reads with.', version: '1', downloadBytes: 1, present: async () => null, fetch: async () => undefined, remove: async () => undefined }],
  person(ctx) {
    let told = 0;
    ctx.onContributions(() => void told++);
    return { services: { 'acme.broker.kinds': { kinds: () => ctx.contributions(KINDS).map((c) => c.value.id), told: () => told } } };
  },
});

describe('the fakes of the hooks brokers stand on (0427 §5)', () => {
  it('gives a person part what is contributed to its points, and tells it as that changes', () => {
    const ctx = fakePersonContext({ feature: broker, contributions: { 'acme.kinds': [{ from: 'acme.tablet', value: { id: 'tablet' } }] } });
    const part = broker.person!(ctx);
    const service = servicesByName(part.services)!['acme.broker.kinds'] as { kinds(): string[]; told(): number };
    expect(service.kinds()).toEqual(['tablet']);
    ctx.setContributions('acme.kinds', []);
    expect([service.kinds(), service.told()]).toEqual([[], 1]);
    // A provider's part, as a test makes one: its contribution read where the part returns it.
    const provider = defineHost({ id: 'acme.tablet', person: () => ({ contributes: [contribute(KINDS, { id: 'tablet' })] }) });
    expect(provider.person!(fakePersonContext({ feature: provider })).contributes?.map((c) => c.point.id)).toEqual(['acme.kinds']);
  });

  it('fetches nothing for a download, records it, refuses one unavailable or undeclared', async () => {
    const ctx = fakePersonContext({ feature: broker });
    const d = ctx.download('acme-model');
    expect((await d.state()).state).toBe('absent');
    await d.fetch();
    expect([(await d.state()).state, ctx.fetchedDownloads]).toEqual(['ready', ['acme-model']]);
    ctx.setDownload('acme-model', { unavailable: 'Nothing is fetched on a phone.' });
    await expect(ctx.download('acme-model').fetch()).rejects.toThrow('Nothing is fetched on a phone.');
    expect(() => ctx.download('other')).toThrow('does not declare');
  });

  it('keeps a workspace part’s file beside the person’s keys apart from the workspace’s, and none where nobody’s is kept', async () => {
    const host = fakeHostContext({ yours: { consent: 'yes' } });
    expect(await host.kept('consent', { yours: true })?.read()).toBe('yes');
    await host.kept('consent', { yours: true })?.write('still');
    expect(await host.kept('consent').read()).toBeNull();
    expect(host.yoursFiles?.get('consent')).toBe('still');
    expect(() => host.kept('Not One', { yours: true })).toThrow('not a name');
    const none = fakeHostContext({ yours: null });
    expect(none.kept('consent', { yours: true })).toBeNull();
  });

  it('gives a document’s PDF from kuraa.rendered, refused before it is rendered', async () => {
    const rendered = fakeRendered({ pdfs: { 'notes/paper.md': { pdf: new Uint8Array([37, 80, 68, 70]) } }, workspace: 'abc123', name: 'Thesis' });
    const host = fakeHostContext({ services: { [RENDERED_SERVICE.id]: rendered } });
    const r = host.service<RenderedService>(RENDERED_SERVICE)!;
    expect(await r.pdf('notes/paper.md')).toMatchObject({ title: 'paper', workspace: 'Thesis', origin: { workspace: 'abc123', name: 'Thesis', path: 'notes/paper.md', commit: null } });
    await expect(r.pdf('other.md')).rejects.toThrow('Render it as a PDF first.');
    expect([await r.workspace(), rendered.asked]).toEqual(['abc123', ['notes/paper.md', 'other.md']]);
  });
});
