// The asks as the host sends them (0743, step 2: packages/host/src/signerPipe.ts), over a channel it blocks on: a socket
// given to it as it starts (a Mac's, Linux's), a named pipe (Windows'). Each ask a frame, each answer a frame:
//
//   frame:  its length (u32, little-endian), then its body
//   ask:    its operation (u8), then its fields, each its length (u32 LE) then its bytes (text as UTF-8)
//   answer: OK (0) then its fields; REFUSED (1) then why (one field); NO (2): it did not open, nothing more
//
// A channel that closes ends it; a frame that is not an ask is answered REFUSED, and the next read as the one after.
use std::io::{self, Read, Write};
use std::sync::Mutex;

use crate::signer::{Kind, Refused, Role, Signer, NONCE, TAG};

pub const OK: u8 = 0;
pub const REFUSED: u8 = 1;
pub const NO: u8 = 2;

/// The operations, as signerCore.ts's SignerBackend names them.
pub mod op {
    pub const ADOPT: u8 = 1;
    pub const FORGET: u8 = 2;
    pub const SIGN: u8 = 3;
    pub const OPEN: u8 = 4;
    pub const EPOCH_MAKE: u8 = 5;
    pub const EPOCH_SEAL_BACK: u8 = 6;
    pub const EPOCH_OPEN_BACK: u8 = 7;
    pub const LOCKBOX_SEAL: u8 = 8;
    pub const LOCKBOX_OPEN: u8 = 9;
    pub const BLOCK_SEAL: u8 = 10;
    pub const BLOCK_OPEN: u8 = 11;
    /// The first ask on a channel others could reach (Windows' named pipe): the token the host was given as it started.
    pub const HELLO: u8 = 12;
    /// A key kept in a file read into the signer (step 3, files.rs): held ("1"), another's ("0"); NO where none is kept.
    pub const HOLD_FILE: u8 = 13;
    /// A new key made and written to a file: its public half; NO where a file is there already and is not to be replaced.
    pub const MAKE_FILE: u8 = 14;
    /// What was asked to be signed since the signer started (step 5): its log, as JSON.
    pub const SIGNED: u8 = 15;
}

/// The longest frame taken: a pack block (at most a few MiB) and its fields, with room.
pub const MOST: usize = 64 << 20;

fn fields(body: &[u8]) -> Option<Vec<&[u8]>> {
    let mut out = Vec::new();
    let mut at = 0;
    while at < body.len() {
        let len = u32::from_le_bytes(body.get(at..at + 4)?.try_into().ok()?) as usize;
        at += 4;
        out.push(body.get(at..at + len)?);
        at += len;
    }
    Some(out)
}

fn text(field: &[u8]) -> Result<&str, Refused> {
    std::str::from_utf8(field).map_err(|_| Refused("Not answered: a field is not text.".into()))
}

/// An answer's frame body: its status, then its fields.
pub fn answer_of(status: u8, out: &[&[u8]]) -> Vec<u8> {
    let mut a = Vec::with_capacity(1 + out.iter().map(|f| 4 + f.len()).sum::<usize>());
    a.push(status);
    for f in out {
        a.extend_from_slice(&(f.len() as u32).to_le_bytes());
        a.extend_from_slice(f);
    }
    a
}

/// An ask's frame body: its operation, then its fields (how the host sends one; tests' too).
pub fn ask_of(op: u8, fields: &[&[u8]]) -> Vec<u8> {
    let mut a = answer_of(op, fields);
    a[0] = op;
    a
}

fn refused(why: &str) -> Vec<u8> {
    answer_of(REFUSED, &[why.as_bytes()])
}

fn yes_no(ok: bool) -> Vec<u8> {
    answer_of(if ok { OK } else { NO }, &[])
}

/// One ask answered: its answer's frame body.
pub fn answer(signer: &Mutex<Signer>, body: &[u8]) -> Vec<u8> {
    let Some((&op, rest)) = body.split_first() else { return refused("Not answered: an empty ask.") };
    let Some(f) = fields(rest) else { return refused("Not answered: the ask's fields are cut short.") };
    match answered(signer, op, &f) {
        Ok(a) => a,
        Err(Refused(why)) => refused(&why),
    }
}

fn want(f: &[&[u8]], n: usize) -> Result<(), Refused> {
    if f.len() == n {
        Ok(())
    } else {
        Err(Refused(format!("Not answered: {n} fields were wanted, {} given.", f.len())))
    }
}

fn kind_of(field: &[u8]) -> Result<Kind, Refused> {
    Kind::named(text(field)?).ok_or_else(|| Refused("Not answered: no such kind of key.".into()))
}

fn answered(signer: &Mutex<Signer>, op: u8, f: &[&[u8]]) -> Result<Vec<u8>, Refused> {
    let mut s = signer.lock().unwrap_or_else(|e| e.into_inner());
    Ok(match op {
        op::ADOPT => {
            want(f, 3)?;
            let key = s.adopt(kind_of(f[0])?, f[1], (!f[2].is_empty()).then_some(f[2]))?;
            answer_of(OK, &[key.as_bytes()])
        }
        op::FORGET => {
            want(f, 2)?;
            s.forget(kind_of(f[0])?, text(f[1])?);
            answer_of(OK, &[])
        }
        op::SIGN => {
            want(f, 3)?;
            let role = Role::named(text(f[0])?).ok_or_else(|| Refused("Not signed: no such role.".into()))?;
            answer_of(OK, &[&s.sign(role, text(f[1])?, f[2])?])
        }
        op::OPEN => {
            want(f, 3)?;
            match s.open(text(f[0])?, f[1], text(f[2])?)? {
                Some(plain) => answer_of(OK, &[&plain]),
                None => yes_no(false),
            }
        }
        op::EPOCH_MAKE => {
            want(f, 2)?;
            let id = s.epoch_make(text(f[0])?, text(f[1])?);
            answer_of(OK, &[id.as_bytes()])
        }
        op::EPOCH_SEAL_BACK => {
            want(f, 3)?;
            answer_of(OK, &[&s.epoch_seal_back(text(f[0])?, text(f[1])?, f[2])?])
        }
        op::EPOCH_OPEN_BACK => {
            want(f, 6)?;
            yes_no(s.epoch_open_back(text(f[0])?, f[1], f[2], text(f[3])?, text(f[4])?, text(f[5])?))
        }
        op::LOCKBOX_SEAL => {
            want(f, 2)?;
            answer_of(OK, &[&s.lockbox_seal(text(f[0])?, text(f[1])?)?])
        }
        op::LOCKBOX_OPEN => {
            want(f, 5)?;
            yes_no(s.lockbox_open(text(f[0])?, f[1], text(f[2])?, text(f[3])?, text(f[4])?))
        }
        op::BLOCK_SEAL => {
            want(f, 3)?;
            let mut body = f[2].to_vec();
            let (nonce, tag) = s.block_seal(text(f[0])?, f[1], &mut body)?;
            answer_of(OK, &[&body, &nonce, &tag])
        }
        op::BLOCK_OPEN => {
            want(f, 5)?;
            if f[3].len() != NONCE || f[4].len() != TAG {
                return Ok(yes_no(false));
            }
            let mut body = f[2].to_vec();
            if s.block_open(text(f[0])?, f[1], &mut body, f[3], f[4]) {
                answer_of(OK, &[&body])
            } else {
                yes_no(false)
            }
        }
        op::HELLO => answer_of(OK, &[]),
        op::HOLD_FILE => {
            want(f, 3)?;
            let path = std::path::Path::new(text(f[0])?);
            match crate::files::hold_file(&mut s, path, kind_of(f[1])?, text(f[2])?).map_err(|e| Refused(format!("Not read: {e}")))? {
                crate::files::Held::Held => answer_of(OK, &[b"1"]),
                crate::files::Held::Other => answer_of(OK, &[b"0"]),
                crate::files::Held::None => yes_no(false),
            }
        }
        op::MAKE_FILE => {
            want(f, 4)?;
            let path = std::path::Path::new(text(f[0])?);
            let format = text(f[2])?.parse::<u32>().map_err(|_| Refused("Not made: no such form.".into()))?;
            match crate::files::make_file(&mut s, path, kind_of(f[1])?, format, f[3] == b"1").map_err(|e| Refused(format!("Not made: {e}")))? {
                Some(public) => answer_of(OK, &[public.as_bytes()]),
                None => yes_no(false),
            }
        }
        op::SIGNED => {
            want(f, 0)?;
            answer_of(OK, &[s.signed().to_string().as_bytes()])
        }
        _ => return Err(Refused(format!("Not answered: no ask {op}."))),
    })
}

/// A frame read: None where the channel closed before one began.
pub fn read_frame(r: &mut impl Read) -> io::Result<Option<Vec<u8>>> {
    let mut len = [0u8; 4];
    match r.read_exact(&mut len) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e),
    }
    let len = u32::from_le_bytes(len) as usize;
    if len > MOST {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "a frame longer than the signer takes"));
    }
    let mut body = vec![0u8; len];
    r.read_exact(&mut body)?;
    Ok(Some(body))
}

pub fn write_frame(w: &mut impl Write, body: &[u8]) -> io::Result<()> {
    w.write_all(&(body.len() as u32).to_le_bytes())?;
    w.write_all(body)?;
    w.flush()
}

/// Asks answered on a channel, in turn, until it closes. `token`: where given, the first ask must be HELLO with it, or
/// the channel is let go of unanswered (Windows' named pipe, which another program of the person's could reach first).
pub fn serve(mut channel: impl Read + Write, signer: &Mutex<Signer>, token: Option<&[u8]>) -> io::Result<()> {
    if let Some(token) = token {
        let Some(hello) = read_frame(&mut channel)? else { return Ok(()) };
        let said = hello.split_first().and_then(|(&op, rest)| (op == op::HELLO).then(|| fields(rest)).flatten());
        let ok = matches!(said.as_deref(), Some([t]) if *t == token);
        write_frame(&mut channel, &if ok { answer_of(OK, &[]) } else { refused("Not answered: not the host this signer was started for.") })?;
        if !ok {
            return Ok(());
        }
    }
    while let Some(ask) = read_frame(&mut channel)? {
        write_frame(&mut channel, &answer(signer, &ask))?;
    }
    Ok(())
}
