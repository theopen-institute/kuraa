//! The app's model runner (apps/tauri/src-tauri/src/onnx.rs), as its Swift calls it: JSON in and out, tensors as
//! base64. Over the spike's fixture (KOKORO_FIXTURE: make-fixture.ts's folder, with model_q8f16.onnx beside it): the
//! audio as the bench gives it, and paced to the app's share of a core in the background.
//!   KOKORO_FIXTURE=<folder> DYLD_LIBRARY_PATH=<ONNX Runtime's> cargo test --release -- --nocapture
use std::ffi::{CStr, CString};
use std::time::Instant;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use kokoro_spike::app_onnx::{kuraa_onnx_background, kuraa_onnx_call, kuraa_onnx_free};
use serde_json::{Value, json};

fn call(method: &str, args: Value) -> Value {
    let m = CString::new(method).unwrap();
    let a = CString::new(args.to_string()).unwrap();
    unsafe {
        let out = kuraa_onnx_call(m.as_ptr(), a.as_ptr());
        let v: Value = serde_json::from_str(&CStr::from_ptr(out).to_string_lossy()).unwrap();
        kuraa_onnx_free(out);
        v
    }
}

fn cpu() -> f64 {
    let mut u: libc::rusage = unsafe { std::mem::zeroed() };
    unsafe { libc::getrusage(libc::RUSAGE_SELF, &mut u) };
    u.ru_utime.tv_sec as f64 + u.ru_utime.tv_usec as f64 / 1e6 + u.ru_stime.tv_sec as f64 + u.ru_stime.tv_usec as f64 / 1e6
}

#[test]
fn runs_kokoro_as_the_host_asks_and_paces_in_the_background() {
    let Ok(dir) = std::env::var("KOKORO_FIXTURE") else { return eprintln!("KOKORO_FIXTURE not set: skipped") };
    let fixture: Value = serde_json::from_slice(&std::fs::read(format!("{dir}/fixture.json")).unwrap()).unwrap();
    let voice = std::fs::read(format!("{dir}/{}.bin", fixture["voice"].as_str().unwrap())).unwrap();
    let opened = call("open", json!([format!("{dir}/model_q8f16.onnx"), { "threads": 1 }]));
    let model = opened["ok"].as_u64().unwrap_or_else(|| panic!("not opened: {opened}"));
    let passage = |ids: &[i64]| {
        let n = ids.len().min(509);
        let mut input = vec![0i64];
        input.extend_from_slice(ids);
        input.push(0);
        let style = &voice[n * 1024..n * 1024 + 1024];
        let said = call("run", json!([model, [
            { "name": "input_ids", "type": "int64", "dims": [1, input.len()], "base64": STANDARD.encode(input.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>()) },
            { "name": "style", "type": "float32", "dims": [1, 256], "base64": STANDARD.encode(style) },
            { "name": "speed", "type": "float32", "dims": [1], "base64": STANDARD.encode(1.0f32.to_le_bytes()) },
        ], ["waveform", "durations"]]));
        let out = said["ok"].as_array().unwrap_or_else(|| panic!("not run: {said}")).clone();
        assert_eq!(out[0]["name"], "waveform");
        assert_eq!(out[1]["name"], "durations");
        let wave = STANDARD.decode(out[0]["base64"].as_str().unwrap()).unwrap();
        let samples: Vec<f32> = wave.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
        assert_eq!(out[1]["dims"].as_array().unwrap().last().unwrap().as_u64().unwrap() as usize, ids.len() + 2);
        samples
    };
    // Every passage, in front: sound, each as long as its words.
    for p in fixture["passages"].as_array().unwrap() {
        for run in p["runs"].as_array().unwrap() {
            let ids: Vec<i64> = run.as_array().unwrap().iter().map(|x| x.as_i64().unwrap()).collect();
            let samples = passage(&ids);
            assert!(samples.len() > ids.len() * 600, "{}: too short", p["name"]);
            println!("{}: {} samples, {} NaN", p["name"], samples.len(), samples.iter().filter(|s| s.is_nan()).count());
        }
    }
    // In the background: as much CPU as before, and at least 1/0.6 of that time gone by.
    kuraa_onnx_background(1);
    let ids: Vec<i64> = fixture["passages"][2]["runs"][0].as_array().unwrap().iter().map(|x| x.as_i64().unwrap()).collect();
    let (t, c) = (Instant::now(), cpu());
    for _ in 0..4 {
        passage(&ids);
    }
    let (took, used) = (t.elapsed().as_secs_f64(), cpu() - c);
    kuraa_onnx_background(0);
    println!("in the background: {used:.2} s of CPU over {took:.2} s ({:.0}%)", used / took * 100.0);
    // The first run is not waited for; each after it is, so over four the share is near 0.6.
    assert!(used / took < 0.8, "{used} s of CPU over {took} s");
    assert_eq!(call("close", json!([model]))["ok"], Value::Null);
}
