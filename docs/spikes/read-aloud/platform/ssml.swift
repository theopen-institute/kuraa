// SSML utterances: do <mark name="..."/> bookmarks come back as markers (live and in write()),
// and do word ranges refer to the SSML string or to the spoken text?
// Run: swift ssml.swift [voice-id]
import AVFoundation
import Foundation

let voiceId = CommandLine.arguments.dropFirst().first ?? "com.apple.voice.premium.en-US.Ava"
let ssml = """
<speak><mark name="p1s1"/>The house stood at the end of a long lane. <mark name="p1s2"/>Nobody remembered who built it.<break time="500ms"/><mark name="p2s1"/>The truth was <emphasis>stranger</emphasis>.</speak>
"""

func sub(_ s: String, _ r: NSRange) -> String {
  let ns = s as NSString
  guard r.location != NSNotFound, r.location + r.length <= ns.length else { return "<oob \(r)>" }
  return ns.substring(with: r)
}
let kinds = ["phoneme", "word", "sentence", "paragraph", "bookmark"]

final class Probe: NSObject, AVSpeechSynthesizerDelegate {
  var done = false
  let t0 = Date()
  func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { done = true }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) {
    print(String(format: "  live %7.0fms range %3d+%-2d «%@»  (speechString: «%@»)", Date().timeIntervalSince(t0) * 1000, r.location, r.length, sub(ssml, r), sub(u.speechString, r)))
  }
  func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeak m: AVSpeechSynthesisMarker, utterance u: AVSpeechUtterance) {
    if m.mark == .phoneme { return }
    print(String(format: "  live %7.0fms marker %@ %3d+%-2d «%@» %@", Date().timeIntervalSince(t0) * 1000, kinds[m.mark.rawValue], m.textRange.location, m.textRange.length, sub(ssml, m.textRange), m.mark == .bookmark ? m.bookmarkName : ""))
  }
}

guard let u = AVSpeechUtterance(ssmlRepresentation: ssml) else { print("SSML rejected"); exit(1) }
u.voice = AVSpeechSynthesisVoice(identifier: voiceId)
u.volume = 0.0
print("voice: \(u.voice?.name ?? "?")  speechString: «\(u.speechString)»")

print("== write()")
let synth = AVSpeechSynthesizer()
var finished = false, frames = 0, empties = 0, last = Date()
synth.write(u, toBufferCallback: { b in
  last = Date()
  if let p = b as? AVAudioPCMBuffer { if p.frameLength == 0 { empties += 1 } else { frames += Int(p.frameLength) } }
}, toMarkerCallback: { ms in
  last = Date()
  for m in ms where m.mark != .phoneme {
    print("  write frames=\(frames) marker \(kinds[m.mark.rawValue]) \(m.textRange.location)+\(m.textRange.length) «\(sub(ssml, m.textRange))» offset=\(m.byteSampleOffset) \(m.mark == .bookmark ? m.bookmarkName : "")")
  }
})
while !(empties > 0 && Date().timeIntervalSince(last) > 2) { RunLoop.main.run(until: Date().addingTimeInterval(0.01)) }

print("== speak()")
let synth2 = AVSpeechSynthesizer()
let probe = Probe()
synth2.delegate = probe
synth2.speak(u)
let deadline = Date().addingTimeInterval(30)
while !probe.done && Date() < deadline { RunLoop.main.run(until: Date().addingTimeInterval(0.01)) }
