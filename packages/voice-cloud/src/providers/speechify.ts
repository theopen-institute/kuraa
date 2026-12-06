// Speechify (0254, step 4): each word said as offsets into the text sent (with its markup taken away), in the same
// answer as the audio (`/v1/audio/speech`). Simba 3.5, its best model. The text is sent as SSML, escaped, so that
// nothing in it is read as markup; its offsets are then into the text as written.
import type { VoiceInfo } from '@kuraa-writer/read-aloud/contract';
import { fromBase64 } from '../audio.js';
import type { Http } from '../http.js';
import { defineProvider } from '../provider.js';

const API = 'https://api.speechify.ai';
const MODEL = 'simba-3.5';
const RATE = 24_000;

const headers = (key: string) => ({ authorization: `Bearer ${key}`, 'content-type': 'application/json' });
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Voice {
  id: string;
  display_name?: string;
  locale?: string;
  models?: { name: string; languages?: { locale: string }[] }[];
  staff_pick_rank?: number;
}

export const speechify = defineProvider({
  id: 'speechify',
  label: 'Speechify',
  description: 'Speechify’s voices, with your own key: the text read is sent to Speechify.',
  privacy: 'Speechify’s API documentation says nothing found of keeping or learning from what it is sent; the text may be processed in the United States.',
  key: { label: 'API key', placeholder: 'sk_…', help: 'Make one at platform.speechify.ai: API Keys.' },
  // Spoken characters a request: 2,000 (its markup not counted).
  maxChars: 2000,
  travels: true,
  hosts: ['api.speechify.ai'],
  async account(h: Http, key: string) {
    // Nothing says whose a key is: one that may list voices is taken.
    await h.json(`${API}/v1/voices?limit=1`, { headers: headers(key) });
    return 'Your Speechify key';
  },
  async voices(h: Http, key: string): Promise<VoiceInfo[]> {
    const out: VoiceInfo[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const q = new URLSearchParams({ limit: '200', model: MODEL, ...(cursor ? { cursor } : {}) });
      const r: { voices: Voice[]; has_more: boolean; next_cursor: string | null } = await h.json(`${API}/v1/voices?${q}`, { headers: headers(key) });
      for (const v of r.voices) {
        const model = v.models?.find((m) => m.name === MODEL);
        if (v.models && !model) continue;
        out.push({
          id: v.id,
          name: v.display_name ?? v.id,
          language: v.locale ?? 'en-US',
          quality: v.staff_pick_rank ? 'premium' : 'enhanced',
          ...(model?.languages?.length ? { languages: model.languages.map((l) => l.locale) } : {}),
        });
      }
      if (!r.has_more || !r.next_cursor) break;
      cursor = r.next_cursor;
    }
    return out;
  },
  async synthesize(h: Http, r) {
    const res = await h.json<{ audio_data: string; audio_format: string; speech_marks?: { chunks?: { start: number; end: number; start_time: number }[] } }>(`${API}/v1/audio/speech`, {
      method: 'POST',
      headers: headers(r.key),
      body: JSON.stringify({ input: `<speak>${escape(r.text)}</speak>`, voice_id: r.voice, model: MODEL, output_format: `pcm_${RATE}` }),
    });
    const bytes = fromBase64(res.audio_data);
    const words = (res.speech_marks?.chunks ?? []).map((c) => ({ start: c.start, end: c.end, at: c.start_time / 1000 }));
    return {
      audio: res.audio_format === 'wav' ? { format: 'wav', bytes } : { format: 'pcm16', sampleRate: RATE, bytes },
      // Its characters are code points (as its limits count them): the same as UTF-16 but beyond the BMP.
      timing: words.length ? { kind: 'ranges', unit: 'codepoint', words } : { kind: 'none' },
    };
  },
});
