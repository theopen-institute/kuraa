// The signer as a program of its own (0743, step 3: the servers' and the command line's): it starts the host, given its
// channel (channel.rs), and answers it until the host is gone; then exits as the host did.
//
//   kuraa-signer run -- <program> [its arguments…]
use std::process::{Command, ExitCode};
use std::sync::{Arc, Mutex};

use kuraa_signer::channel::Channel;
use kuraa_signer::Signer;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some(("run", rest)) = args.split_first().map(|(a, r)| (a.as_str(), r)) else {
        eprintln!("kuraa-signer run -- <program> [its arguments…]");
        return ExitCode::from(2);
    };
    let rest = if rest.first().map(String::as_str) == Some("--") { &rest[1..] } else { rest };
    let Some((program, its)) = rest.split_first() else {
        eprintln!("kuraa-signer run -- <program> [its arguments…]");
        return ExitCode::from(2);
    };
    let mut command = Command::new(program);
    command.args(its).env("KURAA_SIGNER", "program");
    let started = Channel::give(&mut command).and_then(|channel| {
        let child = command.spawn()?;
        channel.answer(Arc::new(Mutex::new(Signer::new())))?;
        Ok(child)
    });
    let mut child = match started {
        Ok(c) => c,
        Err(e) => {
            eprintln!("kuraa-signer: {program} could not be started: {e}");
            return ExitCode::from(1);
        }
    };
    match child.wait() {
        Ok(status) => ExitCode::from(status.code().and_then(|c| u8::try_from(c).ok()).unwrap_or(1)),
        Err(e) => {
            eprintln!("kuraa-signer: {e}");
            ExitCode::from(1)
        }
    }
}
