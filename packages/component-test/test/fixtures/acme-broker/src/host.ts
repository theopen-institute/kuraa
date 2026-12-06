// A broker, as 0427 §2 has one, on the core's hooks for it (H8a): its person part reads its providers' contributions
// and offers one service; its credential is kept in a seat too; it declares a download; its workspace part keeps a file
// beside the person's keys and asks for the core's `kuraa.rendered`. Each member is in kuraa.host 5.0, so its manifest
// needs no minor; the service it asks for by name, its manifest names.
import { defineHost, extensionPoint, RENDERED_SERVICE, type RenderedService } from '@kuraa-writer/feature-kit/host';

interface Kind {
  id: string;
}

const KINDS = extensionPoint<Kind>('acme.broker.kinds', 1);

export default defineHost({
  id: 'acme.broker',
  credentials: [{ name: 'pairing', label: 'One-time code', seat: true, check: async ({ secret }) => ({ credential: secret, account: { name: 'ana' } }) }],
  downloads: [{ id: 'acme-model', label: 'A model', description: 'What it reads with.', version: '1', downloadBytes: 1, present: async () => null, fetch: async () => undefined, remove: async () => undefined }],
  person: (ctx) => {
    const kinds = () => ctx.contributions(KINDS).map((c) => c.value.id);
    ctx.onContributions(() => void kinds());
    return { services: { 'acme.broker.things': { kinds, model: () => ctx.download('acme-model').state() } } };
  },
  workspace: (ctx) => {
    const consent = ctx.kept('consent', { yours: true });
    const rendered = ctx.service<RenderedService>(RENDERED_SERVICE);
    void consent?.read();
    void rendered?.workspace();
    return {};
  },
});
