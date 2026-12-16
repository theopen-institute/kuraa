// ElevenLabs (0254, step 4): a time for every character of the text sent, over the text as sent, in the same answer
// as the audio (`/with-timestamps`), so every word is marked where it is. Multilingual v2, its most stable model for
// long reading; the text around each chunk sent with it (previous_text, next_text), so its tone carries on.
import type { VoiceInfo } from '@kuraa-writer/read-aloud/contract';
import { fromBase64 } from '../audio.js';
import { VoiceServiceError, type Http } from '../http.js';
import { defineProvider } from '../provider.js';

const API = 'https://api.elevenlabs.io';
const MODEL = 'eleven_multilingual_v2';
const RATE = 24_000;
/** The languages Multilingual v2 speaks, every voice of it. */
const MULTILINGUAL = ['en', 'ja', 'zh', 'de', 'hi', 'fr', 'ko', 'pt', 'it', 'es', 'id', 'nl', 'tr', 'fil', 'pl', 'sv', 'bg', 'ro', 'ar', 'cs', 'el', 'fi', 'hr', 'ms', 'sk', 'da', 'ta', 'uk', 'ru'];

const headers = (key: string) => ({ 'xi-api-key': key, 'content-type': 'application/json' });

interface Voice {
  voice_id: string;
  name?: string;
  /** 'premade' for ElevenLabs' own (default) voices; a person's own and the library's the others. */
  category?: string;
  /** Whether the key's account made it: not a library voice's copy. */
  is_owner?: boolean | null;
  /** A library voice's copy: 'copied' (or 'copied_disabled'). */
  sharing?: { status?: string } | null;
  labels?: Record<string, string>;
  verified_languages?: { language: string; model_id: string; locale?: string | null }[] | null;
}

/**
 * A voice of the Voice Library that the person added to their voices: not ElevenLabs' own, nor made by them. The free
 * plan cannot use those through the API: "Free users cannot use library voices via the API" (402).
 */
const fromLibrary = (v: Voice): boolean => v.category !== 'premade' && (v.is_owner === false || v.sharing?.status === 'copied' || v.sharing?.status === 'copied_disabled');

/** The key’s plan ('free', 'starter', …); null where it is not told (a key without the User permission). */
async function tier(h: Http, key: string): Promise<string | null> {
  try {
    return (await h.json<{ tier: string }>(`${API}/v1/user/subscription`, { headers: headers(key) })).tier;
  } catch {
    return null;
  }
}

export const elevenlabs = defineProvider({
  id: 'elevenlabs',
  label: 'ElevenLabs',
  description: 'ElevenLabs’ voices in 29 languages, with your own key. The text read is sent to ElevenLabs.',
  privacy: 'ElevenLabs keeps what it reads in your account’s history, and may train its models on it unless you turn that off in its settings. Only enterprise accounts can have it keep nothing.',
  key: { label: 'API key', placeholder: 'sk_…', help: 'Make one at elevenlabs.io: Developers › API Keys, with Text to Speech, Voices and, to show what your plan has left, User.' },
  maxChars: 5000,
  travels: true,
  hosts: ['api.elevenlabs.io'],
  async account(h: Http, key: string) {
    try {
      const s = await h.json<{ tier: string; character_count: number; character_limit: number }>(`${API}/v1/user/subscription`, { headers: headers(key) });
      const n = (x: number) => x.toLocaleString('en');
      return `${s.tier[0]!.toUpperCase()}${s.tier.slice(1)} plan: ${n(s.character_count)} of ${n(s.character_limit)} characters used`;
    } catch (e) {
      // A key without the User permission says nothing of its plan: checked by its voices instead.
      if (!(e instanceof VoiceServiceError) || e.status !== 401) throw e;
      await h.json(`${API}/v2/voices?page_size=1`, { headers: headers(key) });
      return 'Your ElevenLabs key';
    }
  },
  async voices(h: Http, key: string): Promise<VoiceInfo[]> {
    const out: VoiceInfo[] = [];
    // On a free plan its library voices are listed, but as needing a paid plan: never chosen for the person, who sees
    // why. A plan not known (a key that may not say) marks none: a paid plan's would be marked wrongly.
    const free = (await tier(h, key)) === 'free';
    let token: string | null = null;
    // A few pages: a person's own and the default voices, not the whole library.
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({ page_size: '100', ...(token ? { next_page_token: token } : {}) });
      const r: { voices: Voice[]; has_more: boolean; next_page_token?: string | null } = await h.json(`${API}/v2/voices?${q}`, { headers: headers(key) });
      for (const v of r.voices) {
        const verified = v.verified_languages?.find((l) => l.model_id === MODEL) ?? v.verified_languages?.[0];
        out.push({
          id: v.voice_id,
          name: v.name ?? v.voice_id,
          language: verified?.locale ?? verified?.language ?? v.labels?.language ?? 'en',
          quality: 'premium',
          languages: MULTILINGUAL,
          ...(free && fromLibrary(v) ? { needs: 'a paid plan' } : {}),
        });
      }
      if (!r.has_more || !r.next_page_token) break;
      token = r.next_page_token;
    }
    return out;
  },
  async synthesize(h: Http, r) {
    const body = { text: r.text, model_id: MODEL, ...(r.before ? { previous_text: r.before } : {}), ...(r.after ? { next_text: r.after } : {}) };
    const res = await h.json<{ audio_base64: string; alignment: { characters: string[]; character_start_times_seconds: number[] } | null }>(
      `${API}/v1/text-to-speech/${encodeURIComponent(r.voice)}/with-timestamps?output_format=pcm_${RATE}`,
      { method: 'POST', headers: headers(r.key), body: JSON.stringify(body) },
    );
    return {
      audio: { format: 'pcm16', sampleRate: RATE, bytes: fromBase64(res.audio_base64) },
      timing: res.alignment ? { kind: 'chars', chars: res.alignment.characters, starts: res.alignment.character_start_times_seconds } : { kind: 'none' },
    };
  },
});
