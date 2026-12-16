// Kokoro's voices saying a passage (0367), run by bare.test.ts under Node and under Bare (packed by build.mjs, ONNX
// Runtime's binding loaded from onnxruntime-node's own folder, as the app's bundle loads it from where it was fetched),
// each saying on one line, as JSON, what it said: the words marked, the length of the audio, how long it took. In
// English (Kokoro's model, where it is on this computer or KURAA_KOKORO says); in French too where Kokoro's other
// languages are (KURAA_KOKORO_LANGUAGES), pronounced by espeak in a process of its own (under Bare, espeak.bundle).
import { kokoroLanguages, kokoroVoices } from '../../../components/voice-kokoro/src/index.js';
import { passageOf } from '../../../components/read-aloud/src/contract.js';

const ENGLISH = 'Dr. Okafor wound the clock at 3:30.\nWe had to wind the rope.';
const FRENCH = 'Les archives, enfin ouvertes, étaient là.';

async function say(source: typeof kokoroVoices, voice: string, text: string) {
  const began = performance.now();
  const said = passageOf(await source.say(voice, text));
  return {
    words: said.marks.map((m) => text.slice(m.from, m.to)),
    seconds: Math.round((said.pcm.length / said.sampleRate) * 10) / 10,
    ms: Math.round(performance.now() - began),
  };
}

async function main(): Promise<void> {
  const saw: Record<string, unknown> = { english: await say(kokoroVoices, 'af_heart', ENGLISH) };
  if (process.env.KURAA_KOKORO_LANGUAGES) saw.french = await say(kokoroLanguages, 'ff_siwis', FRENCH);
  console.log(`PROBE ${JSON.stringify(saw)}`);
  process.exit(0);
}

main().catch((e: unknown) => {
  console.error(String((e as Error)?.stack ?? e));
  process.exit(1);
});
