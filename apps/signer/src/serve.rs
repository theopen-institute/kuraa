// The signer started by a host (0743, step 3: a server's, the command line's, where there is no app), its channel made
// by the host (packages/host/src/signerProgram.ts): two FIFOs on a Mac and Linux, which it opens, the asks to read and
// then the answers to write; on Windows a named pipe of one instance it makes, by the name the host gave, which the host
// then opens, its first ask the token the host gave it (KURAA_SIGNER_TOKEN). It answers until the host is gone (its asks
// end), then exits.
use std::io;
use std::sync::Mutex;

use crate::channel::Duplex;
use crate::signer::Signer;
use crate::wire::serve;

#[cfg(unix)]
fn blocking(fd: std::os::fd::RawFd) {
    unsafe {
        let flags = libc::fcntl(fd, libc::F_GETFL);
        libc::fcntl(fd, libc::F_SETFL, flags & !libc::O_NONBLOCK);
    }
}

/// Answer the host over the FIFOs it made.
#[cfg(unix)]
pub fn fifos(asks: &str, answers: &str) -> io::Result<()> {
    use std::fs::OpenOptions;
    use std::os::fd::AsRawFd;
    use std::os::unix::fs::OpenOptionsExt;
    // The asks: opened at once (reading needs no writer yet, without blocking), then to block.
    let r = OpenOptions::new().read(true).custom_flags(libc::O_NONBLOCK).open(asks)?;
    blocking(r.as_raw_fd());
    // The answers: once the host opens them to read (it waits for this), then to block.
    let started = std::time::Instant::now();
    let w = loop {
        match OpenOptions::new().write(true).custom_flags(libc::O_NONBLOCK).open(answers) {
            Ok(w) => break w,
            Err(e) if e.raw_os_error() == Some(libc::ENXIO) && started.elapsed().as_secs() < 30 => std::thread::sleep(std::time::Duration::from_millis(1)),
            Err(e) => return Err(e),
        }
    };
    blocking(w.as_raw_fd());
    serve(Duplex { r, w }, &Mutex::new(Signer::new()), None)
}

/// Answer the host over a named pipe made here by the name it gave, once it says the token it gave.
#[cfg(windows)]
pub fn pipe(name: &str, token: &str) -> io::Result<()> {
    if !name.starts_with(r"\\.\pipe\kuraa-signer-") {
        return Err(io::Error::other("not a signer's pipe"));
    }
    let file = crate::channel::windows::Pipe::new(name)?.connected()?;
    let w = file.try_clone()?;
    serve(Duplex { r: file, w }, &Mutex::new(Signer::new()), Some(token.as_bytes()))
}
