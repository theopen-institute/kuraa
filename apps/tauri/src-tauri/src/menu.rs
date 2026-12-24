// The app's menu, as the Electron app's (main.ts's buildMenu), with Kuraa's items in it (0369, step 4): the app's own
// are fixed here; Kuraa's are the page's commands, which the System menu bar component puts in it through the
// platform's `menuBar` (`set_kuraa`), each in the menu it names, beside the app's own. Chosen, the page is told
// (`kuraa:<id>`); a page leaving takes them away. Each window's page its own (0613 L12: a person's window beside the
// main one, 0479): the menu bar shows those of the Kuraa window last in front (people::front, its menu made again as
// that changes), and a choice of one is told the page that put it there.
//
// The app's own: on a Mac, the app's menu (About, Check for Updates…, Services, Hide, Quit; Kuraa's Settings among
// them); File (Kuraa's New Document and Add a workspace…, then Close Window); Edit's standard items, which the webview
// needs for ⌘C, ⌘V and the like; View (Kuraa's first; Reload, the developer tools on ⌥⌘J, not ⌥⌘I, which is the page's
// own: a new R chunk; zoom; full screen); Kuraa's menus of their own (Go, Document, Tools); Window; Help (Kuraa's
// Markdown and Shortcuts, and Show Log File). Find (⌘F) is the page's own, so no item of the app's takes its key. Keep
// Kuraa in the Menu Bar (0244, tray.rs) follows Kuraa's items in the app's menu (in File elsewhere), where a tray can be.
//
// A key of Kuraa's: the page has it first (the webview gives a menu only the keys its page leaves), so an item's keys
// never do a command twice; one the page leaves (⌘N, New Document's here) is the menu's.
use crate::shell::{self, Shared};
use crate::strings::menu as M;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::menu::{AboutMetadata, CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager, WebviewWindow, Wry};

/// An item of Kuraa's: what the page is told when it is chosen, its words, its keys as the menus write them.
#[derive(Clone)]
struct KuraaItem {
    id: String,
    label: String,
    accelerator: Option<String>,
    /// Greyed, not to be chosen now (menuBar 1.1, 0488): a menu kept in its place with nothing in it to do.
    disabled: bool,
}

/// One of the menus Kuraa's items go in: the app's own (`app`, `file`, `edit`, `view`, `window`, `help`), else one of
/// Kuraa's, under its label, before Window. `None` is a line between items.
#[derive(Clone)]
struct KuraaMenu {
    id: String,
    label: String,
    items: Vec<Option<KuraaItem>>,
}

/// Kuraa's items, as each window's page last set them, by the window's label.
static KURAA: Mutex<Option<HashMap<String, Vec<KuraaMenu>>>> = Mutex::new(None);

/// Kuraa's items of a window.
fn of(label: &str) -> Vec<KuraaMenu> {
    KURAA.lock().unwrap().as_ref().and_then(|k| k.get(label).cloned()).unwrap_or_default()
}

/// Kuraa's items the menu bar shows: the Kuraa window's last in front.
fn shown() -> Vec<KuraaMenu> {
    of(&crate::people::front())
}

/// Whether one of a window's items has this id (without `kuraa:`).
fn has(label: &str, id: &str) -> bool {
    of(label).iter().any(|m| m.items.iter().flatten().any(|i| i.id == id))
}

/// Before an item's id where the menu says it was chosen, apart from the app's own ids.
const PREFIX: &str = "kuraa:";
/// Kuraa's Undo and Redo (0398), first in Edit in place of the webview's own.
const UNDO: [&str; 2] = ["core:undo", "core:redo"];
/// The menus the app has of its own, which Kuraa's items join.
const OWN: [&str; 6] = ["app", "file", "edit", "view", "window", "help"];
/// The most the page may put in: menus, items in all, the length of words.
const MOST_MENUS: usize = 12;
const MOST_ITEMS: usize = 400;
const LONGEST: usize = 200;

/// Kuraa's menus as the page says them (`[{ id, label, items: [{ id, label, accelerator?, disabled? } | null] }]`): what is
/// not one left out, within the limits.
fn kuraa_menus(said: &Value) -> Vec<KuraaMenu> {
    let text = |v: &Value| v.as_str().filter(|s| !s.is_empty() && s.chars().count() <= LONGEST).map(String::from);
    let mut left = MOST_ITEMS;
    let mut out = Vec::new();
    for m in said.as_array().into_iter().flatten().take(MOST_MENUS) {
        let (Some(id), Some(label)) = (text(&m["id"]), text(&m["label"])) else { continue };
        let mut items = Vec::new();
        for i in m["items"].as_array().into_iter().flatten() {
            if left == 0 {
                break;
            }
            left -= 1;
            if i.is_null() {
                items.push(None);
            } else if let (Some(id), Some(label)) = (text(&i["id"]), text(&i["label"])) {
                items.push(Some(KuraaItem { id, label, accelerator: text(&i["accelerator"]), disabled: i["disabled"].as_bool().unwrap_or(false) }));
            }
        }
        out.push(KuraaMenu { id, label, items });
    }
    out
}

/// Put a window's Kuraa items in the menu bar, in place of those before (0369, step 4): shown while it is in front.
pub fn set_kuraa(app: &AppHandle, label: &str, said: &Value) -> tauri::Result<()> {
    let menus = kuraa_menus(said);
    {
        let mut kuraa = KURAA.lock().unwrap();
        let kuraa = kuraa.get_or_insert_with(HashMap::new);
        let had = kuraa.get(label).is_some_and(|m| !m.is_empty());
        if !had && menus.is_empty() {
            return Ok(());
        }
        kuraa.insert(label.to_string(), menus);
    }
    if label == crate::people::front() {
        app.set_menu(build(app)?)?;
    }
    Ok(())
}

/// Whether one of Kuraa's items is in the menu bar now, by its id (`kuraa:<id>`): a test's choice of it is of an item
/// that is there. Only the test control asks (testing.rs).
#[cfg(feature = "test-control")]
pub fn has_kuraa(id: &str) -> bool {
    let Some(id) = id.strip_prefix(PREFIX) else { return false };
    KURAA.lock().unwrap().iter().flat_map(|k| k.values()).flatten().any(|m| m.items.iter().flatten().any(|i| i.id == id))
}

/// Take a window's Kuraa items away: the page that set them is leaving.
pub fn clear_kuraa(app: &AppHandle, label: &str) {
    let had = KURAA.lock().unwrap().as_mut().and_then(|k| k.remove(label)).is_some_and(|m| !m.is_empty());
    if had && label == crate::people::front() {
        if let Ok(menu) = build(app) {
            let _ = app.set_menu(menu);
        }
    }
}

/// A menu's items as they are put in: lines only between items, never two together, none at either end.
struct Items(Vec<(bool, Box<dyn IsMenuItem<Wry>>)>);

impl Items {
    fn new() -> Self {
        Items(Vec::new())
    }
    fn item(&mut self, item: impl IsMenuItem<Wry> + 'static) -> &mut Self {
        self.0.push((false, Box::new(item)));
        self
    }
    fn line(&mut self, app: &AppHandle) -> tauri::Result<&mut Self> {
        if matches!(self.0.last(), Some((false, _))) {
            self.0.push((true, Box::new(PredefinedMenuItem::separator(app)?)));
        }
        Ok(self)
    }
    /// Kuraa's items for the menu of this id.
    fn kuraa(&mut self, app: &AppHandle, menu: &str) -> tauri::Result<&mut Self> {
        self.kuraa_where(app, menu, |_| true)
    }
    /// Kuraa's items for the menu of this id that `keep` keeps, by their ids.
    fn kuraa_where(&mut self, app: &AppHandle, menu: &str, keep: impl Fn(&str) -> bool) -> tauri::Result<&mut Self> {
        let menus = shown();
        for m in menus.iter().filter(|m| m.id == menu) {
            for i in &m.items {
                match i {
                    Some(i) if keep(&i.id) => {
                        self.item(MenuItem::with_id(app, format!("{PREFIX}{}", i.id), &i.label, !i.disabled, i.accelerator.as_deref())?);
                    }
                    Some(_) => {}
                    None => {
                        self.line(app)?;
                    }
                }
            }
        }
        Ok(self)
    }
    fn submenu(mut self, app: &AppHandle, label: &str) -> tauri::Result<Submenu<Wry>> {
        while matches!(self.0.last(), Some((true, _))) {
            self.0.pop();
        }
        let refs: Vec<&dyn IsMenuItem<Wry>> = self.0.iter().map(|(_, i)| i.as_ref()).collect();
        Submenu::with_items(app, label, true, &refs)
    }
}

/// ⌘W (Ctrl+W), as Kuraa's items and the app's own write it.
const CLOSE_KEYS: &str = "CmdOrCtrl+W";

/// Close Window: ⌘W while no item of Kuraa's has it, else ⇧⌘W. ⌘W is File › Close (the tab) while a tab is open, as
/// editors and browsers have it, and closes the window once none is. It closes the focused window (`focused`), as its
/// close button would, so the main one kept in the menu bar (0244) hides. In a window of the app's own (Updates), ⌘W
/// closes that window, whatever item has the keys (`chose_for`), as there is no tab in it (0444).
fn close_window(app: &AppHandle) -> tauri::Result<MenuItem<Wry>> {
    let taken = shown().iter().any(|m| m.items.iter().flatten().any(|i| i.accelerator.as_deref() == Some(CLOSE_KEYS)));
    MenuItem::with_id(app, "close-window", M::CLOSE_WINDOW, true, Some(if taken { "Shift+CmdOrCtrl+W" } else { CLOSE_KEYS }))
}

pub fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let mac = cfg!(target_os = "macos");
    let item = |id: &str, text: &str, accelerator: Option<&str>| MenuItem::with_id(app, id, text, true, accelerator);
    let keep = match app.try_state::<crate::tray::MenuBar>() {
        Some(bar) => bar.app_item(app)?,
        None => None,
    };

    let mut menus: Vec<Submenu<Wry>> = Vec::new();
    if mac {
        let name = app.package_info().name.clone();
        // The version of the code running: the app's own, or code downloaded since (0145).
        let about = AboutMetadata { name: Some(name.clone()), version: Some(crate::code::running(app).version.clone()), ..Default::default() };
        let mut kuraa = Items::new();
        kuraa.item(PredefinedMenuItem::about(app, None, Some(about))?).item(item("updates", M::CHECK_UPDATES, None)?).line(app)?;
        // Kuraa's Settings…, and Keep Kuraa in the Menu Bar after it.
        kuraa.kuraa(app, "app")?;
        if let Some(keep) = keep.clone() {
            kuraa.item(keep);
        }
        kuraa
            .line(app)?
            .item(PredefinedMenuItem::services(app, None)?)
            .line(app)?
            .item(PredefinedMenuItem::hide(app, None)?)
            .item(PredefinedMenuItem::hide_others(app, None)?)
            .item(PredefinedMenuItem::show_all(app, None)?)
            .line(app)?
            .item(PredefinedMenuItem::quit(app, None)?);
        menus.push(kuraa.submenu(app, &name)?);
    }

    let mut file = Items::new();
    file.kuraa(app, "file")?;
    if !mac {
        file.line(app)?;
        if let Some(keep) = keep {
            file.item(keep);
        }
        // What a Mac has in the app's menu (Settings…).
        file.kuraa(app, "app")?;
    }
    file.line(app)?;
    if mac {
        file.item(close_window(app)?);
    } else {
        file.item(PredefinedMenuItem::quit(app, None)?);
    }
    menus.push(file.submenu(app, M::FILE)?);

    let mut edit = Items::new();
    // Kuraa's Undo and Redo where the page has put them in (0398): the text's undo where it is typed, else the last
    // change to files; the webview's own, which knows only text it typed itself, where the page has not (the start).
    let undo = |id: &str| UNDO.contains(&id);
    if shown().iter().any(|m| m.id == "edit" && m.items.iter().flatten().any(|i| undo(&i.id))) {
        edit.kuraa_where(app, "edit", undo)?;
    } else {
        edit.item(PredefinedMenuItem::undo(app, None)?).item(PredefinedMenuItem::redo(app, None)?);
    }
    edit.line(app)?
        .item(PredefinedMenuItem::cut(app, None)?)
        .item(PredefinedMenuItem::copy(app, None)?)
        .item(PredefinedMenuItem::paste(app, None)?)
        .item(PredefinedMenuItem::select_all(app, None)?)
        .line(app)?
        .kuraa_where(app, "edit", |id| !undo(id))?;
    menus.push(edit.submenu(app, M::EDIT)?);

    let mut view = Items::new();
    view.kuraa(app, "view")?
        .line(app)?
        .item(item("reload", M::RELOAD, Some("CmdOrCtrl+R"))?)
        .item(item("devtools", M::DEVTOOLS, Some("Alt+CmdOrCtrl+J"))?)
        .line(app)?
        .item(item("zoom-reset", M::ACTUAL_SIZE, Some("CmdOrCtrl+0"))?)
        // `=`, not `Plus`: muda knows no key of that name, and Tauri drops a shortcut it cannot read without a word.
        .item(item("zoom-in", M::ZOOM_IN, Some("CmdOrCtrl+="))?)
        .item(item("zoom-out", M::ZOOM_OUT, Some("CmdOrCtrl+-"))?)
        .line(app)?
        .item(PredefinedMenuItem::fullscreen(app, None)?);
    menus.push(view.submenu(app, M::VIEW)?);

    // Kuraa's own menus, in the order the page gave them.
    let own: Vec<(String, String)> = shown().iter().filter(|m| !OWN.contains(&m.id.as_str())).map(|m| (m.id.clone(), m.label.clone())).collect();
    for (id, label) in own {
        let mut items = Items::new();
        items.kuraa(app, &id)?;
        if !items.0.is_empty() {
            menus.push(items.submenu(app, &label)?);
        }
    }

    // Who is signed in (0479), where the device keeps people.
    if let Some(people) = crate::people::submenu(app)? {
        menus.push(people);
    }

    let mut window = Items::new();
    window.item(PredefinedMenuItem::minimize(app, None)?).item(PredefinedMenuItem::maximize(app, None)?);
    if mac {
        window.line(app)?.item(PredefinedMenuItem::bring_all_to_front(app, None)?);
    } else {
        window.item(close_window(app)?);
    }
    window.line(app)?.kuraa(app, "window")?;
    let window = window.submenu(app, M::WINDOW)?;
    menus.push(window.clone());

    let mut help = Items::new();
    help.kuraa(app, "help")?.line(app)?.item(item("log", M::SHOW_LOG, None)?);
    if !mac {
        help.line(app)?.item(item("updates", M::CHECK_UPDATES, None)?);
    }
    let help = help.submenu(app, M::HELP)?;
    menus.push(help.clone());

    let refs: Vec<&dyn tauri::menu::IsMenuItem<Wry>> = menus.iter().map(|m| m as &dyn tauri::menu::IsMenuItem<Wry>).collect();
    let menu = Menu::with_items(app, &refs)?;
    #[cfg(target_os = "macos")]
    {
        let _ = window.set_as_windows_menu_for_nsapp();
        let _ = help.set_as_help_menu_for_nsapp();
    }
    Ok(menu)
}

/// The pop-up menu open (0369, step 4: `popupMenus`), told the item chosen in it, or none.
static POPUP: Mutex<Option<tokio::sync::oneshot::Sender<Option<String>>>> = Mutex::new(None);
/// Before an item's id in a pop-up menu, apart from the menu bar's and the app's own.
const POPUP_PREFIX: &str = "popup:";

/// Whether the app draws the page's menus: where its pop-up menus return once closed (a Mac's, Windows'), so that a
/// menu closed with none chosen can be told as such; Linux's do not, so the app offers none there.
pub fn popup_offered() -> bool {
    cfg!(any(target_os = "macos", target_os = "windows"))
}

/// The pop-up menu's answer, told once: the first kept.
fn popup_answer(id: Option<String>) {
    if let Some(tx) = POPUP.lock().unwrap().take() {
        let _ = tx.send(id);
    }
}

/// An item of a pop-up menu as the page's bridge gives it (`{ id, label, disabled?, checked?, accelerator?, muted? }`:
/// the page's keys converted there, src/platform.ts, as the menu bar's are).
struct PopupEntry {
    id: String,
    label: String,
    enabled: bool,
    /// None: not a check item.
    checked: Option<bool>,
    /// The keys shown at its right (0394), as the menus write them; one they cannot read is left out (Tauri's MenuItem).
    accelerator: Option<String>,
    /// Its words in grey italics (popupMenus 1.2, 0496: a workspace of yours not on this device), where the system's
    /// menus can say so (a Mac's); plain elsewhere.
    muted: bool,
    /// One of the system's own edits (popupMenus 1.3, 0791: a text's right-click menu): its predefined item, as the
    /// Edit menu's, done by the system on what has the focus (the webview), the page told none.
    edit: Option<Edit>,
}

/// The system's own edits a pop-up menu can hold (popupMenus 1.3).
#[derive(Clone, Copy)]
enum Edit {
    Cut,
    Copy,
    Paste,
}

/// A pop-up menu's items as the page says them, `None` a line between them. What is not one left out, within the
/// limits.
type PopupItem = Option<PopupEntry>;

fn popup_items(said: &Value) -> Vec<PopupItem> {
    let text = |v: &Value| v.as_str().filter(|s| !s.is_empty() && s.chars().count() <= LONGEST).map(String::from);
    said.as_array()
        .into_iter()
        .flatten()
        .take(MOST_ITEMS)
        .filter_map(|i| {
            if i.is_null() {
                return Some(None);
            }
            Some(Some(PopupEntry {
                id: text(&i["id"])?,
                label: text(&i["label"])?,
                enabled: !i["disabled"].as_bool().unwrap_or(false),
                checked: i["checked"].as_bool(),
                accelerator: text(&i["accelerator"]),
                muted: i["muted"].as_bool().unwrap_or(false),
                edit: match i["edit"].as_str() {
                    Some("cut") => Some(Edit::Cut),
                    Some("copy") => Some(Edit::Copy),
                    Some("paste") => Some(Edit::Paste),
                    _ => None,
                },
            }))
        })
        .collect()
}

/// Show the page's menu (`{ at: { x, y }, items }`, `at` in the page's pixels) where it says, in `window`: the id
/// of the item chosen, or None (closed with none chosen, or another menu opened in its place).
pub async fn popup(app: &AppHandle, window: tauri::Window, said: &Value) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    if let Some(old) = POPUP.lock().unwrap().replace(tx) {
        let _ = old.send(None);
    }
    // The page's pixels in the window's points, at the window's zoom (View › Zoom In).
    let zoom = app.state::<Shared>().zoom_level();
    let at = tauri::LogicalPosition::new(said["at"]["x"].as_f64().unwrap_or(0.0) * zoom, said["at"]["y"].as_f64().unwrap_or(0.0) * zoom);
    let items = popup_items(&said["items"]);
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let shown = (|| -> tauri::Result<()> {
            let mut list = Items::new();
            // Where the muted items are among the menu's own (a line the list leaves out is not one of them).
            let mut muted = Vec::new();
            for item in &items {
                let Some(i) = item else {
                    list.line(&app)?;
                    continue;
                };
                if i.muted {
                    muted.push(list.0.len());
                }
                if let Some(edit) = i.edit {
                    // The system's words and keys, and its own doing: chosen, it is done on the webview, which has the
                    // focus, and the menu answers none.
                    list.item(match edit {
                        Edit::Cut => PredefinedMenuItem::cut(&app, None)?,
                        Edit::Copy => PredefinedMenuItem::copy(&app, None)?,
                        Edit::Paste => PredefinedMenuItem::paste(&app, None)?,
                    });
                    continue;
                }
                let id = format!("{POPUP_PREFIX}{}", i.id);
                match i.checked {
                    None => list.item(MenuItem::with_id(&app, id, &i.label, i.enabled, i.accelerator.as_deref())?),
                    Some(checked) => list.item(CheckMenuItem::with_id(&app, id, &i.label, i.enabled, checked, i.accelerator.as_deref())?),
                };
            }
            #[cfg(target_os = "macos")]
            muted_items::next(list.0.len(), muted);
            #[cfg(not(target_os = "macos"))]
            let _ = muted;
            // Shown on the main thread, and returns once the menu is closed.
            window.popup_menu_at(&list.submenu(&app, "")?, at)
        })();
        if let Err(e) = shown {
            eprintln!("[menu] a pop-up menu could not be shown: {e}");
            return popup_answer(None);
        }
        // Closed. The item chosen, if one was, has been told to the main thread already (its event waits there); this
        // is told after it, so that none is the answer only where none was chosen.
        let _ = app.run_on_main_thread(|| popup_answer(None));
    });
    rx.await.map_err(|_| "The menu was not answered.".to_string())
}

/// A pop-up menu's muted items (0496), in grey italics on a Mac. Tauri's menus take plain words only and keep their
/// NSMenu to themselves, so the menu is styled as it begins tracking, when the system names it: the next one to, as a
/// pop-up menu is modal and the menu bar's cannot open while it is. One without the number of items expected is left
/// as it is.
#[cfg(target_os = "macos")]
mod muted_items {
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSColor, NSFont, NSFontAttributeName, NSFontDescriptorSymbolicTraits, NSForegroundColorAttributeName, NSMenu, NSMenuDidBeginTrackingNotification};
    use objc2_foundation::{NSAttributedString, NSDictionary, NSNotification, NSNotificationCenter};
    use std::ptr::NonNull;
    use std::sync::{Mutex, Once};

    /// The next pop-up menu's: its number of items, and where the muted ones are among them.
    static NEXT: Mutex<Option<(usize, Vec<usize>)>> = Mutex::new(None);
    static WATCH: Once = Once::new();

    /// The menu about to be shown: its muted items styled once it begins tracking. None muted, none waited for.
    pub fn next(count: usize, muted: Vec<usize>) {
        *NEXT.lock().unwrap() = (!muted.is_empty()).then_some((count, muted));
        WATCH.call_once(|| {
            let block = RcBlock::new(|n: NonNull<NSNotification>| began(unsafe { n.as_ref() }));
            // Kept for as long as the app runs.
            let observer = unsafe { NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(Some(NSMenuDidBeginTrackingNotification), None, None, &block) };
            std::mem::forget(observer);
        });
    }

    fn began(n: &NSNotification) {
        let Some((count, muted)) = NEXT.lock().unwrap().take() else { return };
        let Some(menu) = n.object().and_then(|o| o.downcast::<NSMenu>().ok()) else { return };
        if MainThreadMarker::new().is_none() || menu.numberOfItems() as usize != count {
            return;
        }
        let font = NSFont::menuFontOfSize(0.0);
        let italic = NSFont::fontWithDescriptor_size(&font.fontDescriptor().fontDescriptorWithSymbolicTraits(NSFontDescriptorSymbolicTraits::TraitItalic), 0.0).unwrap_or(font);
        let grey = NSColor::secondaryLabelColor();
        let attributes: Retained<NSDictionary<_, AnyObject>> = NSDictionary::from_slices(unsafe { &[NSFontAttributeName, NSForegroundColorAttributeName] }, &[italic.as_ref(), grey.as_ref()]);
        for i in muted {
            let Some(item) = menu.itemAtIndex(i as isize) else { continue };
            let title = unsafe { NSAttributedString::initWithString_attributes(NSAttributedString::alloc(), &item.title(), Some(&attributes)) };
            item.setAttributedTitle(Some(&title));
        }
    }
}

/// The window that has the keys (the key window, on a Mac), if one has: what the menu's choices are for. The menu is
/// the app's, not a window's, so its events do not say.
fn focused(app: &AppHandle) -> Option<WebviewWindow<Wry>> {
    app.webview_windows().into_values().find(|w| w.is_focused().unwrap_or(false))
}

/// The keys an item of Kuraa's (`kuraa:<id>`) has in the menu bar.
fn kuraa_keys(id: &str) -> Option<String> {
    let id = id.strip_prefix(PREFIX)?;
    shown().iter().flat_map(|m| m.items.iter().flatten()).find(|i| i.id == id).and_then(|i| i.accelerator.clone())
}

/// An item of the menu chosen, for the focused window.
pub fn chose(app: &AppHandle, id: &str) {
    chose_for(app, id, focused(app))
}

/// An item of the menu chosen, for the window that has the keys: a test's choice says which (testing.rs), as its
/// windows are out of sight and none has them.
pub fn chose_for(app: &AppHandle, id: &str, focused: Option<WebviewWindow<Wry>>) {
    // The menu bar's (0244): its icon's menu, and Keep Kuraa in the Menu Bar.
    if crate::tray::chose(app, id) {
        return;
    }
    // The Accounts menu's (0479).
    if crate::people::chose(app, id) {
        return;
    }
    // One of a pop-up menu's (0369, step 4): the page is told which.
    if let Some(chosen) = id.strip_prefix(POPUP_PREFIX) {
        return popup_answer(Some(chosen.to_string()));
    }
    // ⌘W in a window other than the main one (Updates, one of its own for a document: 1016) closes that window, as there is no tab in it (0444): Kuraa's
    // item with the keys (File › Close this tab) is the main page's, and Close Window is the focused window's.
    if let Some(w) = focused.as_ref().filter(|w| w.label() != "main" && !crate::people::is_window(w.label())) {
        if id == "close-window" || kuraa_keys(id).as_deref() == Some(CLOSE_KEYS) {
            let _ = w.close();
            return;
        }
    }
    // One of Kuraa's (0369, step 4): the page does it.
    if let Some(kuraa) = id.strip_prefix(PREFIX) {
        // The page that put it there (0613 L12): the Kuraa window in front's (a person's, 0479, or the main one's), whose
        // items the menu bar shows; else whichever window's page has one by that id.
        let front = focused.as_ref().map(|w| w.label().to_string()).filter(|l| l == "main" || crate::people::is_window(l) || crate::own_windows::is_window(l)).unwrap_or_else(crate::people::front);
        let to = if has(&front, kuraa) {
            front
        } else {
            let labels: Vec<String> = KURAA.lock().unwrap().iter().flat_map(|k| k.keys().cloned()).collect();
            labels.into_iter().find(|l| has(l, kuraa)).unwrap_or(front)
        };
        crate::people::emit_to(app, &to, "platform", serde_json::json!({ "service": "menuBar", "event": "choose", "value": kuraa }));
        return;
    }
    // Reload and the developer tools: the window in front's, a person's (0479) or the main one.
    let page = focused.as_ref().filter(|w| crate::people::is_window(w.label()) || crate::own_windows::is_window(w.label())).cloned().or_else(|| app.get_webview_window("main"));
    let shell = app.state::<Shared>().inner().clone();
    let app = app.clone();
    match id {
        "updates" => {
            tauri::async_runtime::spawn(async move { shell::show_updates(&app).await });
        }
        "log" => {
            if let Some(file) = shell.log_file() {
                use tauri_plugin_opener::OpenerExt;
                let _ = app.opener().reveal_item_in_dir(file);
            }
        }
        // The focused window's (another than the main one is closed above); none where no window has the keys.
        "close-window" => {
            if let Some(w) = focused {
                let _ = w.close();
            }
        }
        "reload" => {
            if let Some(w) = page {
                let _ = w.reload();
            }
        }
        "devtools" => {
            if let Some(w) = page {
                if w.is_devtools_open() {
                    w.close_devtools();
                } else {
                    w.open_devtools();
                }
            }
        }
        "zoom-reset" => shell.zoom(&app, 0),
        "zoom-in" => shell.zoom(&app, 1),
        "zoom-out" => shell.zoom(&app, -1),
        _ => {}
    }
}
