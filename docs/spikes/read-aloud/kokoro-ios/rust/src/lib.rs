//! Kokoro run by ONNX Runtime from Rust (0812, step 1): the spike that says whether an iPhone can render Kokoro in the
//! app's own player. It loads the model, runs each passage of the fixture (the ids Kuraa's Kokoro makes on a computer,
//! make-fixture.ts) with the voice's style, and says how long each took against how long it is said, the app's memory
//! as iOS counts it (its footprint, and its peak), and whether the audio and durations are the Mac's (reference.json).
//!
//! The same code on a Mac (`cargo run --release -- <dir>`) and on an iPhone (`kokoro_spike_run`, from the spike app).
use std::ffi::{CStr, CString, c_char};
use std::path::Path;
use std::time::Instant;

/// The app's own model runner (apps/tauri/src-tauri/src/onnx.rs, `platform.onnx`), compiled and tried here too, where
/// ONNX Runtime is linked as the app links it.
#[path = "../../../../../apps/tauri/src-tauri/src/onnx.rs"]
pub mod app_onnx;

use ort::session::Session;
use ort::value::Tensor;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Deserialize)]
struct Fixture {
    voice: String,
    passages: Vec<FixturePassage>,
}

#[derive(Deserialize)]
struct FixturePassage {
    name: String,
    runs: Vec<Vec<i64>>,
}

#[derive(Deserialize)]
struct RefPassage {
    name: String,
    runs: Vec<RefRun>,
}

#[derive(Deserialize)]
struct RefRun {
    samples: usize,
    durations: Vec<f64>,
}

/// How a bench is run: which model file, which provider, how many threads, how many rounds.
#[derive(Deserialize, Clone)]
#[serde(default)]
pub struct Options {
    /// The model's file in the folder: model_fp16.onnx, model.onnx (fp32).
    pub model: String,
    /// cpu, coreml-ane (CPU and Neural Engine), coreml-all (and the GPU), coreml-cpu.
    pub provider: String,
    /// Threads for one operator (0: ONNX Runtime's choice).
    pub threads: usize,
    /// Rounds over every passage (the first is cold).
    pub rounds: usize,
    /// Core ML's newer format (more operators, shapes that vary), not its default NeuralNetwork.
    pub mlprogram: bool,
    /// ONNX Runtime's CPU memory arena, which keeps the largest buffers it has used (true, its default).
    pub arena: bool,
    /// At most this share of one core (0: no pause): after each run, a pause as long as keeps the process's CPU time
    /// since the bench began under it.
    pub duty: f64,
    /// A folder to write each passage's first rendering to, as <passage>-<model>.wav, to listen to.
    pub wav: Option<String>,
}

impl Default for Options {
    fn default() -> Self {
        Options { model: "model_fp16.onnx".into(), provider: "cpu".into(), threads: 0, rounds: 2, mlprogram: false, arena: true, duty: 0.0, wav: None }
    }
}

#[derive(Serialize)]
struct PassageResult {
    name: String,
    round: usize,
    ids: usize,
    /// Wall time, pauses included; the CPU time it took (every thread); the pauses kept to stay under `duty`.
    ms: f64,
    cpu_ms: f64,
    paused_ms: f64,
    said_s: f64,
    rtf: f64,
    /// CPU seconds a second said: what iOS's background limit (80% of one core over 60 s) is counted in.
    cpu_rtf: f64,
    /// Whether each run gave the Mac's number of samples, and the most any duration differs from the Mac's (frames).
    same_samples: bool,
    duration_diff: f64,
}

/// `struct task_vm_info` (<mach/task_info.h>, packed to 4) as far as `ledger_phys_footprint_peak` (rev 3), and room for
/// what later revisions add: what iOS counts an app's memory by.
#[cfg(any(target_os = "ios", target_os = "macos"))]
#[repr(C, packed(4))]
struct TaskVmInfo {
    virtual_size: u64,
    region_count: i32,
    page_size: i32,
    resident_size: u64,
    resident_size_peak: u64,
    sizes: [u64; 14],
    phys_footprint: u64,
    min_address: u64,
    max_address: u64,
    ledger_phys_footprint_peak: i64,
    later: [u64; 16],
}
#[cfg(any(target_os = "ios", target_os = "macos"))]
const TASK_VM_INFO: libc::task_flavor_t = 22;

/// The app's memory as iOS counts it (its footprint), its peak, and what more it may take (iOS alone), in MB.
pub fn memory() -> Value {
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    unsafe {
        let mut info: TaskVmInfo = std::mem::zeroed();
        let mut count = (std::mem::size_of::<TaskVmInfo>() / 4) as libc::mach_msg_type_number_t;
        #[allow(deprecated)]
        let task = libc::mach_task_self();
        let ok = libc::task_info(task, TASK_VM_INFO, &mut info as *mut _ as libc::task_info_t, &mut count) == libc::KERN_SUCCESS;
        let mb = |b: u64| (b as f64 / 1_048_576.0).round();
        #[cfg(target_os = "ios")]
        let left = {
            unsafe extern "C" {
                fn os_proc_available_memory() -> usize;
            }
            Some(mb(os_proc_available_memory() as u64))
        };
        #[cfg(not(target_os = "ios"))]
        let left: Option<f64> = None;
        if ok {
            let (footprint, peak) = (info.phys_footprint, info.ledger_phys_footprint_peak);
            return json!({ "footprint_mb": mb(footprint), "peak_mb": mb(peak as u64), "resident_peak_mb": mb(info.resident_size_peak), "left_mb": left });
        }
    }
    json!(null)
}

/// 24 kHz mono, 16-bit.
fn write_wav(path: &Path, samples: &[f32]) -> std::io::Result<()> {
    let data = (samples.len() * 2) as u32;
    let mut b = Vec::with_capacity(44 + data as usize);
    b.extend_from_slice(b"RIFF");
    b.extend_from_slice(&(36 + data).to_le_bytes());
    b.extend_from_slice(b"WAVEfmt ");
    for v in [16u32.to_le_bytes(), [1, 0, 1, 0], 24_000u32.to_le_bytes(), 48_000u32.to_le_bytes(), [2, 0, 16, 0]] {
        b.extend_from_slice(&v);
    }
    b.extend_from_slice(b"data");
    b.extend_from_slice(&data.to_le_bytes());
    for s in samples {
        b.extend_from_slice(&((s.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    std::fs::write(path, b)
}

/// The CPU time the process has taken, every thread's, in ms.
fn cpu_ms() -> f64 {
    let mut u: libc::rusage = unsafe { std::mem::zeroed() };
    unsafe { libc::getrusage(libc::RUSAGE_SELF, &mut u) };
    let t = |v: libc::timeval| v.tv_sec as f64 * 1000.0 + v.tv_usec as f64 / 1000.0;
    t(u.ru_utime) + t(u.ru_stime)
}

/// ONNX Runtime's environment: one a process.
fn environment() -> Result<&'static ort::environment::Environment, String> {
    static ENV: std::sync::OnceLock<Result<ort::environment::Environment, String>> = std::sync::OnceLock::new();
    ENV.get_or_init(|| ort::init().with_name("kokoro-spike").build().map_err(|e| e.to_string())).as_ref().map_err(Clone::clone)
}

fn session(dir: &Path, o: &Options) -> Result<Session, String> {
    let mut b = Session::builder(environment()?).map_err(|e| e.to_string())?;
    if o.threads > 0 {
        b = b.with_intra_threads(o.threads).map_err(|e| e.to_string())?;
    }
    #[cfg(any(target_os = "ios", target_os = "macos"))]
    if let Some(units) = o.provider.strip_prefix("coreml-") {
        use ort::ep::coreml::{CoreML, ComputeUnits};
        let units = match units {
            "ane" => ComputeUnits::CPUAndNeuralEngine,
            "all" => ComputeUnits::All,
            "cpu" => ComputeUnits::CPUOnly,
            _ => return Err(format!("No such provider: {}", o.provider)),
        };
        let mut ep = CoreML::default().with_compute_units(units);
        if o.mlprogram {
            ep = ep.with_model_format(ort::ep::coreml::ModelFormat::MLProgram);
        }
        b = b.with_execution_providers([ep.build().error_on_failure()]).map_err(|e| e.to_string())?;
    }
    if !o.arena {
        b = b.with_execution_providers([ort::ep::CPU::default().with_arena_allocator(false).build()]).map_err(|e| e.to_string())?;
    }
    b.commit_from_file(dir.join(&o.model)).map_err(|e| e.to_string())
}

/// One run of the model: its samples and each id's duration (frames of 600 samples).
fn run(s: &mut Session, ids: &[i64], styles: &[f32]) -> Result<(Vec<f32>, Vec<f64>), String> {
    let e = |e: ort::Error| e.to_string();
    let n = ids.len().min(509);
    let mut input = Vec::with_capacity(ids.len() + 2);
    input.push(0);
    input.extend_from_slice(ids);
    input.push(0);
    let len = input.len();
    let style = styles[n * 256..n * 256 + 256].to_vec();
    let out = s
        .run(ort::inputs! {
            "input_ids" => Tensor::from_array(([1usize, len], input)).map_err(e)?,
            "style" => Tensor::from_array(([1usize, 256], style)).map_err(e)?,
            "speed" => Tensor::from_array(([1usize], vec![1.0f32])).map_err(e)?,
        })
        .map_err(e)?;
    let (_, wave) = out["waveform"].try_extract_tensor::<f32>().map_err(e)?;
    let durations: Vec<f64> = match out["durations"].try_extract_tensor::<f32>() {
        Ok((_, d)) => d.iter().map(|x| *x as f64).collect(),
        Err(_) => out["durations"].try_extract_tensor::<i64>().map_err(e)?.1.iter().map(|x| *x as f64).collect(),
    };
    Ok((wave.to_vec(), durations))
}

/// The bench, over a folder holding the model, fixture.json, reference.json and the voice's .bin: a report, as JSON.
pub fn bench(dir: &Path, o: &Options) -> Result<Value, String> {
    let read = |f: &str| std::fs::read(dir.join(f)).map_err(|e| format!("{f}: {e}"));
    let fixture: Fixture = serde_json::from_slice(&read("fixture.json")?).map_err(|e| e.to_string())?;
    let reference: Vec<RefPassage> = serde_json::from_slice(&read("reference.json")?).map_err(|e| e.to_string())?;
    let bytes = read(&format!("{}.bin", fixture.voice))?;
    let styles: Vec<f32> = bytes.as_chunks::<4>().0.iter().map(|b| f32::from_le_bytes(*b)).collect();
    let before = memory();
    let began = Instant::now();
    let mut s = session(dir, o)?;
    let load_ms = began.elapsed().as_secs_f64() * 1000.0;
    let loaded = memory();
    let mut results = Vec::new();
    // Paced as iOS counts: the whole process's CPU time (every thread, the app's audio too) since the bench began.
    let (paced_from, cpu_from) = (Instant::now(), cpu_ms());
    for round in 0..o.rounds.max(1) {
        for p in &fixture.passages {
            let r = reference.iter().find(|r| r.name == p.name);
            let t = Instant::now();
            let c = cpu_ms();
            let mut paused = 0.0;
            let mut samples = 0;
            let mut heard: Vec<f32> = Vec::new();
            let mut same = true;
            let mut diff: f64 = 0.0;
            for (i, ids) in p.runs.iter().enumerate() {
                let (wave, durations) = run(&mut s, ids, &styles)?;
                let n = wave.len();
                if round == 0 {
                    heard.extend_from_slice(&wave);
                }
                if o.duty > 0.0 {
                    let pause = (cpu_ms() - cpu_from) / o.duty - paced_from.elapsed().as_secs_f64() * 1000.0;
                    if pause > 0.0 {
                        std::thread::sleep(std::time::Duration::from_secs_f64(pause / 1000.0));
                        paused += pause;
                    }
                }
                samples += n;
                if let Some(rr) = r.and_then(|r| r.runs.get(i)) {
                    same &= rr.samples == n;
                    for (a, b) in durations.iter().zip(&rr.durations) {
                        diff = diff.max((a - b).abs());
                    }
                }
            }
            let ms = t.elapsed().as_secs_f64() * 1000.0;
            let cpu = cpu_ms() - c;
            if let (Some(to), 0) = (&o.wav, round) {
                let model = o.model.trim_end_matches(".onnx");
                write_wav(&Path::new(to).join(format!("{}-{model}.wav", p.name)), &heard).map_err(|e| e.to_string())?;
            }
            let said_s = samples as f64 / 24_000.0;
            results.push(PassageResult { name: p.name.clone(), round, ids: p.runs.iter().map(Vec::len).sum(), ms, cpu_ms: cpu, paused_ms: paused, said_s, rtf: ms / 1000.0 / said_s, cpu_rtf: cpu / 1000.0 / said_s, same_samples: same, duration_diff: diff });
        }
    }
    let warm: Vec<&PassageResult> = results.iter().filter(|r| r.round > 0 || o.rounds <= 1).collect();
    let (ms, said): (f64, f64) = warm.iter().fold((0.0, 0.0), |(a, b), r| (a + r.ms, b + r.said_s));
    let cpu: f64 = warm.iter().map(|r| r.cpu_ms).sum();
    Ok(json!({
        "model": o.model,
        "provider": o.provider,
        "threads": o.threads,
        "mlprogram": o.mlprogram,
        "arena": o.arena,
        "duty": o.duty,
        "cpu_rtf_warm": cpu / 1000.0 / said,
        "load_ms": load_ms.round(),
        "memory_before": before,
        "memory_loaded": loaded,
        "memory_after": memory(),
        "first_clause_cold_ms": results.first().map(|r| r.ms.round()),
        "rtf_warm": ms / 1000.0 / said,
        "passages": results,
    }))
}

/// The spike app's entry: the bench over `dir` with `options` (JSON, may be empty), its report as JSON (freed by
/// `kokoro_spike_free`). A failure is reported as `{ "error": … }`.
///
/// # Safety
/// `dir` and `options` are C strings (options may be null).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn kokoro_spike_run(dir: *const c_char, options: *const c_char) -> *mut c_char {
    let dir = unsafe { CStr::from_ptr(dir) }.to_string_lossy().into_owned();
    let o: Options = if options.is_null() { Options::default() } else { serde_json::from_str(&unsafe { CStr::from_ptr(options) }.to_string_lossy()).unwrap_or_default() };
    let report = match std::panic::catch_unwind(|| bench(Path::new(&dir), &o)) {
        Ok(Ok(v)) => v,
        Ok(Err(e)) => json!({ "error": e }),
        Err(_) => json!({ "error": "panicked" }),
    };
    CString::new(report.to_string()).unwrap_or_default().into_raw()
}

/// # Safety
/// `s` is what `kokoro_spike_run` returned.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn kokoro_spike_free(s: *mut c_char) {
    if !s.is_null() {
        drop(unsafe { CString::from_raw(s) });
    }
}
