// The system's voices rendering a passage with its marks (src/speech.rs, decision 0254).
// Its own harness: the synthesizer calls back on the main thread, which the test
// harness keeps for itself, so here the main thread runs its run loop (as the app's
// does) while another renders. Only with --ignored, as it needs the system's voices:
//
//   cargo test --test speech -- --ignored
#[path = "../src/speech.rs"]
mod speech;

fn main() {
    if !std::env::args().any(|a| a == "--ignored" || a == "--include-ignored") {
        println!("speech: ignored (it needs the system's voices: run it with --ignored)");
        return;
    }
    #[cfg(target_os = "macos")]
    mac::run();
    #[cfg(not(target_os = "macos"))]
    assert!(speech::voices().is_empty() && speech::speak("any", "Hello.").is_err());
}

#[cfg(target_os = "macos")]
mod mac {
    use super::speech;
    use base64::Engine;
    use objc2_foundation::{NSDate, NSRunLoop};
    use serde_json::Value;
    use std::time::Instant;

    const TEXT: &str = "Dr. Smith paid 3.5 dollars. Then he left.";

    pub fn run() {
        let worker = std::thread::spawn(check);
        while !worker.is_finished() {
            NSRunLoop::mainRunLoop().runUntilDate(&NSDate::dateWithTimeIntervalSinceNow(0.05));
        }
        if let Err(e) = worker.join() {
            std::panic::resume_unwind(e);
        }
        println!("speech: ok");
    }

    fn check() {
        let started = Instant::now();
        let voices = speech::voices();
        println!("{} voices in {:?}", voices.len(), started.elapsed());
        let english = |v: &&Value| v["language"].as_str().is_some_and(|l| l.starts_with("en-"));
        // Samantha if she is there: her marks are one per word, punctuation included.
        let voice = voices
            .iter()
            .find(|v| v["id"] == "com.apple.voice.compact.en-US.Samantha")
            .or_else(|| voices.iter().filter(english).find(|v| v["quality"] == "default"))
            .expect("an English voice");
        let id = voice["id"].as_str().unwrap();
        println!("voice {voice}");
        let said = timed("cold", id);
        timed("warm", id);
        check_passage(&said);
        for v in voices.iter().filter(english).filter(|v| v["quality"] != "default") {
            let id = v["id"].as_str().unwrap();
            println!("voice {v}");
            timed("cold", id);
            timed("warm", id);
        }
    }

    fn timed(what: &str, voice: &str) -> Value {
        let started = Instant::now();
        let said = speech::speak(voice, TEXT).unwrap();
        let audio = base64::engine::general_purpose::STANDARD.decode(said["audio"].as_str().unwrap()).unwrap();
        let seconds = audio.len() as f64 / 2.0 / said["sampleRate"].as_f64().unwrap();
        println!("  {what}: rendered in {:?}, {seconds:.2} s of audio at {} Hz", started.elapsed(), said["sampleRate"]);
        said
    }

    fn check_passage(said: &Value) {
        let units: Vec<u16> = TEXT.encode_utf16().collect();
        let slice = |from: usize, to: usize| String::from_utf16(&units[from..to]).unwrap();
        let audio = base64::engine::general_purpose::STANDARD.decode(said["audio"].as_str().unwrap()).unwrap();
        assert!(!audio.is_empty() && audio.len().is_multiple_of(2), "the audio is 16-bit samples");
        let duration = audio.len() as f64 / 2.0 / said["sampleRate"].as_f64().unwrap();
        let marks = said["marks"].as_array().unwrap();
        for m in marks {
            let (from, to) = (m["from"].as_u64().unwrap() as usize, m["to"].as_u64().unwrap() as usize);
            println!("  {:>8} {:6.3} s  {from:>2}–{to:<2} «{}»", m["kind"].as_str().unwrap(), m["at"].as_f64().unwrap(), slice(from, to));
        }
        // The passage's words as the text has them, with where each starts.
        let mut words = Vec::new();
        let mut start = None;
        for (i, &u) in units.iter().chain([&u16::from(b' ')]).enumerate() {
            match (u == u16::from(b' '), start) {
                (false, None) => start = Some(i),
                (true, Some(s)) => {
                    words.push((s, slice(s, i)));
                    start = None;
                }
                _ => {}
            }
        }
        let bare = |s: &str| s.trim_matches(|c: char| !c.is_alphanumeric()).to_string();
        let said_words: Vec<&Value> = marks.iter().filter(|m| m["kind"] == "word").collect();
        assert_eq!(said_words.len(), words.len(), "a mark for each word");
        let mut last = -1.0;
        for m in &said_words {
            let (from, to, at) = (m["from"].as_u64().unwrap() as usize, m["to"].as_u64().unwrap() as usize, m["at"].as_f64().unwrap());
            assert!(from < to && to <= units.len(), "a mark within the text");
            let word = words.iter().find(|(s, _)| *s == from).map(|(_, w)| w).expect("a mark at a word's start");
            assert_eq!(bare(&slice(from, to)), bare(word), "a mark matching its word");
            assert!(at > last, "marks in order of time");
            last = at;
        }
        let end = marks.iter().map(|m| m["at"].as_f64().unwrap()).fold(0.0, f64::max);
        assert!(end < duration, "the last mark ({end:.3} s) within the audio ({duration:.3} s)");
    }
}
