// Keys kept in files (0743, step 3: a server's, the command line's, where there is no key store): read into the signer,
// or made by it and written, by the signer alone, so the host never reads them. A key file is as the host writes one
// (keys.ts, keyJson): `{ "publicKey": hex, "secretKey": hex, "format": n, … }`, readable by its account alone.
use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;

use serde_json::Value;
use zeroize::Zeroizing;

use crate::signer::{Kind, Signer};

/// What a key file holds, read into the signer.
pub enum Held {
    /// The key `public` names, held now.
    Held,
    /// No file, or none with a secret in it.
    None,
    /// A secret that is not that key's, or not a key: nothing held.
    Other,
}

/// The key kept in `path` held, where it is `public`'s.
pub fn hold_file(signer: &mut Signer, path: &Path, kind: Kind, public: &str) -> io::Result<Held> {
    let text = match fs::read_to_string(path) {
        Ok(t) => Zeroizing::new(t),
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Held::None),
        Err(e) => return Err(e),
    };
    let Ok(v) = serde_json::from_str::<Value>(&text) else { return Ok(Held::Other) };
    let Some(secret) = v.get("secretKey").and_then(Value::as_str) else { return Ok(Held::None) };
    let secret = Zeroizing::new(secret.to_string());
    Ok(match signer.hold_kept(kind, &secret) {
        Ok(key) if key == public => Held::Held,
        Ok(key) => {
            signer.forget(kind, &key);
            Held::Other
        }
        Err(_) => Held::Other,
    })
}

/// A new key made and held, written to `path` (`format`: the host's key files' form): its public half; None where
/// there is a file there already and `replace` is false (another made it first).
pub fn make_file(signer: &mut Signer, path: &Path, kind: Kind, format: u32, replace: bool) -> io::Result<Option<String>> {
    let (public, kept) = signer.make(kind);
    let body = Zeroizing::new(serde_json::json!({ "publicKey": public, "secretKey": kept.as_str(), "format": format }).to_string());
    // Flushed before it is given its name, and its folder after (as the host's writeAtomic): a power cut never leaves an
    // empty key file. Given its name only where none is there, unless it is to be replaced.
    let next = path.with_file_name(format!(".{}.{}.signer-next", path.file_name().and_then(|n| n.to_str()).unwrap_or("key"), std::process::id()));
    let written = write_private(&next, &body).and_then(|()| if replace { fs::rename(&next, path) } else { fs::hard_link(&next, path) });
    let _ = fs::remove_file(&next);
    if written.is_ok() {
        sync_folder(path);
    }
    match written {
        Ok(()) => Ok(Some(public)),
        Err(e) => {
            signer.forget(kind, &public);
            if e.kind() == io::ErrorKind::AlreadyExists {
                Ok(None)
            } else {
                Err(e)
            }
        }
    }
}

fn write_private(path: &Path, body: &str) -> io::Result<()> {
    let mut o = OpenOptions::new();
    o.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        o.mode(0o600);
    }
    let mut f = o.open(path)?;
    f.write_all(body.as_bytes())?;
    f.sync_all()
}

fn sync_folder(path: &Path) {
    #[cfg(unix)]
    if let Some(dir) = path.parent() {
        let _ = fs::File::open(dir).and_then(|d| d.sync_all());
    }
    #[cfg(not(unix))]
    let _ = path;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn makes_a_key_file_once_and_holds_it_again() {
        let dir = std::env::temp_dir().join(format!("kuraa-signer-files-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("signing.json");
        let _ = fs::remove_file(&file);
        let mut s = Signer::new();
        let public = make_file(&mut s, &file, Kind::Sign, 1, false).unwrap().unwrap();
        assert!(make_file(&mut s, &file, Kind::Sign, 1, false).unwrap().is_none());
        let mut other = Signer::new();
        assert!(matches!(hold_file(&mut other, &file, Kind::Sign, &public).unwrap(), Held::Held));
        assert!(other.holds(Kind::Sign, &public));
        assert!(matches!(hold_file(&mut other, &file, Kind::Sign, &"00".repeat(32)).unwrap(), Held::Other));
        assert!(matches!(hold_file(&mut other, &dir.join("none.json"), Kind::Sign, &public).unwrap(), Held::None));
        let replaced = make_file(&mut s, &file, Kind::Sign, 1, true).unwrap().unwrap();
        assert_ne!(replaced, public);
        let _ = fs::remove_dir_all(&dir);
    }
}
