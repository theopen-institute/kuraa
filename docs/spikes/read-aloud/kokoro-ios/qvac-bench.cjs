// Kokoro run under Bare by @qvac/onnx (Apache-2.0; ONNX Runtime as a Bare addon, prebuilt for iOS too): whether the
// phone's host could run the model itself (0812), over the spike's fixture. Its speed, and each passage's samples as
// the Rust bench gave them (ONNX Runtime 1.31.1), written as WAVs to compare.
//   bare docs/spikes/read-aloud/kokoro-ios/qvac-bench.cjs <@qvac/onnx's folder> <bare-fs's folder> <fixture folder> <model> [wav folder]
/* global Bare */
/* eslint-disable @typescript-eslint/no-require-imports -- Bare loads CommonJS by path */
const [onnxDir, fsDir, dir, model, wavDir, optimization = 'all'] = Bare.argv.slice(2)
const onnx = require(onnxDir)
const fs = require(fsDir)

const fixture = JSON.parse(fs.readFileSync(dir + '/fixture.json', 'utf8'))
const bytes = fs.readFileSync(dir + '/' + fixture.voice + '.bin')
const styles = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))

onnx.configureEnvironment({ loggingLevel: 'error' })
let t = Date.now()
const session = onnx.createSession(dir + '/' + model, { provider: 'cpu', intraOpThreads: 1, interOpThreads: 1, enableCpuMemArena: false, optimization })
const loadMs = Date.now() - t

function wav (samples) {
  const out = Buffer.alloc(44 + samples.length * 2)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + samples.length * 2, 4)
  out.write('WAVEfmt ', 8)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(24000, 24)
  out.writeUInt32LE(48000, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(samples.length * 2, 40)
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2)
  return out
}

const report = { model, loadMs, passages: [] }
let ms = 0
let said = 0
for (const p of fixture.passages) {
  const t0 = Date.now()
  const waves = []
  let nan = 0
  for (const ids of p.runs) {
    const n = Math.min(ids.length, 509)
    const out = onnx.run(session, [
      { name: 'input_ids', shape: [1, ids.length + 2], type: 'int64', data: BigInt64Array.from([0, ...ids, 0].map(BigInt)) },
      { name: 'style', shape: [1, 256], type: 'float32', data: styles.slice(n * 256, n * 256 + 256) },
      { name: 'speed', shape: [1], type: 'float32', data: new Float32Array([1]) }
    ])
    const wave = out.find((o) => o.name === 'waveform').data
    for (const s of wave) if (Number.isNaN(s)) nan++
    waves.push(wave)
  }
  const took = Date.now() - t0
  const samples = waves.reduce((a, w) => a + w.length, 0)
  ms += took
  said += samples / 24000
  report.passages.push({ name: p.name, ms: took, said_s: +(samples / 24000).toFixed(2), rtf: +(took / 1000 / (samples / 24000)).toFixed(3), samples, nan })
  if (wavDir) {
    const all = new Float32Array(samples)
    let at = 0
    for (const w of waves) { all.set(w, at); at += w.length }
    fs.writeFileSync(wavDir + '/' + p.name + '-qvac-' + model.replace('.onnx', '') + '.wav', wav(all))
  }
}
report.rtf = +(ms / 1000 / said).toFixed(3)
onnx.destroySession(session)
console.log(JSON.stringify(report))
