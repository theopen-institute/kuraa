//! Spike: old versions of large files fetched when opened ("tier 2"), on the libgit2 Kuraa carries (1.9.2).
//!
//! A device keeps every commit and tree, and every blob of its current files, but not old versions of large files.
//! An object store plugged into libgit2 (`git_odb_backend`, at the lowest priority) knows which ids it let go of,
//! with their type and size, and fetches one from a holder (here: another repository on this disk) when libgit2 reads
//! it. The question: does libgit2 work that way for what Kuraa asks of it, and what happens when the holder is away?
//!
//!   cargo run --release -- <empty work folder>
use git2::build::CheckoutBuilder;
use git2::{DiffFindOptions, IndexAddOption, ObjectType, Odb, Oid, Repository, RepositoryInitOptions, Signature, Time};
use libgit2_sys as raw;
use std::collections::{HashMap, HashSet};
use std::error::Error;
use std::ffi::{c_int, c_void, CString};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;

type R<T> = Result<T, Box<dyn Error>>;

/// What Kuraa calls large (`LARGE_FILE_BYTES`, 0108).
const LARGE: usize = 1 << 20;

// ---------------------------------------------------------------------------------------------------------------
// The object store that fetches what the device let go of.

struct Lazy {
    holder: PathBuf,
    /// The device's own repository, where a fetched object is kept when `keep` is set.
    local: PathBuf,
    /// The ids let go of, with their type and size: answered without fetching.
    promised: HashMap<Oid, (ObjectType, usize)>,
    online: AtomicBool,
    keep: AtomicBool,
    fetched: Mutex<Vec<Oid>>,
    headers: AtomicUsize,
    exists: AtomicUsize,
}

#[repr(C)]
struct Backend {
    parent: raw::git_odb_backend,
    lazy: &'static Lazy,
}

fn lazy_of(b: *mut raw::git_odb_backend) -> &'static Lazy {
    unsafe { (*(b as *mut Backend)).lazy }
}

fn oid_of(id: *const raw::git_oid) -> Oid {
    unsafe { Oid::from_bytes(&(*id).id).unwrap() }
}

fn raw_kind(k: ObjectType) -> raw::git_object_t {
    match k {
        ObjectType::Blob => raw::GIT_OBJECT_BLOB,
        ObjectType::Tree => raw::GIT_OBJECT_TREE,
        ObjectType::Commit => raw::GIT_OBJECT_COMMIT,
        ObjectType::Tag => raw::GIT_OBJECT_TAG,
        _ => raw::GIT_OBJECT_ANY,
    }
}

fn set_error(msg: &str) -> c_int {
    let m = CString::new(msg).unwrap();
    unsafe { raw::git_error_set_str(raw::GIT_ERROR_ODB as c_int, m.as_ptr()) };
    -1
}

fn fetch(lazy: &Lazy, oid: Oid) -> R<(ObjectType, Vec<u8>)> {
    let holder = Repository::open(&lazy.holder)?;
    let odb = holder.odb()?;
    let obj = odb.read(oid)?;
    let got = (obj.kind(), obj.data().to_vec());
    if lazy.keep.load(Ordering::SeqCst) {
        // Kept as any object is, by a repository opened apart: its next read finds it there, not here.
        Repository::open(&lazy.local)?.odb()?.write(got.0, &got.1)?;
    }
    Ok(got)
}

extern "C" fn lazy_read(
    data: *mut *mut c_void,
    len: *mut usize,
    kind: *mut raw::git_object_t,
    b: *mut raw::git_odb_backend,
    id: *const raw::git_oid,
) -> c_int {
    let lazy = lazy_of(b);
    let oid = oid_of(id);
    if !lazy.promised.contains_key(&oid) {
        return raw::GIT_ENOTFOUND as c_int;
    }
    if !lazy.online.load(Ordering::SeqCst) {
        return set_error(&format!("{oid} is on the holder, which is out of reach"));
    }
    match fetch(lazy, oid) {
        Ok((k, bytes)) => unsafe {
            let buf = raw::git_odb_backend_data_alloc(b, bytes.len());
            if buf.is_null() {
                return set_error("out of memory");
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), buf as *mut u8, bytes.len());
            *data = buf;
            *len = bytes.len();
            *kind = raw_kind(k);
            lazy.fetched.lock().unwrap().push(oid);
            0
        },
        Err(e) => set_error(&format!("fetching {oid}: {e}")),
    }
}

extern "C" fn lazy_read_header(
    len: *mut usize,
    kind: *mut raw::git_object_t,
    b: *mut raw::git_odb_backend,
    id: *const raw::git_oid,
) -> c_int {
    let lazy = lazy_of(b);
    match lazy.promised.get(&oid_of(id)) {
        Some(&(k, size)) => unsafe {
            *len = size;
            *kind = raw_kind(k);
            lazy.headers.fetch_add(1, Ordering::SeqCst);
            0
        },
        None => raw::GIT_ENOTFOUND as c_int,
    }
}

extern "C" fn lazy_exists(b: *mut raw::git_odb_backend, id: *const raw::git_oid) -> c_int {
    let lazy = lazy_of(b);
    if lazy.promised.contains_key(&oid_of(id)) {
        lazy.exists.fetch_add(1, Ordering::SeqCst);
        1
    } else {
        0
    }
}

extern "C" fn lazy_free(b: *mut raw::git_odb_backend) {
    drop(unsafe { Box::from_raw(b as *mut Backend) });
}

/// The repository's `git_odb`: git2 keeps its accessor private; `Odb` is that one pointer (git2 =0.20.4).
fn odb_raw(odb: &Odb) -> *mut raw::git_odb {
    unsafe { *(odb as *const Odb as *const *mut raw::git_odb) }
}

/// Plug the store into this opened repository (each `Repository::open` has an object database of its own).
fn attach(repo: &Repository, lazy: &'static Lazy) -> R<()> {
    let odb = repo.odb()?;
    let mut be = Box::new(Backend { parent: unsafe { std::mem::zeroed() }, lazy });
    unsafe {
        if raw::git_odb_init_backend(&mut be.parent, raw::GIT_ODB_BACKEND_VERSION) != 0 {
            return Err("git_odb_init_backend".into());
        }
    }
    be.parent.read = Some(lazy_read);
    be.parent.read_header = Some(lazy_read_header);
    be.parent.exists = Some(lazy_exists);
    be.parent.free = Some(lazy_free);
    let p = Box::into_raw(be);
    // Priority 0: after the packs (2) and loose objects (1), so only what the device lacks comes here.
    if unsafe { raw::git_odb_add_backend(odb_raw(&odb), p as *mut raw::git_odb_backend, 0) } != 0 {
        return Err(git2::Error::last_error(-1).to_string().into());
    }
    Ok(())
}

// ---------------------------------------------------------------------------------------------------------------
// The workspace: a holder with everything, and a device that let go of old versions of large files.

fn noise(seed: u64, n: usize) -> Vec<u8> {
    let mut x = seed.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1;
    (0..n)
        .map(|_| {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            x as u8
        })
        .collect()
}

/// A few bytes changed: a new version a delta can carry.
fn touched(b: &[u8], seed: u8) -> Vec<u8> {
    let mut v = b.to_vec();
    for i in (0..v.len()).step_by(256 * 1024) {
        v[i] = v[i].wrapping_add(seed);
    }
    v
}

fn commit(repo: &Repository, n: i64, files: &[(&str, Option<&[u8]>)]) -> R<Oid> {
    let wd = repo.workdir().unwrap();
    for (path, content) in files {
        match content {
            Some(b) => fs::write(wd.join(path), b)?,
            None => fs::remove_file(wd.join(path))?,
        }
    }
    let mut index = repo.index()?;
    index.add_all(["*"], IndexAddOption::DEFAULT, None)?;
    index.update_all(["*"], None)?;
    index.write()?;
    let tree = repo.find_tree(index.write_tree()?)?;
    let sig = Signature::new("Spike", "spike@kuraa.invalid", &Time::new(1_800_000_000 + n * 60, 0))?;
    let parent = repo.head().ok().and_then(|h| h.peel_to_commit().ok());
    let parents: Vec<_> = parent.iter().collect();
    Ok(repo.commit(Some("HEAD"), &sig, &sig, &format!("c{n}"), &tree, &parents)?)
}

fn init(path: &Path) -> R<Repository> {
    Ok(Repository::init_opts(path, RepositoryInitOptions::new().initial_head("main"))?)
}

fn blobs_of(repo: &Repository, tree: Oid, out: &mut HashMap<Oid, String>) -> R<()> {
    let tree = repo.find_tree(tree)?;
    tree.walk(git2::TreeWalkMode::PreOrder, |dir, e| {
        if e.kind() == Some(ObjectType::Blob) {
            out.insert(e.id(), format!("{dir}{}", e.name().unwrap_or("")));
        }
        git2::TreeWalkResult::Ok
    })?;
    Ok(())
}

/// What a device lets go of: blobs of LARGE or more that HEAD's tree does not hold.
fn to_let_go(repo: &Repository) -> R<HashMap<Oid, (ObjectType, usize, String)>> {
    let mut current = HashMap::new();
    blobs_of(repo, repo.head()?.peel_to_tree()?.id(), &mut current)?;
    let mut walk = repo.revwalk()?;
    walk.push_glob("refs/heads/*")?;
    let odb = repo.odb()?;
    let mut out = HashMap::new();
    for c in walk {
        let mut all = HashMap::new();
        blobs_of(repo, repo.find_commit(c?)?.tree_id(), &mut all)?;
        for (oid, path) in all {
            if current.contains_key(&oid) {
                continue;
            }
            let (size, kind) = odb.read_header(oid)?;
            if size >= LARGE {
                out.insert(oid, (kind, size, path));
            }
        }
    }
    Ok(out)
}

/// The device's repository, made from the holder's with libgit2 alone (as a phone must): one pack of every commit and
/// tree, and every blob but those let go of.
fn make_device(holder: &Repository, path: &Path, let_go: &HashSet<Oid>) -> R<Repository> {
    let mut pb = holder.packbuilder()?;
    let mut seen = HashSet::new();
    let mut walk = holder.revwalk()?;
    walk.push_head()?;
    for c in walk {
        let c = c?;
        pb.insert_object(c, None)?;
        let mut trees = vec![holder.find_commit(c)?.tree_id()];
        while let Some(t) = trees.pop() {
            if !seen.insert(t) {
                continue;
            }
            pb.insert_object(t, None)?;
            for e in holder.find_tree(t)?.iter() {
                match e.kind() {
                    Some(ObjectType::Tree) => trees.push(e.id()),
                    Some(ObjectType::Blob) if !let_go.contains(&e.id()) && seen.insert(e.id()) => pb.insert_object(e.id(), None)?,
                    _ => {}
                }
            }
        }
    }
    let mut buf = git2::Buf::new();
    pb.write_buf(&mut buf)?;
    let device = init(path)?;
    {
        let odb = device.odb()?;
        let mut w = odb.packwriter()?;
        w.write_all(&buf)?;
        w.commit()?;
    }
    let head = holder.head()?.target().unwrap();
    device.reference("refs/heads/main", head, true, "spike")?;
    println!("device made: one pack of {} KB (the holder's whole history is {} KB)", buf.len() / 1024, size_of_objects(holder.path()) / 1024);
    Ok(device)
}

fn size_of_objects(git_dir: &Path) -> u64 {
    fn walk(p: &Path) -> u64 {
        fs::read_dir(p).map(|rd| rd.flatten().map(|e| {
            let m = e.metadata().unwrap();
            if m.is_dir() { walk(&e.path()) } else { m.len() }
        }).sum()).unwrap_or(0)
    }
    walk(&git_dir.join("objects"))
}

// ---------------------------------------------------------------------------------------------------------------
// The report.

struct Report {
    lazy: &'static Lazy,
    names: HashMap<Oid, String>,
}

impl Report {
    fn step<T>(&self, what: &str, f: impl FnOnce() -> R<T>) -> Option<T> {
        let before = self.lazy.fetched.lock().unwrap().len();
        let (h0, e0) = (self.lazy.headers.load(Ordering::SeqCst), self.lazy.exists.load(Ordering::SeqCst));
        let got = f();
        let fetched: Vec<String> = self.lazy.fetched.lock().unwrap()[before..].iter().map(|o| self.names.get(o).cloned().unwrap_or(o.to_string())).collect();
        let (h, e) = (self.lazy.headers.load(Ordering::SeqCst) - h0, self.lazy.exists.load(Ordering::SeqCst) - e0);
        let quiet = format!("{h} sizes and {e} 'is it there' answered without fetching");
        match &got {
            Ok(_) => println!("  ok    {what}\n        fetched {}: {:?}; {quiet}", fetched.len(), fetched),
            Err(err) => println!("  FAIL  {what}\n        {err}\n        fetched {}: {:?}; {quiet}", fetched.len(), fetched),
        }
        got.ok()
    }
}

fn git(dir: &Path, args: &[&str]) -> (bool, String) {
    let out = Command::new("git").arg("-C").arg(dir).args(args).env("GIT_TERMINAL_PROMPT", "0").output().expect("git");
    let text = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let text: Vec<&str> = text.lines().take(4).collect();
    (out.status.success(), text.join(" | "))
}

fn say_git(dir: &Path, args: &[&str]) {
    let (ok, text) = git(dir, args);
    println!("  {}  git {}\n        {}", if ok { "ok  " } else { "FAIL" }, args.join(" "), if text.len() > 300 { &text[..300] } else { &text });
}

fn main() -> R<()> {
    let work = PathBuf::from(std::env::args().nth(1).ok_or("usage: large-files-spike <empty work folder>")?);
    fs::create_dir_all(&work)?;
    if fs::read_dir(&work)?.next().is_some() {
        return Err("the work folder must be empty".into());
    }
    let work = work.canonicalize()?;

    // The holder: every version of everything.
    let holder_path = work.join("holder");
    let holder = init(&holder_path)?;
    let p1 = noise(1, 3 << 20);
    let p2 = noise(2, 3 << 20);
    let p3 = touched(&p2, 7);
    let old = noise(3, 3 << 20);
    let renamed = touched(&old, 5);
    let keep = noise(9, 2 << 20);
    let c1 = commit(&holder, 1, &[("notes.md", Some(b"one\n")), ("paper.pdf", Some(&p1)), ("keep.pdf", Some(&keep))])?;
    let c2 = commit(&holder, 2, &[("notes.md", Some(b"one\ntwo\n")), ("paper.pdf", Some(&p2)), ("old.pdf", Some(&old))])?;
    let c3 = commit(&holder, 3, &[("notes.md", Some(b"one\ntwo\nthree\n")), ("old.pdf", None), ("renamed.pdf", Some(&renamed))])?;
    let c4 = commit(&holder, 4, &[("notes.md", Some(b"one\ntwo\nthree\nfour\n")), ("paper.pdf", Some(&p3))])?;
    println!("holder: c1 adds paper.pdf v1 and keep.pdf; c2 paper.pdf v2 and old.pdf; c3 old.pdf renamed and changed; c4 paper.pdf v3 (all 2-3 MB)");

    let let_go = to_let_go(&holder)?;
    let names: HashMap<Oid, String> = let_go.iter().map(|(o, (_, _, p))| {
        let v = if *o == Oid::hash_object(ObjectType::Blob, &p1)? { " v1" } else if *o == Oid::hash_object(ObjectType::Blob, &p2)? { " v2" } else { "" };
        Ok::<_, git2::Error>((*o, format!("{p}{v}")))
    }).collect::<Result<_, _>>()?;
    let mut gone: Vec<_> = names.values().cloned().collect();
    gone.sort();
    println!("let go of on the device (old versions of 1 MB or more): {gone:?}");

    let device_path = work.join("device");
    let lazy: &'static Lazy = Box::leak(Box::new(Lazy {
        holder: holder_path.clone(),
        local: device_path.clone(),
        promised: let_go.iter().map(|(o, (k, s, _))| (*o, (*k, *s))).collect(),
        online: AtomicBool::new(true),
        keep: AtomicBool::new(false),
        fetched: Mutex::new(vec![]),
        headers: AtomicUsize::new(0),
        exists: AtomicUsize::new(0),
    }));
    let device = make_device(&holder, &device_path, &let_go.keys().copied().collect())?;
    let report = Report { lazy, names };
    let p1_id = Oid::hash_object(ObjectType::Blob, &p1)?;
    let p2_id = Oid::hash_object(ObjectType::Blob, &p2)?;

    println!("\n1. Without the store: what a device that let go of files sees today");
    {
        let bare = Repository::open(&device_path)?;
        report.step("read paper.pdf v1 (as a merge's base or a past version would)", || Ok(bare.odb()?.read(p1_id).map(|_| ())?));
        report.step("checkout of HEAD (current files only)", || Ok(bare.checkout_head(Some(CheckoutBuilder::new().force()))?));
    }

    attach(&device, lazy)?;
    let odb = device.odb()?;

    println!("\n2. Reading history: commits, trees, sizes (the history view, the file list's sizes)");
    report.step("every commit, every tree, every file's size (odb read_header, as list() does)", || {
        let mut walk = device.revwalk()?;
        walk.push_head()?;
        walk.set_sorting(git2::Sort::TIME)?;
        let mut n = 0;
        for c in walk {
            let mut blobs = HashMap::new();
            blobs_of(&device, device.find_commit(c?)?.tree_id(), &mut blobs)?;
            for oid in blobs.keys() {
                odb.read_header(*oid)?;
                n += 1;
            }
        }
        println!("        {n} file versions sized");
        Ok(())
    });
    report.step("exists(paper.pdf v1), as Repository.exists does", || if odb.exists(p1_id) { Ok(()) } else { Err("said missing".into()) });
    report.step("status of the working tree", || Ok(println!("        {} entries changed", device.statuses(None)?.len())));
    report.step("tree diffs of every commit with its parent (no renames: Kuraa's own diff compares ids)", || {
        for (a, b) in [(c1, c2), (c2, c3), (c3, c4)] {
            let d = device.diff_tree_to_tree(Some(&device.find_commit(a)?.tree()?), Some(&device.find_commit(b)?.tree()?), None)?;
            let _ = d.deltas().count();
        }
        Ok(())
    });
    report.step("c2 → c3 with findSimilar({ renames: true }), as withRenames does", || {
        let mut d = device.diff_tree_to_tree(Some(&device.find_commit(c2)?.tree()?), Some(&device.find_commit(c3)?.tree()?), None)?;
        d.find_similar(Some(DiffFindOptions::new().renames(true)))?;
        let r: Vec<_> = d.deltas().filter(|x| x.status() == git2::Delta::Renamed).map(|x| format!("{:?} → {:?}", x.old_file().path().unwrap(), x.new_file().path().unwrap())).collect();
        println!("        renames found: {r:?}");
        Ok(())
    });
    report.step("the same, renames by the same content only (exact_match_only)", || {
        let mut d = device.diff_tree_to_tree(Some(&device.find_commit(c2)?.tree()?), Some(&device.find_commit(c3)?.tree()?), None)?;
        d.find_similar(Some(DiffFindOptions::new().renames(true).exact_match_only(true)))?;
        Ok(())
    });

    println!("\n3. Opening and restoring past versions");
    report.step("read paper.pdf v1 (a merge's base; a past version shown)", || {
        let o = odb.read(p1_id)?;
        if o.data() == &p1[..] { Ok(()) } else { Err("wrong bytes".into()) }
    });
    report.step("read paper.pdf v1 again, not kept: fetched again", || Ok(odb.read(p1_id).map(|_| ())?));
    lazy.keep.store(true, Ordering::SeqCst);
    report.step("read paper.pdf v2, kept as it comes", || Ok(odb.read(p2_id).map(|_| ())?));
    report.step("read paper.pdf v2 again: from the device now", || Ok(odb.read(p2_id).map(|_| ())?));
    lazy.keep.store(false, Ordering::SeqCst);
    report.step("checkout of paper.pdf alone from c1, force (Kuraa's restore, line 1360)", || {
        device.checkout_tree(&device.find_object(c1, None)?, Some(CheckoutBuilder::new().force().path("paper.pdf").disable_pathspec_match(true)))?;
        if fs::read(device_path.join("paper.pdf"))? == p1 { Ok(()) } else { Err("working tree not restored".into()) }
    });
    report.step("checkout of HEAD again, force", || Ok(device.checkout_head(Some(CheckoutBuilder::new().force()))?));
    report.step("checkout of c1's whole tree, safe (line 1370), then back to HEAD", || {
        device.checkout_tree(&device.find_object(c1, None)?, Some(CheckoutBuilder::new().safe()))?;
        device.set_head_detached(c1)?;
        device.checkout_tree(&device.find_object(c4, None)?, Some(CheckoutBuilder::new().safe()))?;
        device.set_head("refs/heads/main")?;
        Ok(())
    });

    println!("\n4. Making a tree that names a version not on the device (restoring without reading it)");
    report.step("treebuilder: c4's tree with paper.pdf v1 put back (strict object creation)", || {
        let mut tb = device.treebuilder(Some(&device.find_commit(c4)?.tree()?))?;
        tb.insert("paper.pdf", p1_id, 0o100644)?;
        tb.write()?;
        Ok(())
    });

    println!("\n5. Packs between devices");
    report.step("a whole pack of the history for a device with nothing (libgit2's pack builder)", || {
        let mut pb = device.packbuilder()?;
        let mut walk = device.revwalk()?;
        walk.push_head()?;
        pb.insert_walk(&mut walk)?;
        let mut buf = git2::Buf::new();
        pb.write_buf(&mut buf)?;
        println!("        {} KB", buf.len() / 1024);
        Ok(())
    });
    report.step("a pack of c4 for a device that has c3", || {
        let mut pb = device.packbuilder()?;
        let mut walk = device.revwalk()?;
        walk.push(c4)?;
        walk.hide(c3)?;
        pb.insert_walk(&mut walk)?;
        let mut buf = git2::Buf::new();
        pb.write_buf(&mut buf)?;
        Ok(())
    });
    // A thin pack whose delta's base is a version the device let go of: a branch on the holder from c1, paper.pdf v1
    // changed a little. git's own pack-objects makes it thin against c1, which the device has (but not paper.pdf v1).
    let side = {
        let base = holder.find_commit(c1)?;
        let blob = holder.blob(&touched(&p1, 3))?;
        let mut tb = holder.treebuilder(Some(&base.tree()?))?;
        tb.insert("paper.pdf", blob, 0o100644)?;
        let tree = holder.find_tree(tb.write()?)?;
        let sig = Signature::new("Spike", "spike@kuraa.invalid", &Time::new(1_800_001_000, 0))?;
        holder.commit(Some("refs/heads/side"), &sig, &sig, "side", &tree, &[&base])?
    };
    let thin = {
        let mut child = Command::new("git").arg("-C").arg(&holder_path).args(["pack-objects", "--thin", "--stdout", "--revs"])
            .stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).spawn()?;
        child.stdin.take().unwrap().write_all(format!("{side}\n^{c1}\n").as_bytes())?;
        child.wait_with_output()?.stdout
    };
    println!("  (a thin pack of the side branch from git pack-objects --thin: {} KB, paper.pdf as a delta on v1)", thin.len() / 1024);
    let take_thin = |repo: &Repository| -> R<()> {
        let odb = repo.odb()?;
        let mut w = odb.packwriter()?;
        w.write_all(&thin)?;
        w.commit()?;
        let tree = repo.find_commit(side)?.tree()?;
        let id = tree.get_name("paper.pdf").unwrap().id();
        if repo.odb()?.read(id)?.data() == &touched(&p1, 3)[..] { Ok(()) } else { Err("wrong bytes".into()) }
    };

    println!("\n6. The holder out of reach");
    lazy.online.store(false, Ordering::SeqCst);
    let packs_before: Vec<_> = fs::read_dir(device_path.join(".git/objects/pack"))?.flatten().map(|e| e.file_name()).collect();
    report.step("take the thin pack (its delta's base let go of)", || take_thin(&device));
    let packs_after: Vec<_> = fs::read_dir(device_path.join(".git/objects/pack"))?.flatten().map(|e| e.file_name()).collect();
    println!("        files in objects/pack: {} before, {} after", packs_before.len(), packs_after.len());
    report.step("every commit, tree and size, as in 2", || {
        let mut walk = device.revwalk()?;
        walk.push_head()?;
        for c in walk {
            let mut blobs = HashMap::new();
            blobs_of(&device, device.find_commit(c?)?.tree_id(), &mut blobs)?;
            for oid in blobs.keys() { odb.read_header(*oid)?; }
        }
        Ok(())
    });
    report.step("read paper.pdf v1", || Ok(odb.read(p1_id).map(|_| ())?));
    report.step("c2 → c3 with findSimilar({ renames: true })", || {
        let mut d = device.diff_tree_to_tree(Some(&device.find_commit(c2)?.tree()?), Some(&device.find_commit(c3)?.tree()?), None)?;
        d.find_similar(Some(DiffFindOptions::new().renames(true)))?;
        let r = d.deltas().filter(|x| x.status() == git2::Delta::Renamed).count();
        println!("        renames found: {r}");
        Ok(())
    });
    let notes_before = fs::read(device_path.join("notes.md"))?;
    let index_before = device.index()?.iter().map(|e| (String::from_utf8_lossy(&e.path).into_owned(), e.id)).collect::<Vec<_>>();
    report.step("checkout of c1's whole tree, safe", || {
        device.checkout_tree(&device.find_object(c1, None)?, Some(CheckoutBuilder::new().safe()))?;
        Ok(())
    });
    let notes_after = fs::read(device_path.join("notes.md"))?;
    let mut index = device.index()?;
    index.read(true)?;
    let index_after = index.iter().map(|e| (String::from_utf8_lossy(&e.path).into_owned(), e.id)).collect::<Vec<_>>();
    println!("        notes.md {}; paper.pdf in the folder {}; the index {}; status: {} changed",
        if notes_before == notes_after { "as it was" } else { "CHANGED to c1's" },
        if fs::read(device_path.join("paper.pdf"))? == p3 { "as it was (v3)" } else { "CHANGED" },
        if index_before == index_after { "as it was" } else { "CHANGED" },
        device.statuses(None)?.len());
    report.step("checkout of HEAD, force, to mend the folder (current files only)", || Ok(device.checkout_head(Some(CheckoutBuilder::new().force()))?));
    report.step("checkout of paper.pdf alone from c2, force (v2 was kept in 3)", || {
        device.checkout_tree(&device.find_object(c2, None)?, Some(CheckoutBuilder::new().force().path("paper.pdf").disable_pathspec_match(true)))?;
        Ok(())
    });
    println!("        paper.pdf in the folder: {}", if fs::read(device_path.join("paper.pdf"))? == p2 { "v2, from the device" } else { "not v2" });
    device.checkout_head(Some(CheckoutBuilder::new().force()))?;
    // The mend: what a checkout will write, fetched (and kept) before it writes anything.
    let fetch_first = |to: Oid| -> R<()> {
        let plain_repo = Repository::open(&device_path)?;
        let plain = plain_repo.odb()?;
        let d = device.diff_tree_to_tree(Some(&device.head()?.peel_to_tree()?), Some(&device.find_commit(to)?.tree()?), None)?;
        let need: Vec<Oid> = d.deltas().map(|x| x.new_file().id()).filter(|o| !o.is_zero() && !plain.exists(*o)).collect();
        lazy.keep.store(true, Ordering::SeqCst);
        let got: Result<Vec<_>, _> = need.iter().map(|o| odb.read(*o).map(|_| ())).collect();
        lazy.keep.store(false, Ordering::SeqCst);
        got?;
        device.checkout_tree(&device.find_object(to, None)?, Some(CheckoutBuilder::new().safe()))?;
        Ok(())
    };
    report.step("fetch first, then check out c2's whole tree (old.pdf let go of)", || fetch_first(c2));
    println!("        notes.md {}; status: {} changed",
        if fs::read(device_path.join("notes.md"))? == b"one\ntwo\nthree\nfour\n" { "as it was" } else { "CHANGED" },
        device.statuses(None)?.len());
    lazy.online.store(true, Ordering::SeqCst);
    report.step("back in reach: take the thin pack again", || take_thin(&device));
    let plain_repo = Repository::open(&device_path)?;
    let plain = plain_repo.odb()?;
    println!("        paper.pdf v1 on the device after: {} (the indexer adds a thin pack's missing bases to it)", if plain.exists(p1_id) { "yes" } else { "no" });
    report.step("back in reach: fetch first, then check out c2's whole tree, and back", || {
        fetch_first(c2)?;
        device.checkout_tree(&device.find_object(c4, None)?, Some(CheckoutBuilder::new().safe()))?;
        Ok(())
    });
    let old_id = *let_go.iter().find(|(_, (_, _, p))| p == "old.pdf").unwrap().0;
    println!("        old.pdf kept on the device by it: {}", if Repository::open(&device_path)?.odb()?.exists(old_id) { "yes" } else { "no" });

    println!("\n7. The git program beside it (computers run git gc and the like on the same repository)");
    let gd = work.join("device-git");
    make_device(&holder, &gd, &let_go.keys().copied().collect())?;
    Repository::open(&gd)?.checkout_head(Some(CheckoutBuilder::new().force()))?;
    let missing = |what: &str| -> R<()> {
        let mut gone = vec![];
        for (o, (_, _, p)) in &let_go {
            let there = Command::new("git").arg("-C").arg(&gd).args(["cat-file", "-e", &o.to_string()])
                .env("GIT_NO_LAZY_FETCH", "1").stderr(std::process::Stdio::null()).status()?.success();
            if !there { gone.push(p.clone()); }
        }
        gone.sort();
        println!("        {what}: still let go of on the device: {gone:?}");
        Ok(())
    };
    println!("  a fresh device as libgit2 makes it, unmarked:");
    say_git(&gd, &["fsck", "--connectivity-only"]);
    say_git(&gd, &["repack", "-a", "-d"]);
    say_git(&gd, &["gc", "--auto"]);
    println!("  marked as git's own partial clone (extensions.partialClone, its packs .promisor), the holder out of git's reach:");
    let nowhere = work.join("no-such-holder");
    for (k, v) in [("core.repositoryformatversion", "1"), ("extensions.partialClone", "holder"), ("remote.holder.url", nowhere.to_str().unwrap()), ("remote.holder.promisor", "true"), ("remote.holder.partialclonefilter", "blob:limit=1m")] {
        git(&gd, &["config", k, v]);
    }
    for e in fs::read_dir(gd.join(".git/objects/pack"))?.flatten() {
        let n = e.path();
        if n.extension().is_some_and(|x| x == "pack") {
            fs::write(n.with_extension("promisor"), "")?;
        }
    }
    say_git(&gd, &["fsck", "--connectivity-only"]);
    say_git(&gd, &["repack", "-a", "-d"]);
    say_git(&gd, &["gc"]);
    say_git(&gd, &["status", "--short"]);
    missing("after fsck, repack, gc and status")?;
    say_git(&gd, &["cat-file", "-s", &old_id.to_string()]);
    println!("  libgit2 opening the repository marked so:");
    report.step("Repository::open, as libgit2 is", || Ok(Repository::open(&gd).map(|_| ())?));
    unsafe { git2::opts::set_extensions(&["partialclone"])? };
    report.step("Repository::open with set_extensions([\"partialclone\"]), the store attached, read old.pdf", || {
        let r = Repository::open(&gd)?;
        attach(&r, lazy)?;
        r.odb()?.read(old_id)?;
        Ok(())
    });
    println!("  the holder in git's reach (a server with the git program):");
    for (k, v) in [("uploadpack.allowFilter", "true"), ("uploadpack.allowAnySHA1InWant", "true")] {
        git(&holder_path, &["config", k, v]);
    }
    git(&gd, &["config", "remote.holder.url", holder_path.to_str().unwrap()]);
    say_git(&gd, &["cat-file", "-s", &old_id.to_string()]);
    missing("after git read old.pdf")?;
    Ok(())
}
