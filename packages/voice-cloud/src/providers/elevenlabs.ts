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
  labels?: Record<string, string>;
  verified_languages?: { language: string; model_id: string; locale?: string | null }[] | null;
}

export const elevenlabs = defineProvider({
  id: 'elevenlabs',
  label: 'ElevenLabs',
  description: 'Lifelike voices from ElevenLabs, in 29 languages, with your own key: the text read is sent to ElevenLabs.',
  privacy: 'ElevenLabs keeps what it says in your account’s history, and may learn from it to improve its models unless you turn that off in its settings; keeping nothing is for its enterprise customers.',
  key: { label: 'API key', placeholder: 'sk_…', help: 'Make one at elevenlabs.io: Developers › API Keys (it needs Text to Speech and Voices; User, to show what your plan has left).' },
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
