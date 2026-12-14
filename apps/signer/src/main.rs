// The signer as a program of its own (0743, step 3: the servers' and the command line's).
//
//   kuraa-signer serve <asks> <answers>   started by the host (signerProgram.ts), over the two FIFOs it made (a Mac,
//                                         Linux); `serve --pipe <name>` over a named pipe made here (Windows), the
//                                         host's first ask the token in KURAA_SIGNER_TOKEN. Answers until it is gone.
//   kuraa-signer run -- <program> […]     starts the program, given its channel (channel.rs) as the desktop app gives
//                                         its host one, and answers it until it is gone; then exits as it did
use std::process::{Command, ExitCode};
use std::sync::{Arc, Mutex};

use kuraa_signer::channel::Channel;
use kuraa_signer::Signer;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().map(String::as_str) == Some("serve") {
        return served(&args[1..]);
    }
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

fn served(args: &[String]) -> ExitCode {
    #[cfg(unix)]
    let done = match args {
        [asks, answers] => kuraa_signer::serve::fifos(asks, answers),
        _ => Err(std::io::Error::other("kuraa-signer serve <asks> <answers>")),
    };
    #[cfg(windows)]
    let done = match args {
        [flag, name] if flag == "--pipe" => kuraa_signer::serve::pipe(name, &std::env::var("KURAA_SIGNER_TOKEN").unwrap_or_default()),
        _ => Err(std::io::Error::other("kuraa-signer serve --pipe <name>")),
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("kuraa-signer: {e}");
            ExitCode::from(1)
        }
    }
}
