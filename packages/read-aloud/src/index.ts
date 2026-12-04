// Read aloud (docs/decisions/0254-read-aloud-and-voices.md): a document read aloud, the sentence and the word
// being said marked as they are said, a click moving the reading. The reading is its client half's (client.ts); the
// host half gives the page the host's voices (the core's `voices` service: Kokoro on this computer, cloud services
// with the person's key), where this host is its person's own:
//
//   GET  voices    { sources: [...as they stand: ready, what they would download, whether the person said yes to
//                  one sending this workspace's text away], voices: [...those ready] }
//   POST say       { source, voice, text, before?, after? } → { sampleRate, audio (16-bit mono PCM, base64), marks },
//                  as the shell's; `before` and `after`, the text around it (a voice that keeps its tone across)
//   POST fetch     { source }: fetch what it needs before it can speak; `voices` says how far it has come
//   POST consent   { source, yes }: the person says yes (or no) to a source's sending this workspace's text away
//
// It keeps nothing in the workspace: the speed and the voice chosen are each person's, in their browser; what a voice
// said, it keeps on this computer, in its own folder of the computer's cache (kept-passages.ts, 0298).
import { defineFeature, type FeatureResponse, type FeatureRoute, type Json } from '@kuraa/feature-kit/host';
import { VOICES_SERVICE, type VoicesService } from '@kuraa/run-kit';
import { sayKept } from './kept-passages.js';

/** A passage longer than this is not one the reader asks for (they are a few sentences). */
const MAX_TEXT = 4000;
/** How much of the text around a passage is passed on. */
const AROUND = 1000;

const fail = (status: number, error: string): FeatureResponse => ({ status, body: { error } });
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

export const readAloudFeature = defineFeature({
  id: 'read-aloud',
  label: 'Read aloud',
  description: 'Reads a document aloud, each word marked as it is said; a click on a word goes there: ⌥⌘R, or the document’s ⋯ menu.',
  onByDefault: true,
  uses: [VOICES_SERVICE],
  open(ctx) {
    const voices = () => ctx.service<VoicesService>(VOICES_SERVICE);
    const route = (method: FeatureRoute['method'], path: string, handle: (v: VoicesService, body: Record<string, unknown>) => Promise<FeatureResponse>): FeatureRoute => ({
      method,
      path,
      handle: async (req) => {
        const v = voices();
        // A host that is not its person's own has none: the page reads with the system's.
        if (!v) return method === 'GET' ? { body: { sources: [], voices: [] } } : fail(404, 'This host has no voices of its own.');
        try {
          return await handle(v, (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}) as Record<string, unknown>);
        } catch (e) {
          const status = (e as { status?: unknown }).status;
          return fail(typeof status === 'number' ? status : 422, (e as Error).message);
        }
      },
    });
    return {
      routes: [
        route('GET', 'voices', async (v) => ({ body: { sources: (await v.sources()) as unknown as Json, voices: (await v.voices()) as unknown as Json } })),
        route('POST', 'say', async (v, b) => {
          const source = str(b.source);
          const voice = str(b.voice);
          const text = str(b.text);
          if (!source || !voice || !text) return fail(400, 'Say what, with which voice?');
          if (text.length > MAX_TEXT) return fail(413, 'That is longer than a passage.');
          const around = typeof b.before === 'string' || typeof b.after === 'string' ? { before: String(b.before ?? '').slice(-AROUND), after: String(b.after ?? '').slice(0, AROUND) } : undefined;
          const said = await sayKept(ctx.cacheDir(), v, source, voice, text, around ? { around } : {}, (m) => ctx.log(m));
          return { body: { sampleRate: said.sampleRate, audio: Buffer.from(said.pcm.buffer, said.pcm.byteOffset, said.pcm.byteLength).toString('base64'), marks: said.marks } };
        }),
        route('POST', 'consent', async (v, b) => {
          const source = str(b.source);
          if (!source || typeof b.yes !== 'boolean') return fail(400, 'Yes or no to which voice?');
          await v.consent(source, b.yes);
          return { body: { ok: true } };
        }),
        route('POST', 'fetch', async (v, b) => {
          const source = str(b.source);
          if (!source) return fail(400, 'Fetch which voices?');
          v.fetch(source);
          return { status: 202, body: { ok: true } };
        }),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default readAloudFeature;
