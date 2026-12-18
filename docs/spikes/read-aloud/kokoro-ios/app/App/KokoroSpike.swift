// The Kokoro spike on an iPhone (0812, step 1): the Rust crate's bench (../rust), over the model and fixture bundled
// in the app's "bench" folder, once per launch, its report shown, printed and kept in Documents/results.
//
// Launch arguments (xcrun devicectl device process launch … org.kuraa.spike.kokoro <args>):
//   a JSON object      the bench's options: {"provider":"cpu"|"coreml-ane"|"coreml-all"|"coreml-cpu","model":…,"rounds":…}
//   --locked <s>       wait <s> seconds (time to lock the phone), playing silence as a reading would, then run the bench
//                      and say whether the app was in the background throughout
//   --exit             quit once the report is written

import AVFoundation
import SwiftUI
import UIKit

@main
struct KokoroSpikeApp: App {
    @StateObject private var bench = Bench()

    var body: some Scene {
        WindowGroup {
            ScrollView {
                Text(bench.report)
                    .font(.system(.footnote, design: .monospaced))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding()
                    .textSelection(.enabled)
            }
            .task { await bench.start() }
        }
    }
}

@MainActor
final class Bench: ObservableObject {
    @Published var report = "Kokoro spike: starting…"
    private var started = false
    private var engine: AVAudioEngine?

    func start() async {
        if started { return }
        started = true
        let args = Array(ProcessInfo.processInfo.arguments.dropFirst())
        let options = args.first { $0.hasPrefix("{") } ?? "{}"
        let locked = args.firstIndex(of: "--locked").flatMap { i in args.indices.contains(i + 1) ? Double(args[i + 1]) : nil }
        let quit = args.contains("--exit")
        var states: [String: Any] = [:]
        if let wait = locked {
            playSilence()
            report = "Lock the phone now: the bench starts in \(Int(wait)) s."
            try? await Task.sleep(for: .seconds(wait))
            states["state_at_start"] = state()
            states["protected_data_at_start"] = UIApplication.shared.isProtectedDataAvailable
        }
        report = "Running \(options)…"
        let dir = Bundle.main.bundleURL.appendingPathComponent("bench").path
        let began = Date()
        let json: String = await Task.detached {
            guard let raw = kokoro_spike_run(dir, options) else { return "{\"error\":\"no report\"}" }
            defer { kokoro_spike_free(raw) }
            return String(cString: raw)
        }.value
        var whole: [String: Any] = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] ?? ["raw": json]
        whole["wall_s"] = Date().timeIntervalSince(began)
        whole["device"] = device()
        whole["arguments"] = args
        if locked != nil {
            states["state_at_end"] = state()
            whole["locked_test"] = states
        }
        let data = (try? JSONSerialization.data(withJSONObject: whole, options: [.prettyPrinted, .sortedKeys])) ?? Data(json.utf8)
        let text = String(decoding: data, as: UTF8.self)
        report = text
        print("KOKORO-SPIKE-REPORT \(String(decoding: (try? JSONSerialization.data(withJSONObject: whole, options: [.sortedKeys])) ?? Data(), as: UTF8.self))")
        save(data, whole)
        engine?.stop()
        if quit { exit(0) }
    }

    private func state() -> String {
        switch UIApplication.shared.applicationState {
        case .active: "active"
        case .inactive: "inactive"
        case .background: "background"
        @unknown default: "unknown"
        }
    }

    private func device() -> [String: Any] {
        var info = utsname()
        uname(&info)
        let machine = withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
        return [
            "machine": machine,
            "system": UIDevice.current.systemVersion,
            "memory_gb": Double(ProcessInfo.processInfo.physicalMemory) / 1_073_741_824,
            "thermal": ProcessInfo.processInfo.thermalState.rawValue,
            "low_power": ProcessInfo.processInfo.isLowPowerModeEnabled,
        ]
    }

    private func save(_ data: Data, _ whole: [String: Any]) {
        let fm = FileManager.default
        guard let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let dir = docs.appendingPathComponent("results")
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let provider = (whole["provider"] as? String) ?? "error"
        let stamp = Int(Date().timeIntervalSince1970)
        try? data.write(to: dir.appendingPathComponent("\(stamp)-\(provider).json"))
    }

    /// Silence played as a reading plays, so the app stays running with the screen locked (the audio background mode).
    private func playSilence() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio)
        try? session.setActive(true)
        let engine = AVAudioEngine()
        let format = AVAudioFormat(standardFormatWithSampleRate: 24_000, channels: 1)!
        let source = AVAudioSourceNode(format: format) { _, _, frames, buffers in
            for buffer in UnsafeMutableAudioBufferListPointer(buffers) {
                memset(buffer.mData, 0, Int(buffer.mDataByteSize))
            }
            _ = frames
            return noErr
        }
        engine.attach(source)
        engine.connect(source, to: engine.mainMixerNode, format: format)
        try? engine.start()
        self.engine = engine
    }
}
