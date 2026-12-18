// Read aloud's routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client.ts, through ./voices.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** A voice source of the person's, as it stands (the contract's VoiceSourceState; the page's HostVoiceSource). */
const Source = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  sendsTo: z.string().optional(),
  privacy: z.string().optional(),
  consented: z.boolean().optional(),
  account: z.object({ name: z.string() }).nullable().optional(),
  languages: z.array(z.string()),
  ready: z.boolean(),
  unusable: z.string().nullable(),
  download: z.object({ bytes: z.number(), state: z.enum(['absent', 'downloading', 'ready', 'removing']), progress: z.string().optional(), error: z.string().optional() }).nullable(),
  choice: z.object({ label: z.string(), options: z.array(z.object({ id: z.string(), label: z.string(), about: z.string() })), chosen: z.string() }).optional(),
});

/** A voice ready to say, with its source's id. */
const Voice = z.object({
  id: z.string(),
  name: z.string(),
  language: z.string(),
  quality: z.enum(['default', 'enhanced', 'premium']),
  source: z.string(),
  languages: z.array(z.string()).optional(),
  needs: z.string().optional(),
});

/** The host's voice sources as they stand (ready, what they would download, whether the person said yes to one sending this workspace's text away), and the voices ready. */
export const VOICES = defineRoute({ method: 'GET', path: 'voices', reply: z.object({ sources: z.array(Source), voices: z.array(Voice) }) });

const SAY_WHAT = 'Say what, with which voice?';
const given = (words: string) => z.string(words).min(1, words);

/**
 * A passage said: its audio (16-bit mono PCM, little-endian, as base64), its sample rate, and its marks, as the
 * shell's (platform's SpokenPassage). JSON, not bytes: the audio comes with its rate and the word marks, read
 * together by one decoder for the host's voices and the system's.
 */
export const SAY = defineRoute({
  method: 'POST',
  path: 'say',
  // `before` and `after`, the text around it (a voice that keeps its tone across). A passage too long is refused by
  // the handler (413), not here.
  body: z.object({ source: given(SAY_WHAT), voice: given(SAY_WHAT), text: given(SAY_WHAT), before: z.string().optional(), after: z.string().optional() }),
  reply: z.object({
    sampleRate: z.number(),
    audio: z.string(),
    marks: z.array(z.object({ from: z.number(), to: z.number(), at: z.number(), kind: z.enum(['word', 'sentence']) })),
  }),
});

/** Fetch what a source needs before it can speak; `voices` says how far it has come. */
export const FETCH = defineRoute({ method: 'POST', path: 'fetch', body: z.object({ source: given('Fetch which voices?') }), reply: z.object({ ok: z.literal(true) }) });

const WHICH = 'Yes or no to which voice?';
/** The person says yes (or no) to a source's sending this workspace's text away. */
export const CONSENT = defineRoute({ method: 'POST', path: 'consent', body: z.object({ source: given(WHICH), yes: z.boolean(WHICH) }), reply: z.object({ ok: z.literal(true) }) });

const CHOOSE_WHAT = 'Choose which option, of which voices?';
/** The person chooses a source's option (its model, 0881); the host fetches what it needs, which `voices` follows. */
export const CHOOSE = defineRoute({ method: 'POST', path: 'choose', body: z.object({ source: given(CHOOSE_WHAT), option: given(CHOOSE_WHAT) }), reply: z.object({ ok: z.literal(true) }) });
