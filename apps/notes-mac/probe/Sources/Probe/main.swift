// probe [<file.js|file.bundle> [arguments…]]: a worklet started with the file (else a three-line script), each line it
// says on its channel printed with the time since it was started, the process's memory each second, and its exit;
// stopped after PROBE_SECONDS (default 10). `swift build -c release` (JavaScriptCore), `ENGINE=v8 swift build -c release
// --scratch-path .build-v8` (V8). A worklet's channel is `Bare.IPC`; an error left uncaught aborts the process without a
// word, so a script to try says its own (Bare.on('uncaughtException', …)) on the channel (0601 §5 step 3).
import BareKit
import Foundation

let args = Array(CommandLine.arguments.dropFirst())
let seconds = Double(ProcessInfo.processInfo.environment["PROBE_SECONDS"] ?? "10") ?? 10
let t0 = Date()
func say(_ m: String) {
  print(String(format: "[%6.0f ms] ", Date().timeIntervalSince(t0) * 1000) + m)
  fflush(stdout)
}
func rss() -> String {
  var info = mach_task_basic_info()
  var count = mach_msg_type_number_t(MemoryLayout<mach_task_basic_info>.size) / 4
  let r = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(MACH_TASK_BASIC_INFO), $0, &count) } }
  return r == KERN_SUCCESS ? String(format: "%.0f MB", Double(info.resident_size) / 1_048_576) : "?"
}

let script = """
const ipc = Bare.IPC
ipc.write('hello from ' + Bare.platform + ' ' + Bare.arch + ', ' + JSON.stringify(Bare.versions) + '\\n')
setTimeout(() => ipc.write('a second later\\n'), 1000)
"""

say("rss before: \(rss())")
let worklet = try Worklet()
let ipc = try IPC(worklet: worklet)
if let file = args.first {
  try worklet.start(URL(fileURLWithPath: file), arguments: Array(args.dropFirst()))
} else {
  try worklet.start("/probe.js", source: Data(script.utf8))
}
say("started")

Task {
  var buffer = Data()
  for await data in ipc {
    buffer.append(data)
    while let end = buffer.firstIndex(of: 10) {
      say("said: " + String(decoding: buffer[buffer.startIndex..<end], as: UTF8.self).prefix(8000))
      buffer = Data(buffer[buffer.index(after: end)...])
    }
  }
  say("channel closed")
}
Task {
  let code = await worklet.wait()
  say("exited with \(code), rss \(rss())")
  exit(0)
}
Task {
  for _ in 0..<Int(seconds) {
    try? await Task.sleep(nanoseconds: 1_000_000_000)
    say("rss \(rss())")
  }
  say("stopped after \(Int(seconds)) s")
  exit(0)
}
RunLoop.main.run()
