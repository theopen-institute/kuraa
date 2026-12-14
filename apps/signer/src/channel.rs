// The channel a host is started with to ask the signer (0743, step 2), and the thread that answers it: given by whatever
// starts the host (the desktop app, apps/tauri's host.rs; the signer as a program of its own, step 3).
//
// A Mac's and Linux's: two pipes, the host's answers at its fd 3 and its asks at fd 4, said in KURAA_SIGNER_FDS. The host
// opens each again (/dev/fd, /proc/self/fd), which libuv does with close-on-exec, and closes the two it was given, so
// nothing it starts in turn (a code engine running your code, pandoc) has them. Windows': a named pipe of one instance,
// its name in KURAA_SIGNER_PIPE, the first ask on it the token in KURAA_SIGNER_TOKEN (another program of the person's
// could reach a named pipe first: it is not answered, and the host then cannot reach it, and says so).
use std::io::{self, Read, Write};
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;

#[cfg(windows)]
use crate::signer::{hex, random};
use crate::signer::Signer;
use crate::wire::serve;

/// The two halves of a channel as one.
pub(crate) struct Duplex<R, W> {
    pub(crate) r: R,
    pub(crate) w: W,
}

impl<R: Read, W> Read for Duplex<R, W> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        self.r.read(buf)
    }
}

impl<R, W: Write> Write for Duplex<R, W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.w.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.w.flush()
    }
}

/// A channel made for a host about to be started: `give` it to the command, start it, then `answer`.
pub struct Channel {
    #[cfg(unix)]
    ends: Option<(io::PipeReader, io::PipeWriter)>,
    #[cfg(unix)]
    ours: (io::PipeReader, io::PipeWriter),
    #[cfg(windows)]
    pipe: windows::Pipe,
    #[cfg(windows)]
    token: [u8; 32],
}

impl Channel {
    /// A channel made, and `command` told of it (its environment; on a Mac and Linux, the two pipes put at fds 3 and 4 as
    /// it starts).
    pub fn give(command: &mut Command) -> io::Result<Channel> {
        Self::give_imp(command)
    }

    #[cfg(unix)]
    fn give_imp(command: &mut Command) -> io::Result<Channel> {
        use std::os::fd::AsRawFd;
        use std::os::unix::process::CommandExt;
        let (asks, asked) = io::pipe()?;
        let (answers, answered) = io::pipe()?;
        let (a, b) = (answers.as_raw_fd(), asked.as_raw_fd());
        command.env("KURAA_SIGNER_FDS", "3,4");
        // In the child, before it runs: each put out of the way of 3 and 4 first (F_DUPFD: the lowest free from 10, not
        // closed on exec), then at 3 and 4.
        unsafe {
            command.pre_exec(move || {
                let a = libc::fcntl(a, libc::F_DUPFD, 10);
                let b = libc::fcntl(b, libc::F_DUPFD, 10);
                if a < 0 || b < 0 || libc::dup2(a, 3) < 0 || libc::dup2(b, 4) < 0 {
                    return Err(io::Error::last_os_error());
                }
                libc::close(a);
                libc::close(b);
                Ok(())
            });
        }
        Ok(Channel { ends: Some((answers, asked)), ours: (asks, answered) })
    }

    #[cfg(windows)]
    fn give_imp(command: &mut Command) -> io::Result<Channel> {
        let name = random::<16>();
        let token = random::<32>();
        let path = format!(r"\\.\pipe\kuraa-signer-{}", hex(&name));
        let pipe = windows::Pipe::new(&path)?;
        command.env("KURAA_SIGNER_PIPE", &path);
        command.env("KURAA_SIGNER_TOKEN", hex(&token));
        Ok(Channel { pipe, token })
    }

    /// The host started: the channel's other ends let go of here (so that its going is heard), and its asks answered by
    /// `signer` on a thread of their own until it closes.
    pub fn answer(self, signer: Arc<Mutex<Signer>>) -> io::Result<JoinHandle<()>> {
        self.answer_imp(signer)
    }

    #[cfg(unix)]
    fn answer_imp(mut self, signer: Arc<Mutex<Signer>>) -> io::Result<JoinHandle<()>> {
        drop(self.ends.take());
        let (r, w) = self.ours;
        std::thread::Builder::new().name("kuraa-signer".into()).spawn(move || {
            if let Err(e) = serve(Duplex { r, w }, &signer, None) {
                eprintln!("[signer] the host's channel failed: {e}");
            }
        })
    }

    /// A channel for a host that runs in this process (an iPhone's, in a thread of the app's: 0743, step 4), answered by
    /// `signer` on a thread of its own until the host's ends are closed: the host's two fds, its answers' and its asks',
    /// to give it as KURAA_SIGNER_FDS says them, and to close once it is gone.
    #[cfg(unix)]
    pub fn within(signer: Arc<Mutex<Signer>>) -> io::Result<(std::os::fd::OwnedFd, std::os::fd::OwnedFd)> {
        let (asks, asked) = io::pipe()?;
        let (answers, answered) = io::pipe()?;
        std::thread::Builder::new().name("kuraa-signer".into()).spawn(move || {
            if let Err(e) = serve(Duplex { r: asks, w: answered }, &signer, None) {
                eprintln!("[signer] the host's channel failed: {e}");
            }
        })?;
        Ok((answers.into(), asked.into()))
    }

    #[cfg(windows)]
    fn answer_imp(self, signer: Arc<Mutex<Signer>>) -> io::Result<JoinHandle<()>> {
        let Channel { pipe, token } = self;
        std::thread::Builder::new().name("kuraa-signer".into()).spawn(move || {
            let file = match pipe.connected() {
                Ok(f) => f,
                Err(e) => return eprintln!("[signer] the host did not reach its channel: {e}"),
            };
            let w = match file.try_clone() {
                Ok(w) => w,
                Err(e) => return eprintln!("[signer] the host's channel failed: {e}"),
            };
            if let Err(e) = serve(Duplex { r: file, w }, &signer, Some(hex(&token).as_bytes())) {
                eprintln!("[signer] the host's channel failed: {e}");
            }
        })
    }
}

#[cfg(windows)]
pub(crate) mod windows {
    use std::fs::File;
    use std::io;
    use std::os::windows::io::{FromRawHandle, OwnedHandle};

    use windows_sys::Win32::Foundation::{ERROR_PIPE_CONNECTED, GetLastError, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Storage::FileSystem::{FILE_FLAG_FIRST_PIPE_INSTANCE, PIPE_ACCESS_DUPLEX};
    use windows_sys::Win32::System::Pipes::{ConnectNamedPipe, CreateNamedPipeW, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS, PIPE_TYPE_BYTE, PIPE_WAIT};

    /// A named pipe of one instance, made before the host starts.
    pub struct Pipe(OwnedHandle);

    impl Pipe {
        pub fn new(path: &str) -> io::Result<Pipe> {
            let wide: Vec<u16> = path.encode_utf16().chain(Some(0)).collect();
            let h = unsafe {
                CreateNamedPipeW(
                    wide.as_ptr(),
                    PIPE_ACCESS_DUPLEX | FILE_FLAG_FIRST_PIPE_INSTANCE,
                    PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS,
                    1,
                    1 << 20,
                    1 << 20,
                    0,
                    std::ptr::null(),
                )
            };
            if h == INVALID_HANDLE_VALUE {
                return Err(io::Error::last_os_error());
            }
            Ok(Pipe(unsafe { OwnedHandle::from_raw_handle(h as _) }))
        }

        /// Once the host has reached it (blocking until it does).
        pub fn connected(self) -> io::Result<File> {
            use std::os::windows::io::AsRawHandle;
            let ok = unsafe { ConnectNamedPipe(self.0.as_raw_handle() as _, std::ptr::null_mut()) };
            if ok == 0 && unsafe { GetLastError() } != ERROR_PIPE_CONNECTED {
                return Err(io::Error::last_os_error());
            }
            Ok(File::from(self.0))
        }
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use crate::wire::{ask_of, op, read_frame, write_frame, OK};
    use std::fs::File;

    #[test]
    fn a_host_in_this_process_asks_over_its_two_fds_and_its_going_ends_the_thread() {
        let signer = Arc::new(Mutex::new(Signer::new()));
        let (answers, asks) = Channel::within(signer.clone()).unwrap();
        let (mut answers, mut asks) = (File::from(answers), File::from(asks));
        write_frame(&mut asks, &ask_of(op::EPOCH_MAKE, &[b"w", b"notes"])).unwrap();
        let said = read_frame(&mut answers).unwrap().unwrap();
        assert_eq!(said[0], OK);
        // The host gone: its asks end, and the signer's thread with them (nothing held by it any more).
        drop(asks);
        drop(answers);
        let started = std::time::Instant::now();
        while Arc::strong_count(&signer) > 1 {
            assert!(started.elapsed().as_secs() < 5, "the thread answering a host that is gone did not end");
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
    }
}
