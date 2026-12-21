// The words the desktop app's own parts show (its menus, its dialogs), apart
// from the client's, in the same plain words (the updates window's are in
// src/strings.ts, drawn by its page). British spelling.

pub mod menu {
    pub const PREFERENCES: &str = "Settings…";
    pub const HELP: &str = "Help";
    pub const CHECK_UPDATES: &str = "Check for Updates…";
    pub const SHOW_LOG: &str = "Show Log File";
    pub const FILE: &str = "File";
    pub const EDIT: &str = "Edit";
    pub const VIEW: &str = "View";
    pub const WINDOW: &str = "Window";
    pub const CLOSE_WINDOW: &str = "Close Window";
    pub const RELOAD: &str = "Reload";
    pub const DEVTOOLS: &str = "Toggle Developer Tools";
    pub const ACTUAL_SIZE: &str = "Actual Size";
    pub const ZOOM_IN: &str = "Zoom In";
    pub const ZOOM_OUT: &str = "Zoom Out";
}

/// Kept in the menu bar (0244): on a Mac its menu bar, elsewhere the system tray (Windows: the notification area).
pub mod tray {
    pub const KEEP: &str = if cfg!(target_os = "macos") { "Keep Kuraa in the Menu Bar" } else { "Keep Kuraa in the System Tray" };
    pub const TOOLTIP: &str = "Kuraa";
    pub const OPEN: &str = "Open Kuraa";
    pub const OPEN_BROWSER: &str = "Open in Browser";
    pub const AT_LOGIN: &str = "Open at Login";
    pub const RESTART_TO_UPDATE: &str = "Restart to Update";
    pub const QUIT: &str = "Quit Kuraa";
    pub const BROWSER_FAILED: &str = "Could not open your workspaces in a browser";
    pub const LOGIN_FAILED: &str = "Could not change whether Kuraa opens at login";
}

/// Several people signed in at once (0479): the Accounts menu (named People at first).
pub mod people {
    pub const MENU: &str = "Accounts";
    pub const NEW_WINDOW_AS: &str = "New Window As";
    /// Someone not kept here yet, made in their own window's welcome (step 5).
    pub const SOMEONE_NEW: &str = "Someone New…";
    /// At once, for the window in front: nothing removed, so nothing asked (Settings › You's Sign out… asks).
    pub const SIGN_OUT: &str = "Sign Out";
    /// Someone kept here with no name yet: made by Someone New…, and called so until they say their name (not plain
    /// "Someone", which read as a person of that name).
    pub const SOMEONE: &str = "Someone New";
    pub const SIGN_IN_FAILED: &str = "Could not sign them in";
    pub const SIGN_OUT_FAILED: &str = "Could not sign them out";
}

pub mod updates {
    pub const TITLE: &str = "Updates";
    /// The system's notification of an update downloaded (0391).
    pub fn ready(version: &str) -> String {
        format!("Kuraa {version} is ready")
    }
    pub const READY_BODY: &str = "Restart Kuraa to update.";
    pub fn not_installed(why: &str) -> String {
        format!("The update was not installed: {why}")
    }
}

pub mod folder {
    pub const CHOOSE: &str = "Choose a workspace folder";
    pub const WHERE_NEW: &str = "Where new workspaces go";
    pub const WHERE_DATA: &str = "Where packages and tools are kept";
    pub fn use_ask(name: &str) -> String {
        format!("Use “{name}” as a workspace?")
    }
    pub fn use_detail(items: u64) -> String {
        let already = match items {
            0 => String::new(),
            1 => ", starting with the item already there".into(),
            n => format!(", starting with the {n} items already there"),
        };
        format!("Kuraa keeps every version of the files in it{already}.")
    }
    pub const USE: &str = "Use this folder";
    pub const CANCEL: &str = "Cancel";
    pub const COULD_NOT_OPEN: &str = "Could not open the folder";
}

pub mod errors {
    pub const WORKSPACES: &str = "Could not open your workspaces";
    pub const NOT_ALLOWED: &str = "Not allowed.";
    pub const HOST_STOPPED: &str = "Kuraa stopped unexpectedly";
    pub const HOST_STOPPED_DETAIL: &str = "Your work is saved. Open Kuraa again. Help › Show Log File says why.";
    pub const SAVE: &str = "Could not save the file";
    pub const QUITTING: &str = "Kuraa is quitting.";
    pub const RESTARTING_HOST: &str = "Kuraa is starting again already.";
}
