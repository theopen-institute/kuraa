# Kokoro on an iPhone: the spike (0812, step 1)

Whether Kokoro can be rendered by the iPhone app's own Rust, with ONNX Runtime linked in: its speed, first sound,
memory, size, the Core ML provider, and the phone locked. The findings are in
[0812](../../../docs/decisions/0812-kokoro-on-an-iphone.md#step-1-the-spike-on-a-phone); the reports in `results/`.

- `make-fixture.ts`: pronounces the passages with misaki-js as Kuraa does (components/voice-kokoro's `phonemeIds`), runs
  them through onnxruntime-node for the reference, and writes `fixture.json`, `reference.json` and the voice's `.bin`:
  `pnpm exec tsx spikes/read-aloud/kokoro-ios/make-fixture.ts <folder>`. Put the model(s) beside them
  (`model_fp16.onnx` from Kuraa's render-tools cache; `model_q8f16.onnx`, `model_quantized.onnx` from
  huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped, `onnx/`).
- `rust/`: the bench (`lib.rs`), a Mac command (`main.rs`) and the C entry the app calls. Options, as JSON: `model`,
  `provider` (`cpu`, `coreml-ane`, `coreml-all`, `coreml-cpu`), `mlprogram`, `threads`, `rounds`, `arena`, `duty`
  (pace under that share of one core, counted as iOS counts it), `wav` (a folder for each passage's audio).
  - Mac: `ORT_LIB_LOCATION=<osx-arm64/native of the NuGet package> ORT_PREFER_DYNAMIC_LINK=1 cargo build --release`,
    then `DYLD_LIBRARY_PATH=<same> target/release/kokoro-spike <folder> '{"threads":1}'`.
  - iPhone: `ORT_IOS_XCFWK_PATH=<onnxruntime.xcframework> IPHONEOS_DEPLOYMENT_TARGET=17.0 cargo build --release --lib
    --target aarch64-apple-ios`.
- `app/`: the iPhone app (org.kuraa.spike.kokoro), its folder `bench` being the fixture and models; `node build.mjs`
  (its head says what it needs), installed with `xcrun devicectl device install app`, run with
  `xcrun devicectl device process launch --console --terminate-existing org.kuraa.spike.kokoro '<options>' [--locked
  <s>] --exit`, its report printed (`KOKORO-SPIKE-REPORT …`) and kept in its Documents. `--locked` plays silence, as a
  reading does, and waits that long for the phone to be locked.

ONNX Runtime came from NuGet's `Microsoft.ML.OnnxRuntime` 1.31.1 (`runtimes/ios/native/onnxruntime.xcframework.zip`
and `runtimes/osx-arm64/native`), as download.onnxruntime.ai's certificate did not match that day. The app links it
with `-lc++ -lz -lsqlite3` and the CoreML framework.
