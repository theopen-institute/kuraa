// AVSpeechSynthesizer, live: logs willSpeakRangeOfSpeechString and willSpeakMarker
// for a matrix of voices x texts, with times relative to speak().
// Run: swift live.swift                 (volume 0, whole matrix)
//      swift live.swift --audible       (volume 1)   --volume=0.02 (any volume)
//      swift live.swift <voice-id> <text-key> [<voice-id> <text-key> ...]   (pairs, in order; repeat a pair to see warm latency)
// Output: one block per utterance, then a summary line per utterance:
//   ranges = willSpeakRange events, words = NLTokenizer words in the text,
//   unaligned = ranges whose bounds are not word bounds, uncovered = words never ranged.
import AVFoundation
import Foundation
import NaturalLanguage

let texts: [String: (lang: String, text: String)] = [
  "en": ("en-US", "Dr. Smith walked 3.5 km in 1999 — and then, quite suddenly, he stopped. See https://example.com/a/b?q=1 for details! Was it worth it? Yes: 42%, more or less."),
  "de": ("de-DE", "Der Bär läuft über die Straße. Es kostet 3,50 €, nicht wahr? Am 12. Mai 2024 war Dr. Müller in Köln."),
  "fr": ("fr-FR", "L'été dernier, nous sommes allés à Paris. C'était magnifique ! Il a payé 12,5 € — pas plus."),
  "short": ("en-US", "The quick brown fox jumps over the lazy dog."),
  "ja": ("ja-JP", "今日は良い天気ですね。散歩に行きましょう。東京まで3.5キロです。"),
]

let defaultMatrix: [(String, String)] = [
  ("com.apple.voice.premium.en-US.Ava", "en"),
  ("com.apple.voice.compact.en-US.Samantha", "en"),
  ("com.apple.speech.synthesis.voice.Alex", "en"),
  ("com.apple.siri.natural.Nora", "en"),
  ("com.apple.eloquence.en-US.Eddy", "en"),
  ("com.apple.voice.super-compact.de-DE.Anna", "de"),
  ("com.apple.eloquence.de-DE.Eddy", "de"),
  ("com.apple.voice.super-compact.fr-FR.Thomas", "fr"),
  ("com.apple.voice.super-compact.ja-JP.Kyoko", "ja"),
  ("com.apple.eloquence.ja-JP.Eddy", "ja"),
]

let args = Array(CommandLine.arguments.dropFirst())
let audible = args.contains("--audible")
let volumeArg = args.first { $0.hasPrefix("--volume=") }.flatMap { Float($0.dropFirst(9)) }
let positional = args.filter { !$0.hasPrefix("--") }
let matrix = positional.count >= 2 ? stride(from: 0, to: positional.count - 1, by: 2).map { (positional[$0], positional[$0 + 1]) } : defaultMatrix

func wordRanges(_ s: String, _ lang: String) -> [NSRange] {
  let tok = NLTokenizer(unit: .word)
  tok.string = s
  tok.setLanguage(NLLanguage(rawValue: String(lang.prefix(2))))
  return tok.tokens(for: s.startIndex..<s.endIndex).map { NSRange($0, in: s) }
}

func sub(_ s: String, _ r: NSRange) -> String {
  let ns = s as NSString
  guard r.location != NSNotFound, r.location + r.length <= ns.length else { return "<out of bounds \(r)>" }
  return ns.substring(with: r)
}

func markName(_ m: AVSpeechSynthesisMarker.Mark) -> String {
  switch m {
  case .phoneme: return "phoneme"
  case .word: return "word"
  case .sentence: return "sentence"
  case .paragraph: return "paragraph"
  case .bookmark: return "bookmark"
  @unknown default: return "mark\(m.rawValue)"
  }
}

final class Probe: NSObject, AVSpeechSynthesizerDelegate {
  var t0 = Date()
  var text = ""
  var done = false
  var ranges: [(Double, NSRange)] = []
  var markers: [String: Int] = [:]
  var markerLines: [String] = []
  var started: Double?
  var finished: Double?
  func ms() -> Double { Date().timeIntervalSince(t0) * 1000 }

  func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) {
    started = ms(); print(String(format: "%8.1f  didStart", started!))
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
    finished = ms(); print(String(format: "%8.1f  didFinish", finished!)); done = true
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) {
    print(String(format: "%8.1f  didCancel", ms())); done = true
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) {
    let t = ms(); ranges.append((t, r))
    print(String(format: "%8.1f  range  %3d+%-2d  «%@»", t, r.location, r.length, sub(text, r)))
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeak m: AVSpeechSynthesisMarker, utterance u: AVSpeechUtterance) {
    let name = markName(m.mark)
    markers[name, default: 0] += 1
    if m.mark == .phoneme { return }  // too many to print
    let extra = m.mark == .bookmark ? " name=\(m.bookmarkName)" : ""
    print(String(format: "%8.1f  marker %@ %3d+%-2d byteOffset=%d «%@»%@", ms(), name, m.textRange.location, m.textRange.length, m.byteSampleOffset, sub(text, m.textRange), extra))
  }
}

let synth = AVSpeechSynthesizer()
let probe = Probe()
synth.delegate = probe

for (voiceId, key) in matrix {
  guard let (lang, text) = texts[key] else { print("no text \(key)"); continue }
  guard let voice = AVSpeechSynthesisVoice(identifier: voiceId) else { print("\n=== \(voiceId): voice not found"); continue }
  print("\n=== \(voice.name) [\(voiceId)] quality=\(voice.quality.rawValue) lang=\(voice.language) text=\(key)")
  print("text: \(text)")
  let u = AVSpeechUtterance(string: text)
  u.voice = voice
  u.volume = volumeArg ?? (audible ? 1 : 0)
  probe.text = text; probe.done = false; probe.ranges = []; probe.markers = [:]; probe.started = nil; probe.finished = nil
  probe.t0 = Date()
  synth.speak(u)
  let deadline = Date().addingTimeInterval(60)
  while !probe.done && Date() < deadline { RunLoop.main.run(until: Date().addingTimeInterval(0.01)) }
  if !probe.done { print("TIMEOUT"); synth.stopSpeaking(at: .immediate) }

  let words = wordRanges(text, lang)
  let starts = Set(words.map { $0.location }), ends = Set(words.map { $0.location + $0.length })
  let unaligned = probe.ranges.filter { !starts.contains($0.1.location) || !ends.contains($0.1.location + $0.1.length) }
  let covered = Set(probe.ranges.flatMap { r in words.filter { NSIntersectionRange($0, r.1).length > 0 }.map { $0.location } })
  let uncovered = words.filter { !covered.contains($0.location) }.map { sub(text, $0) }
  let firstRange = probe.ranges.first?.0
  print(String(format: "SUMMARY %@ %@: ranges=%d words=%d unaligned=%d uncovered=%@ markers=%@ didStart=%.0fms firstRange=%.0fms finish=%.0fms",
               voice.name, key, probe.ranges.count, words.count, unaligned.count, uncovered.description, probe.markers.description,
               probe.started ?? -1, firstRange ?? -1, probe.finished ?? -1))
  if !unaligned.isEmpty { print("  unaligned: " + unaligned.map { "«\(sub(text, $0.1))»" }.joined(separator: " ")) }
}
