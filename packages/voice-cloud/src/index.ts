// Cloud voices (0254, step 4): services that read aloud with the person's own key, the text sent to them. A provider of
// read aloud (0427 §4): a person's feature whose person part contributes each service as a voice source
// (`read-aloud.voices`), each with its own credential (`elevenlabs`, `speechify`, entered on its page in Settings ›
// Components), which read aloud never holds; the services reached with the part's `fetch`, at the hosts each
// credential declares. One generic voice source (cloud.ts) over any service a provider module describes (provider.ts):
// a provider says only who it is, how a key is checked, its voices, and how a chunk is said; how its timing comes back
// is one of the shapes timing.ts reads. To add a service: a file in providers/, and its line below.
//
// Sealed (0426 §3): it imports only what the host shares, and its own files. It runs under Node and Bare (`runtimes`):
// the programs that start a host under Node pass it (@kuraa-writer/own-components/node), and the phone's too
// (0811; @kuraa-writer/own-components/bare, 0841).
import { contribute, defineHost, type PersonContext, type PersonPart } from '@kuraa-writer/host-kit';
import { VOICES } from '@kuraa-writer/read-aloud/contract';
import { cloudCredential, cloudVoices } from './cloud.js';
import type { CloudProvider } from './provider.js';
import { elevenlabs } from './providers/elevenlabs.js';
import { speechify } from './providers/speechify.js';

export { cloudCredential, cloudVoices, chunksOf, type CloudKey } from './cloud.js';
export { defineProvider, type CloudProvider, type Synthesized } from './provider.js';
export { http, serviceMessage, VoiceServiceError, type Http } from './http.js';
export { marksFrom, wordsOf, type Timing, type Mark } from './timing.js';
export { toPcm, joinPcm, fromBase64, type Audio, type Pcm } from './audio.js';
export { elevenlabs, speechify };

/**
 * The services offered, in the order they are listed. Speechify says nothing found of what it does with the text it
 * is sent: offered at the owner's word (0254), its consent saying so before anything is sent.
 */
export const PROVIDERS = [elevenlabs, speechify];

/** A person part contributing each service as a voice source, with its own key, read through `ctx` as it is needed. */
export function cloudPart(ctx: PersonContext, providers: CloudProvider[] = PROVIDERS): PersonPart {
  const keyOf = (p: CloudProvider) => async () => {
    const c = await ctx.credential(p.id);
    return c ? { secret: c.secret, account: { name: c.account.name } } : null;
  };
  return { contributes: providers.map((p) => contribute(VOICES, cloudVoices(p, { key: keyOf(p), fetchImpl: ctx.fetch as typeof fetch }))) };
}

/** A feature of cloud voices over these services: each one's key its credential, each a source of read aloud's. */
export function cloudFeature(id: string, providers: CloudProvider[]) {
  return defineHost({ id, credentials: providers.map((p) => cloudCredential(p)), person: (ctx) => cloudPart(ctx, providers) });
}

export const cloudVoicesFeature = cloudFeature('voice-cloud', PROVIDERS);

export default cloudVoicesFeature;
