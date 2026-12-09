//! A Mac's window buttons on the window's top line (0514, 0568).
//!
//! The title bar is drawn over the page (`TitleBarStyle::Overlay`), and its three buttons sit on the top line the page
//! draws: 16pt in, their middle 22pt down, the middle of the 44px line where the workspace's name, Back and Forward and
//! the formatting bar are, as a Mac's own windows centre them in their toolbar.
//!
//! Placed here, not by the window builder's `traffic_light_position`: that one is wry's, applied again only when a view
//! hidden behind the page redraws, which it all but never does, while AppKit puts the buttons back where it keeps them
//! each time the window's title changes (the page's title, on each document opened), as it goes in and out of full
//! screen, and as it resizes. So they are placed again after each of those (`desktop.rs`).
//!
//! How: AppKit keeps each button's distance from the foot of the title bar's box; that box is made as tall as puts the
//! buttons' middle 22pt below the window's top (tao and wry do as much, from a height given), and the buttons moved
//! along it to 16pt in, their spacing kept.

use tauri::{Runtime, WebviewWindow};

/// The first button's left edge, from the window's left, in points.
#[cfg(target_os = "macos")]
const LEFT: f64 = 16.0;
/// The buttons' middle, from the window's top, in points: the 44px top line's middle.
#[cfg(target_os = "macos")]
const MIDDLE: f64 = 22.0;

/// The window's buttons placed on the top line, on the main thread, after what AppKit does now. Elsewhere, nothing.
pub fn place<R: Runtime>(w: &WebviewWindow<R>) {
    #[cfg(target_os = "macos")]
    {
        let window = w.clone();
        let _ = w.run_on_main_thread(move || {
            let Ok(ptr) = window.ns_window() else { return };
            // SAFETY: on the main thread, the window's NSWindow, alive while `window` is held.
            unsafe { inset(&*(ptr as *const objc2_app_kit::NSWindow)) }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = w;
}

#[cfg(target_os = "macos")]
unsafe fn inset(window: &objc2_app_kit::NSWindow) {
    use objc2_app_kit::{NSWindowButton, NSWindowStyleMask};
    // In full screen the buttons are in the menu bar's strip, the system's to place.
    if window.styleMask().contains(NSWindowStyleMask::FullScreen) {
        return;
    }
    let (Some(close), Some(mini), Some(zoom)) = (
        window.standardWindowButton(NSWindowButton::CloseButton),
        window.standardWindowButton(NSWindowButton::MiniaturizeButton),
        window.standardWindowButton(NSWindowButton::ZoomButton),
    ) else {
        return;
    };
    let Some(bar) = (unsafe { close.superview() }) else { return };
    let button = close.frame();
    if bar.isFlipped() {
        // Measured from the box's top (no Mac so far): the buttons moved down themselves.
        for b in [&close, &mini, &zoom] {
            let mut origin = b.frame().origin;
            origin.y = MIDDLE - button.size.height / 2.0;
            b.setFrameOrigin(origin);
        }
    } else if let Some(container) = unsafe { bar.superview() } {
        let height = MIDDLE + button.origin.y + button.size.height / 2.0;
        let mut frame = container.frame();
        if (frame.size.height - height).abs() > 0.25 {
            frame.size.height = height;
            frame.origin.y = window.frame().size.height - height;
            container.setFrame(frame);
        }
    }
    let space = mini.frame().origin.x - button.origin.x;
    for (i, b) in [&close, &mini, &zoom].into_iter().enumerate() {
        let mut origin = b.frame().origin;
        origin.x = LEFT + i as f64 * space;
        b.setFrameOrigin(origin);
    }
}
