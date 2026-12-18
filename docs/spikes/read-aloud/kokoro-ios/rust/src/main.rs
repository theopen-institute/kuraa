//! The bench on a Mac: `cargo run --release -- <dir> [options as JSON]`, the dir as for the phone (the model, the
//! fixture, the reference, the voice's styles).
fn main() {
    let mut args = std::env::args().skip(1);
    let dir = args.next().expect("a folder: the model, fixture.json, reference.json, the voice's .bin");
    let o: kokoro_spike::Options = args.next().map(|s| serde_json::from_str(&s).expect("options as JSON")).unwrap_or_default();
    match kokoro_spike::bench(std::path::Path::new(&dir), &o) {
        Ok(v) => println!("{}", serde_json::to_string_pretty(&v).unwrap()),
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1);
        }
    }
}
