// The app's own player for reading aloud (src/player.rs, decision 0694), with a system voice: what it tells as it
// reads (each passage begun, its words in order, its end), paused and gone on with, and a reading moved to another
// passage. Its own harness, as tests/speech.rs: the main thread runs its run loop, which rendering waits on. It plays
// aloud on this computer's output, so only with --ignored:
//
//   cargo test --test player -- --ignored
#[path = "../src/speech.rs"]
#[allow(unused)]
mod speech;
#[path = "../src/player.rs"]
#[allow(unused)]
mod player;

fn main() {
    if !std::env::args().any(|a| a == "--ignored" || a == "--include-ignored") {
        println!("player: ignored (it plays aloud with the system's voices: run it with --ignored)");
        return;
    }
    #[cfg(target_os = "macos")]
    mac::run();
}

#[cfg(target_os = "macos")]
mod mac {
    use super::{player, speech};
    use objc2_foundation::{NSDate, NSRunLoop};
    use serde_json::{json, Value};
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    const PASSAGES: [&str; 3] = ["One two three.", "Four five six.", "Seven eight nine."];

    pub fn run() {
        let worker = std::thread::spawn(check);
        while !worker.is_finished() {
            NSRunLoop::mainRunLoop().runUntilDate(&NSDate::dateWithTimeIntervalSinceNow(0.05));
        }
        if let Err(e) = worker.join() {
            std::panic::resume_unwind(e);
        }
        println!("player: ok");
    }

    type Heard = Arc<Mutex<Vec<Value>>>;

    fn start(id: &str, rate: f64, heard: &Heard) {
        let voice = speech::voices()
            .into_iter()
            .find(|v| v["language"].as_str().is_some_and(|l| l.starts_with("en-")) && v["quality"] == "default")
            .expect("an English voice");
        let h = heard.clone();
        let reading = json!({ "id": id, "voice": voice["id"], "passages": PASSAGES, "passage": 0, "at": 0, "rate": rate, "title": "A test" });
        player::read(player::Start::from_json(&reading).unwrap(), Arc::new(move |v| h.lock().unwrap().push(v))).unwrap();
    }

    /// Waits for an event of a kind (and passage), failing on an error or after `secs`.
    fn wait_for(heard: &Heard, kind: &str, passage: Option<u64>, secs: u64) -> Instant {
        let until = Instant::now() + Duration::from_secs(secs);
        loop {
            {
                let h = heard.lock().unwrap();
                if let Some(e) = h.iter().find(|e| e["kind"] == "error") {
                    panic!("the player failed: {e}");
                }
                if h.iter().any(|e| e["kind"] == kind && passage.is_none_or(|p| e["passage"] == p)) {
                    return Instant::now();
                }
            }
            assert!(Instant::now() < until, "no {kind} {passage:?} within {secs} s: {:?}", heard.lock().unwrap());
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn check() {
        // Read through: each passage begun in turn, its words in order and within it, then the end.
        let heard: Heard = Default::default();
        let began = Instant::now();
        start("whole", 1.5, &heard);
        wait_for(&heard, "word", Some(0), 30);
        println!("first word after {:?}", began.elapsed());
        wait_for(&heard, "end", None, 60);
        println!("read through in {:?}", began.elapsed());
        let events = heard.lock().unwrap().clone();
        let passages: Vec<u64> = events.iter().filter(|e| e["kind"] == "passage").map(|e| e["passage"].as_u64().unwrap()).collect();
        assert_eq!(passages, vec![0, 1, 2], "{events:?}");
        for (i, text) in PASSAGES.iter().enumerate() {
            let words: Vec<(u64, u64)> = events
                .iter()
                .filter(|e| e["kind"] == "word" && e["passage"] == i as u64)
                .map(|e| (e["from"].as_u64().unwrap(), e["to"].as_u64().unwrap()))
                .collect();
            assert!(words.len() >= 2, "passage {i}'s words: {words:?}");
            assert!(words.windows(2).all(|w| w[0].0 < w[1].0), "passage {i}'s words in order: {words:?}");
            assert!(words.iter().all(|w| w.1 as usize <= text.len()), "passage {i}'s words within it: {words:?}");
        }
        assert_eq!(events.last().unwrap()["kind"], "end");

        // Paused: no word told meanwhile; gone on with: words again. Moved to the last passage: it is said, then the end.
        let heard: Heard = Default::default();
        start("moved", 1.0, &heard);
        wait_for(&heard, "word", Some(0), 30);
        player::control("moved", "pause", &Value::Null);
        std::thread::sleep(Duration::from_millis(150));
        let at = heard.lock().unwrap().len();
        std::thread::sleep(Duration::from_millis(1200));
        assert_eq!(heard.lock().unwrap().len(), at, "told while paused: {:?}", &heard.lock().unwrap()[at..]);
        player::control("moved", "resume", &Value::Null);
        player::control("moved", "seek", &json!({ "passage": 2, "at": 0 }));
        wait_for(&heard, "end", None, 60);
        let events = heard.lock().unwrap().clone();
        let passages: Vec<u64> = events.iter().filter(|e| e["kind"] == "passage").map(|e| e["passage"].as_u64().unwrap()).collect();
        assert_eq!(passages.first(), Some(&0), "{events:?}");
        assert_eq!(passages.last(), Some(&2), "{events:?}");
        assert!(!passages.contains(&1), "passage 1 skipped: {events:?}");
        assert!(events.iter().any(|e| e["kind"] == "word" && e["passage"] == 2), "{events:?}");
    }
}
