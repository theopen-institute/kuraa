// AVSpeechSynthesizer, offline: write(_:toBufferCallback:toMarkerCallback:) renders an
// utterance to PCM buffers plus markers (word/sentence ranges with byte offsets), with no
// audio output. Measures render time vs audio duration (realtime factor), time to first
// buffer, and checks the markers against the audio's energy (does a word marker sit at a
// rise out of quiet?). Writes one WAV per voice to the scratch folder given as $OUT.
// Run: OUT=/path/to/dir swift render.swift [voice-id text-key-or-literal-text]
import AVFoundation
import Foundation

let texts: [String: String] = [
  "en": "Dr. Smith walked 3.5 km in 1999 — and then, quite suddenly, he stopped. See https://example.com/a/b?q=1 for details! Was it worth it? Yes: 42%, more or less.",
  "long": "The house stood at the end of a long lane, half hidden by elms that had not been cut in forty years. Nobody in the village remembered who had built it, though everyone had a story. Some said a sea captain, home after a life of storms, had wanted a place where the wind could not find him. Others said it was a schoolmistress, who had saved for thirty years and then spent it all in one summer. The truth, as it turned out, was stranger than either. When Margaret finally opened the cellar door, on a wet afternoon in March, she found not treasure and not bones, but letters: hundreds of them, tied in bundles with kitchen string, each one addressed to someone who had never lived there.",
  "de": "Der Bär läuft über die Straße. Es kostet 3,50 €, nicht wahr? Am 12. Mai 2024 war Dr. Müller in Köln.",
  "ja": "今日は良い天気ですね。散歩に行きましょう。東京まで3.5キロです。",
]
let matrix: [(String, String)] = {
  let p = CommandLine.arguments.dropFirst().filter { !$0.hasPrefix("--") }
  if p.count >= 2 { return [(p[p.startIndex], p[p.startIndex + 1])] }
  return [
    ("com.apple.voice.premium.en-US.Ava", "en"),
    ("com.apple.voice.premium.en-US.Ava", "long"),
    ("com.apple.voice.compact.en-US.Samantha", "long"),
    ("com.apple.eloquence.en-US.Eddy", "long"),
    ("com.apple.speech.synthesis.voice.Alex", "long"),
    ("com.apple.siri.natural.Nora", "long"),
    ("com.apple.voice.super-compact.de-DE.Anna", "de"),
    ("com.apple.voice.super-compact.ja-JP.Kyoko", "ja"),
  ]
}()
let outDir = ProcessInfo.processInfo.environment["OUT"] ?? FileManager.default.currentDirectoryPath

func sub(_ s: String, _ r: NSRange) -> String {
  let ns = s as NSString
  guard r.location != NSNotFound, r.location + r.length <= ns.length else { return "<oob \(r)>" }
  return ns.substring(with: r)
}

final class Probe: NSObject, AVSpeechSynthesizerDelegate {
  var finished = false
  var finishedAt = Date()
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { finished = true; finishedAt = Date() }
}
let synth = AVSpeechSynthesizer()
let probe = Probe()
synth.delegate = probe

for (voiceId, key) in matrix {
  let text = texts[key] ?? key  // an unknown key is taken as the text itself
  guard let voice = AVSpeechSynthesisVoice(identifier: voiceId) else { print("=== \(voiceId): not found"); continue }
  print("\n=== \(voice.name) [\(voiceId)] text=\(key) chars=\(text.count)")
  let u = AVSpeechUtterance(string: text)
  u.voice = voice
  var buffers: [AVAudioPCMBuffer] = []
  var markers: [AVSpeechSynthesisMarker] = []
  var markerContext: [(framesSoFar: Int, emptiesSoFar: Int)] = []  // per marker, when it arrived
  var chunkBases: [Int] = [0]  // frames rendered before each chunk (a chunk ends with an empty buffer)
  var framesSoFar = 0
  var markerCallbacks = 0
  var firstBuffer: Double?
  var emptyBuffers: [Double] = []
  var lastActivity = Date()
  probe.finished = false
  let t0 = Date()
  synth.write(u, toBufferCallback: { buf in
    guard let pcm = buf as? AVAudioPCMBuffer else { print("non-PCM buffer \(buf)"); return }
    lastActivity = Date()
    if pcm.frameLength == 0 { emptyBuffers.append(Date().timeIntervalSince(t0)); chunkBases.append(framesSoFar); return }  // not only at the end: see FINDINGS
    if firstBuffer == nil { firstBuffer = Date().timeIntervalSince(t0) }
    buffers.append(pcm)
    framesSoFar += Int(pcm.frameLength)
  }, toMarkerCallback: { ms in
    lastActivity = Date()
    markerCallbacks += 1
    markers.append(contentsOf: ms)
    for _ in ms { markerContext.append((framesSoFar, emptyBuffers.count)) }
  })
  let deadline = Date().addingTimeInterval(120)
  // End: didFinish if the delegate gets it for write(), else 3 s with no buffer after an empty one.
  while !probe.finished && Date() < deadline && !(emptyBuffers.count > 0 && Date().timeIntervalSince(lastActivity) > 3) {
    RunLoop.main.run(until: Date().addingTimeInterval(0.005))
  }
  let renderTime = (probe.finished ? probe.finishedAt : lastActivity).timeIntervalSince(t0)
  print("empty buffers at (s): \(emptyBuffers.map { String(format: "%.2f", $0) })  didFinish via delegate: \(probe.finished)")
  let done = probe.finished || emptyBuffers.count > 0
  if !done { print("TIMEOUT after \(renderTime)s, buffers=\(buffers.count)") }
  guard let fmt = buffers.first?.format else { print("no audio (buffers=0, markers=\(markers.count))"); continue }
  let frames = buffers.reduce(0) { $0 + Int($1.frameLength) }
  let dur = Double(frames) / fmt.sampleRate
  let bytesPerFrame = Int(fmt.streamDescription.pointee.mBytesPerFrame)
  print(String(format: "format: %@ (bytes/frame %d)", fmt.description, bytesPerFrame))
  print(String(format: "RENDER %@ %@: audio=%.2fs render=%.2fs RTF=%.3f (x%.1f realtime) firstBuffer=%.0fms buffers=%d markers=%d in %d callbacks",
               voice.name, key, dur, renderTime, renderTime / dur, dur / renderTime, (firstBuffer ?? -1) * 1000, buffers.count, markers.count, markerCallbacks))

  // Flatten samples (mono, float32 or int16) for an energy check.
  var samples: [Float] = []
  samples.reserveCapacity(frames)
  for b in buffers {
    let n = Int(b.frameLength)
    if let f = b.floatChannelData { samples.append(contentsOf: UnsafeBufferPointer(start: f[0], count: n)) }
    else if let i = b.int16ChannelData { samples.append(contentsOf: UnsafeBufferPointer(start: i[0], count: n).map { Float($0) / 32768 }) }
  }
  func rms(_ a: Int, _ b: Int) -> Float {
    let lo = max(0, a), hi = min(samples.count, b)
    guard hi > lo else { return 0 }
    var s: Float = 0
    for i in lo..<hi { s += samples[i] * samples[i] }
    return (s / Float(hi - lo)).squareRoot()
  }
  let sr = Int(fmt.sampleRate)
  let w = sr / 20  // 50 ms windows
  var rises = 0, words = 0
  var lastOffset = -1, nonMonotonic = 0, phonemes = 0
  // byteSampleOffset restarts at 0 in each chunk: absolute = frames before the chunk + offset.
  func absFrame(_ idx: Int) -> Int {
    let m = markers[idx]
    return chunkBases[min(markerContext[idx].emptiesSoFar, chunkBases.count - 1)] + Int(m.byteSampleOffset) / max(bytesPerFrame, 1)
  }
  var aheadOfAudio: [Int] = []  // marker arrival: frames already rendered minus marker frame (>= 0: audio arrived first)
  for (idx, m) in markers.enumerated() {
    let frame = absFrame(idx)
    if idx > 0 && Int(markers[idx - 1].byteSampleOffset) > Int(m.byteSampleOffset) && m.mark == .word {
      print("  -- offset restart at marker \(idx): raw \(m.byteSampleOffset), framesSoFar \(markerContext[idx].framesSoFar), empties \(markerContext[idx].emptiesSoFar), chunkBases \(chunkBases)")
    }
    aheadOfAudio.append(markerContext[idx].framesSoFar - frame)
    let kind = ["phoneme", "word", "sentence", "paragraph", "bookmark"][min(m.mark.rawValue, 4)]
    if m.mark == .phoneme { phonemes += 1; continue }
    if m.mark == .word {
      words += 1
      if frame < lastOffset { nonMonotonic += 1 }
      lastOffset = frame
      let before = rms(frame - w, frame), after = rms(frame, frame + 2 * w)
      if after > before { rises += 1 }
      if markers.count < 200 {
        print(String(format: "  %7.3fs %@ %3d+%-2d «%@»  rms before=%.3f after=%.3f", Double(frame) / Double(sr), kind, m.textRange.location, m.textRange.length, sub(text, m.textRange), before, after))
      }
    } else {
      print(String(format: "  %7.3fs %@ %3d+%-2d «%@»", Double(frame) / Double(sr), kind, m.textRange.location, m.textRange.length, sub(text, m.textRange)))
    }
  }
  // Pauses: runs of 10 ms frames with RMS < 0.01 lasting >= 120 ms. For each pause end (speech
  // resuming), the distance to the nearest word marker. Accurate markers sit at pause ends.
  let f10 = sr / 100
  var quiet = 0, pauseEnds: [Int] = []
  var i = 0
  while i + f10 <= samples.count {
    if rms(i, i + f10) < 0.01 { quiet += 1 } else { if quiet >= 12 { pauseEnds.append(i) }; quiet = 0 }
    i += f10
  }
  let wordFrames = markers.indices.filter { markers[$0].mark == .word }.map { absFrame($0) }
  let dists = pauseEnds.map { pe in wordFrames.map { ($0 - pe) }.min(by: { abs($0) < abs($1) }) ?? Int.max }
  let distMs = dists.map { Double($0) * 1000 / Double(sr) }
  print("PAUSES \(voice.name) \(key): \(pauseEnds.count) pause ends; nearest word marker (ms, marker minus pause end): \(distMs.map { String(format: "%.0f", $0) }.joined(separator: " "))")
  let last = markers.isEmpty ? -1 : Double(absFrame(markers.count - 1)) / Double(sr)
  print(String(format: "ARRIVAL %@ %@: marker arrives when audio rendered up to marker frame %+.0f..%+.0f ms (min..max)", voice.name, key,
               Double(aheadOfAudio.min() ?? 0) * 1000 / Double(sr), Double(aheadOfAudio.max() ?? 0) * 1000 / Double(sr)))
  print(String(format: "MARKERS %@ %@: words=%d phonemes=%d energy-rise-at-marker=%d/%d nonMonotonic=%d lastMarker=%.2fs of %.2fs", voice.name, key, words, phonemes, rises, words, nonMonotonic, last, dur))

  // WAV out
  let safe = voice.name.replacingOccurrences(of: " ", with: "_").replacingOccurrences(of: "(", with: "").replacingOccurrences(of: ")", with: "")
  let url = URL(fileURLWithPath: outDir).appendingPathComponent("render-\(safe)-\(key).wav")
  do {
    let file = try AVAudioFile(forWriting: url, settings: fmt.settings, commonFormat: fmt.commonFormat, interleaved: fmt.isInterleaved)
    for b in buffers { try file.write(from: b) }
    print("wrote \(url.path)")
  } catch { print("WAV write failed: \(error)") }
}
