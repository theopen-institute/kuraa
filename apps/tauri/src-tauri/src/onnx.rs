//! Models run by the app for its host (0812, `platform.onnx` 1.0, the host's side): an iPhone's host runs no native
//! code but what the app carries, so Kokoro's voice there asks the app to run its model. ONNX Runtime 1.31.1, linked
//! from its iOS framework (apps/ios/build.mjs), on the CPU, without its memory arena (which kept the largest buffers it
//! had used: 1.5 GB after a paragraph, not 0.7).
//!
//! Called by the app's Swift (Platform.swift's `hostCall`), as it answers the host: `kuraa_onnx_call(method, args)`,
//! JSON in and out, on a queue of its own, one call at a time. While the app is in the background
//! (`kuraa_onnx_background`), each run waits its turn so that the process takes at most `DUTY` of one core, counted as
//! iOS counts it (every thread's time): iOS ends an app in the background that takes 80% of a core over a minute,
//! playing audio or not, and the spike's run paced to 75% of its own time was ended (81%, the app's audio counted too),
//! while 60% of the process's read on.
use std::collections::HashMap;
use std::ffi::{CStr, CString, c_char};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use ort::session::{Session, SessionInputValue};
use ort::value::{DynValue, Tensor, TensorElementType, ValueType};
use serde_json::{Value, json};

/// The share of one core the app takes at most while in the background.
const DUTY: f64 = 0.6;

static BACKGROUND: AtomicBool = AtomicBool::new(false);

struct Models {
    next: u32,
    open: HashMap<u32, Session>,
    /// Since when, and from what CPU time, the background's pace is counted.
    paced_from: Option<(Instant, f64)>,
}

fn models() -> &'static Mutex<Models> {
    static M: OnceLock<Mutex<Models>> = OnceLock::new();
    M.get_or_init(|| Mutex::new(Models { next: 1, open: HashMap::new(), paced_from: None }))
}

/// ONNX Runtime's environment: one a process.
fn environment() -> Result<&'static ort::environment::Environment, String> {
    static ENV: OnceLock<Result<ort::environment::Environment, String>> = OnceLock::new();
    ENV.get_or_init(|| ort::init().with_name("kuraa").build().map_err(|e| e.to_string())).as_ref().map_err(Clone::clone)
}

/// The CPU time the process has taken, every thread's, in seconds.
fn cpu_seconds() -> f64 {
    let mut u: libc::rusage = unsafe { std::mem::zeroed() };
    unsafe { libc::getrusage(libc::RUSAGE_SELF, &mut u) };
    let t = |v: libc::timeval| v.tv_sec as f64 + v.tv_usec as f64 / 1e6;
    t(u.ru_utime) + t(u.ru_stime)
}

/// In the background, a wait until the process's CPU time since the pace began is within `DUTY` of the time gone by.
fn pace(m: &mut Models) {
    if !BACKGROUND.load(Ordering::Relaxed) {
        m.paced_from = None;
        return;
    }
    let (since, cpu) = *m.paced_from.get_or_insert_with(|| (Instant::now(), cpu_seconds()));
    let due = (cpu_seconds() - cpu) / DUTY - since.elapsed().as_secs_f64();
    if due > 0.0 {
        std::thread::sleep(Duration::from_secs_f64(due.min(30.0)));
    }
}

fn open(m: &mut Models, args: &[Value]) -> Result<Value, String> {
    let path = args.first().and_then(Value::as_str).ok_or("Which model?")?;
    let threads = args.get(1).and_then(|o| o.get("threads")).and_then(Value::as_u64).unwrap_or(1).clamp(1, 8) as usize;
    let e = |e: ort::Error<ort::session::builder::SessionBuilder>| e.to_string();
    let session = Session::builder(environment()?)
        .map_err(|e| e.to_string())?
        .with_intra_threads(threads)
        .map_err(e)?
        .with_execution_providers([ort::ep::CPU::default().with_arena_allocator(false).build()])
        .map_err(e)?
        .commit_from_file(path)
        .map_err(|e| e.to_string())?;
    let id = m.next;
    m.next += 1;
    m.open.insert(id, session);
    Ok(json!(id))
}

/// A tensor as the host carries it: `{ name, type, dims, base64 }`, little-endian.
fn tensor_of(v: &Value) -> Result<(String, SessionInputValue<'static>), String> {
    let name = v.get("name").and_then(Value::as_str).ok_or("A tensor with no name")?.to_string();
    let dims: Vec<usize> = v.get("dims").and_then(Value::as_array).ok_or("A tensor with no shape")?.iter().map(|d| d.as_u64().unwrap_or(0) as usize).collect();
    let bytes = STANDARD.decode(v.get("base64").and_then(Value::as_str).unwrap_or("")).map_err(|e| e.to_string())?;
    let e = |e: ort::Error| e.to_string();
    let value: SessionInputValue<'static> = match v.get("type").and_then(Value::as_str) {
        Some("float32") => Tensor::from_array((dims, bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect::<Vec<_>>())).map_err(e)?.into(),
        Some("int64") => Tensor::from_array((dims, bytes.chunks_exact(8).map(|b| i64::from_le_bytes(b.try_into().unwrap())).collect::<Vec<_>>())).map_err(e)?.into(),
        other => return Err(format!("A tensor of a type not carried: {other:?}")),
    };
    Ok((name, value))
}

/// An output as the host takes it back: float32 or int64.
fn tensor_for(name: &str, v: &DynValue) -> Result<Value, String> {
    let e = |e: ort::Error| e.to_string();
    let (kind, dims, bytes): (&str, Vec<i64>, Vec<u8>) = match v.dtype() {
        ValueType::Tensor { ty: TensorElementType::Int64, .. } => {
            let (shape, data) = v.try_extract_tensor::<i64>().map_err(e)?;
            ("int64", shape.to_vec(), data.iter().flat_map(|x| x.to_le_bytes()).collect())
        }
        _ => {
            let (shape, data) = v.try_extract_tensor::<f32>().map_err(e)?;
            ("float32", shape.to_vec(), data.iter().flat_map(|x| x.to_le_bytes()).collect())
        }
    };
    Ok(json!({ "name": name, "type": kind, "dims": dims, "base64": STANDARD.encode(bytes) }))
}

fn run(m: &mut Models, args: &[Value]) -> Result<Value, String> {
    pace(m);
    let id = args.first().and_then(Value::as_u64).ok_or("Which model?")? as u32;
    let inputs = args.get(1).and_then(Value::as_array).ok_or("No inputs")?.iter().map(tensor_of).collect::<Result<Vec<_>, _>>()?;
    let wanted: Vec<String> = args.get(2).and_then(Value::as_array).map(|a| a.iter().filter_map(|s| s.as_str().map(String::from)).collect()).unwrap_or_default();
    let session = m.open.get_mut(&id).ok_or("That model is not open")?;
    let out = session.run(inputs).map_err(|e| e.to_string())?;
    let outputs = wanted.iter().map(|n| tensor_for(n, out.get(n.as_str()).ok_or_else(|| format!("The model gave no {n}"))?)).collect::<Result<Vec<_>, _>>()?;
    Ok(Value::Array(outputs))
}

fn call(method: &str, args: &[Value]) -> Result<Value, String> {
    let mut m = models().lock().map_err(|_| "The models are not to be had")?;
    match method {
        "open" => open(&mut m, args),
        "run" => run(&mut m, args),
        "close" => {
            if let Some(id) = args.first().and_then(Value::as_u64) {
                m.open.remove(&(id as u32));
            }
            Ok(Value::Null)
        }
        _ => Err(format!("No such call: {method}")),
    }
}

/// The host's call (`method`, its arguments as a JSON array): `{ "ok": … }` or `{ "error": … }`, as JSON, freed by
/// `kuraa_onnx_free`. Blocks for as long as a run takes, and while paced: called on a queue of its own.
///
/// # Safety
/// `method` and `args` are C strings.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn kuraa_onnx_call(method: *const c_char, args: *const c_char) -> *mut c_char {
    let method = unsafe { CStr::from_ptr(method) }.to_string_lossy().into_owned();
    let args: Vec<Value> = serde_json::from_str(&unsafe { CStr::from_ptr(args) }.to_string_lossy()).unwrap_or_default();
    let said = match std::panic::catch_unwind(|| call(&method, &args)) {
        Ok(Ok(v)) => json!({ "ok": v }),
        Ok(Err(e)) => json!({ "error": e }),
        Err(_) => json!({ "error": "The model's run failed." }),
    };
    CString::new(said.to_string()).unwrap_or_default().into_raw()
}

/// # Safety
/// `s` is what `kuraa_onnx_call` returned.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn kuraa_onnx_free(s: *mut c_char) {
    if !s.is_null() {
        drop(unsafe { CString::from_raw(s) });
    }
}

/// The app gone to the background (1) or back in front (0): runs paced, or not.
#[unsafe(no_mangle)]
pub extern "C" fn kuraa_onnx_background(background: i32) {
    BACKGROUND.store(background != 0, Ordering::Relaxed);
}
