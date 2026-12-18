// Whether Kokoro's fp16 model, run as the desktop runs it (onnxruntime-node, a session with ONNX Runtime's defaults:
// components/voice-kokoro/src/speak.ts), says each fixture passage or gives silence (NaN samples): found by the spike,
// where ONNX Runtime 1.31.1 on more than one thread gave NaN for some runs.
//   pnpm exec tsx docs/spikes/read-aloud/kokoro-ios/check-silence.ts <fixture folder> [threads] [model file]
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const need = createRequire(resolve(import.meta.dirname, '../../../components/voice-kokoro/package.json'));
const ort = need('onnxruntime-node') as typeof import('onnxruntime-node');
const dir = resolve(process.argv[2] ?? '.');
const threads = Number(process.argv[3] ?? 0);
const fixture = JSON.parse(readFileSync(join(dir, 'fixture.json'), 'utf8')) as { voice: string; passages: { name: string; runs: number[][] }[] };
const bytes = readFileSync(join(dir, `${fixture.voice}.bin`));
const styles = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
const model = process.argv[4] ?? 'model_fp16.onnx';
const session = await ort.InferenceSession.create(join(dir, model), threads ? { intraOpNumThreads: threads } : {});
for (const p of fixture.passages) {
  let nan = 0;
  let all = 0;
  for (const ids of p.runs) {
    const n = Math.min(ids.length, 509);
    const o = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]),
      style: new ort.Tensor('float32', styles.slice(n * 256, n * 256 + 256), [1, 256]),
      speed: new ort.Tensor('float32', new Float32Array([1]), [1]),
    });
    const wave = o.waveform!.data as Float32Array;
    all += wave.length;
    for (const s of wave) if (Number.isNaN(s)) nan++;
  }
  console.log(`${p.name}: ${((nan / all) * 100).toFixed(0)}% of its samples NaN (silent)`);
}
