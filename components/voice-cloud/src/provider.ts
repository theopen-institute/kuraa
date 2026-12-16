// A cloud voice service, as little as it takes to add one (0254, step 4): who it is and what it says it does with
// what it is sent, how a key is checked, its voices, and how one chunk of text is said: the request, and its audio
// and timing as the service gives them. Everything else is the same for every service and done once (cloud.ts):
// the person's key, splitting a passage to what the service takes at once, retries, errors said in words, audio
// decoded and joined, and the timing turned into a mark at every word of the passage (timing.ts).
import type { VoiceInfo } from '@kuraa-writer/read-aloud/contract';
import type { Audio } from './audio.js';
import type { Http } from './http.js';
import type { Timing } from './timing.js';

/** One chunk said: its audio (PCM or WAV), and what the service said of when each part of it was said. */
export interface Synthesized {
  audio: Audio;
  timing: Timing;
}

export interface CloudProvider {
  /** Its id, as RUN_ID ('elevenlabs'). */
  id: string;
  /** What people call it ('ElevenLabs'): also who the text is sent to. */
  label: string;
  /** A sentence on what it is. */
  description: string;
  /** What it says it does with what it is sent: kept, learned from, for how long; or that it says nothing. */
  privacy: string;
  /** The key: what it is called, an example of one, and where to get one. */
  key: { label: string; placeholder?: string; help?: string };
  /** Characters it takes in one request, at most: a passage longer is said in chunks, split at sentences. */
  maxChars: number;
  /** Whether the person may let their key go to their other computers. */
  travels?: boolean;
  /** The hosts its requests go to (`api.elevenlabs.io`): the only ones the feature's parts reach for it (0417 §9). */
  hosts: string[];
  /** Check a key: the account's name and what it allows, in words. Throws (as `http` does) where it is refused. */
  account(http: Http, key: string): Promise<string>;
  /** The voices the key's account may use. */
  voices(http: Http, key: string): Promise<VoiceInfo[]>;
  /** Say one chunk (at most `maxChars`), with the text around it where the service can use it to keep its tone. */
  synthesize(http: Http, r: { key: string; voice: string; text: string; before: string; after: string }): Promise<Synthesized>;
}

/** A provider, checked as it is defined. */
export function defineProvider(p: CloudProvider): CloudProvider {
  if (!/^[a-z0-9][a-z0-9-]{0,40}(?:\.[a-z0-9][a-z0-9-]{0,40})?$/.test(p.id)) throw new Error(`A cloud voice needs an id of lower-case letters, digits and dashes, not "${p.id}".`);
  if (!(p.maxChars > 0)) throw new Error(`${p.label}: say how many characters it takes at once.`);
  if (!p.hosts?.length) throw new Error(`${p.label}: say which hosts its requests go to.`);
  return p;
}
