// Lists the installed AVSpeechSynthesisVoice voices: quality, language, traits.
// Run: swift voices.swift            (summary)
//      swift voices.swift --all      (every voice)
import AVFoundation
import Foundation

let all = CommandLine.arguments.contains("--all")
let voices = AVSpeechSynthesisVoice.speechVoices()

func q(_ v: AVSpeechSynthesisVoice) -> String {
  switch v.quality {
  case .default: return "default"
  case .enhanced: return "enhanced"
  case .premium: return "premium"
  @unknown default: return "?\(v.quality.rawValue)"
  }
}
func traits(_ v: AVSpeechSynthesisVoice) -> String {
  var t: [String] = []
  if v.voiceTraits.contains(.isNoveltyVoice) { t.append("novelty") }
  if v.voiceTraits.contains(.isPersonalVoice) { t.append("personal") }
  return t.joined(separator: ",")
}

if all {
  for v in voices.sorted(by: { ($0.language, $0.name) < ($1.language, $1.name) }) {
    print("\(v.language)\t\(q(v))\t\(v.name)\t\(traits(v))\t\(v.identifier)")
  }
}

var byQuality: [String: Int] = [:]
var langs = Set<String>()
var baseLangs = Set<String>()
var langsNonNovelty = Set<String>()
var siri = 0, novelty = 0, personal = 0
for v in voices {
  byQuality[q(v), default: 0] += 1
  langs.insert(v.language)
  baseLangs.insert(String(v.language.prefix(while: { $0 != "-" })))
  if !v.voiceTraits.contains(.isNoveltyVoice) { langsNonNovelty.insert(v.language) }
  if v.identifier.lowercased().contains("siri") { siri += 1 }
  if v.voiceTraits.contains(.isNoveltyVoice) { novelty += 1 }
  if v.voiceTraits.contains(.isPersonalVoice) { personal += 1 }
}
print("voices: \(voices.count)")
print("by quality: \(byQuality)")
print("locales: \(langs.count)  base languages: \(baseLangs.count)")
print("base languages: \(baseLangs.sorted().joined(separator: " "))")
print("novelty voices: \(novelty)  identifiers containing 'siri': \(siri)  personal voices: \(personal)")
let hq = voices.filter { $0.quality != .default }
print("enhanced/premium voices:")
for v in hq.sorted(by: { $0.language < $1.language }) { print("  \(v.language)\t\(q(v))\t\(v.name)\t\(v.identifier)") }
print("personal voice authorization status (raw): \(AVSpeechSynthesizer.personalVoiceAuthorizationStatus.rawValue)  (0 notDetermined, 1 denied, 2 unsupported, 3 authorized)")
