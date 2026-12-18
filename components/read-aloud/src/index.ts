// Read aloud (docs/decisions/0254-read-aloud-and-voices.md): a document read aloud, the sentence and the word
// being said marked as they are said, a click moving the reading. The reading is its page part's (client.ts). Its host
// half is the broker of voices (0427 §4): its person part (./part.ts) reads the voice sources providers contribute
// (`read-aloud.voices`: Kokoro on this computer, cloud services with the person's own key) and offers them as its
// service (`read-aloud.speech`), where this host runs it for its person; its workspace part gives them to the page, for
// this workspace (named by its first commit, `kuraa.rendered`, for what the person said yes to there). Its routes,
// defined once in ./routes.ts (0417 §8):
//
//   GET  voices    { sources: [...as they stand: ready, what they would download, whether the person said yes to
//                  one sending this workspace's text away], voices: [...those ready] }
//   POST say       { source, voice, text, before?, after? } → { sampleRate, audio (16-bit mono PCM, base64), marks },
//                  as the shell's (JSON, not bytes: the audio comes with its rate and marks); `before` and `after`,
//                  the text around it (a voice that keeps its tone across)
//   POST fetch     { source }: fetch what it needs before it can speak; `voices` says how far it has come
//   POST consent   { source, yes }: the person says yes (or no) to a source's sending this workspace's text away
//
// It keeps nothing in the workspace: the speed and the voice chosen are each person's, in their browser; what a voice
// said, it keeps on this computer, in its own folder of the computer's cache (kept-passages.ts, 0298).
//
// Sealed (0426 §3): it imports only what the host and the page share, and its own files and dependencies.
// dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from elsewhere.
import { codeOfStatus, routeError, RouteError, type RouteAnswer, type RouteDef } from '@kuraa-writer/feature-kit';
import { defineHost, RENDERED_SERVICE, route, type RouteCall } from '@kuraa-writer/host-kit';
import { SPEECH, type Speech } from './contract.js';
import { sayKept } from './kept-passages.js';
import { readAloudPart } from './part.js';
import { CHOOSE, CONSENT, FETCH, SAY, VOICES } from './routes.js';

export { consentName, readAloudPart } from './part.js';

/** A passage longer than this is not one the reader asks for (they are a few sentences). */
const MAX_TEXT = 4000;
/** How much of the text around a passage is passed on. */
const AROUND = 1000;

/** A failure as a route says it: one carrying a status (the voices' refusals: not there, not said yes to) by it, else in words (422). */
function saidAs(e: unknown): RouteError {
  if (e instanceof RouteError) return e;
  const message = e instanceof Error ? e.message : String(e);
  const status = (e as { status?: unknown } | null)?.status;
  return typeof status === 'number' ? new RouteError(codeOfStatus(status), message, status) : routeError('unprocessable', message);
}

export const readAloudFeature = defineHost({
  id: 'read-aloud',
  person: (ctx) => readAloudPart(ctx),
  workspace(ctx) {
    const voices = () => ctx.service(SPEECH);
    /** This workspace, by its first commit: what the person said yes to here holds in every copy of it. */
    const workspace = async () => (await ctx.service(RENDERED_SERVICE)?.workspace()) ?? null;
    /** A route of the person's voices; refused where this host has none. */
    const served = <D extends RouteDef>(def: D, handle: (v: Speech, call: RouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>) =>
      route(def, async (call) => {
        const v = voices();
        if (!v) throw routeError('not-found', 'This host has no voices of its own.');
        try {
          return await handle(v, call);
        } catch (e) {
          throw saidAs(e);
        }
      });
    return {
      routes: [
        // A host that is not its person's own has none: the page reads with the system's.
        route(VOICES, async () => {
          const v = voices();
          if (!v) return { sources: [], voices: [] };
          try {
            return { sources: await v.sources(await workspace()), voices: await v.voices() };
          } catch (e) {
            throw saidAs(e);
          }
        }),
        served(SAY, async (v, { body }) => {
          if (body.text.length > MAX_TEXT) throw routeError('too-large', 'That is longer than a passage.');
          const around = body.before !== undefined || body.after !== undefined ? { before: (body.before ?? '').slice(-AROUND), after: (body.after ?? '').slice(0, AROUND) } : undefined;
          const said = await sayKept(ctx.cacheDir(), v, await workspace(), body.source, body.voice, body.text, around ? { around } : {}, (m) => ctx.log(m));
          return { sampleRate: said.sampleRate, audio: Buffer.from(said.pcm.buffer, said.pcm.byteOffset, said.pcm.byteLength).toString('base64'), marks: said.marks };
        }),
        served(CONSENT, async (v, { body }) => {
          const here = await workspace();
          if (!here) throw routeError('conflict', 'Nothing is committed in this workspace yet: say yes once it has a first commit.');
          await v.consent(here, body.source, body.yes);
          return { ok: true as const };
        }),
        served(FETCH, async (v, { body }) => {
          v.fetch(body.source);
          return { ok: true as const };
        }),
        served(CHOOSE, async (v, { body }) => {
          await v.choose(body.source, body.option);
          return { ok: true as const };
        }),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default readAloudFeature;
