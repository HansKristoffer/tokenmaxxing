//! The game window: the server's page at `/play`. With no session, the page signs itself in through
//! the app (`enter_world`), or asks for a name first when there's no account yet. The app shows in the
//! Dock only while it's open.

use crate::helper::Helper;
use crate::{Shared, SERVER_URL};
use serde_json::json;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_opener::OpenerExt;

pub const WORLD: &str = "world";

/// Opens the game, or brings it to the front. Until the helper knows whether there's an account, it
/// waits (see `open_on_ready`): the page couldn't tell a new player from a known one yet.
pub fn open(app: &AppHandle) {
    if focus(app, WORLD) {
        return;
    }
    {
        let shared = app.state::<Shared>();
        let mut ui = shared.lock().unwrap();
        if !matches!(ui.state.phase.as_str(), "ready" | "onboarding") {
            ui.open_on_ready = true;
            return;
        }
    }
    if let Err(e) = world_window(app, "/play") {
        log::error!("could not open the world: {e}");
    }
}

/// The menu's Connect Capy…: the game at the Capy field on my card. An open window is told to go there
/// (`open-capy`); a new one opens at `/play?capy`, which the page reads once it's signed in. The menu
/// offers this only once there's an account.
pub fn open_capy(app: &AppHandle) {
    if focus(app, WORLD) {
        if let Err(e) = app.emit_to(WORLD, "open-capy", ()) {
            log::warn!("could not open Capy in the world: {e}");
        }
        return;
    }
    if let Err(e) = world_window(app, "/play?capy") {
        log::error!("could not open the world: {e}");
    }
}

fn world_window(app: &AppHandle, path: &str) -> Result<(), String> {
    let url: Url = format!("{SERVER_URL}{path}")
        .parse()
        .map_err(|e| format!("bad server url {SERVER_URL}: {e}"))?;
    let origin = url.origin();
    let links = app.clone();
    let new_windows = app.clone();
    let _window = WebviewWindowBuilder::new(app, WORLD, WebviewUrl::External(url))
        .title("Tokenmaxxing")
        .inner_size(1280.0, 800.0)
        .min_inner_size(720.0, 480.0)
        // The window stays on the game; any other link (a company's website) opens in the browser.
        .on_navigation(move |to| {
            if to.origin() == origin {
                return true;
            }
            if let Err(e) = links.opener().open_url(to.as_str(), None::<&str>) {
                log::warn!("could not open {to}: {e}");
            }
            false
        })
        // A link that asks for a new window (a company's website): the browser, not another app window.
        .on_new_window(move |to, _| {
            if let Err(e) = new_windows.opener().open_url(to.as_str(), None::<&str>) {
                log::warn!("could not open {to}: {e}");
            }
            tauri::webview::NewWindowResponse::Deny
        })
        .build()
        .map_err(|e| e.to_string())?;
    // SAFETY: Tauri hands over its live web view, on the main thread.
    #[cfg(target_os = "macos")]
    if let Err(e) =
        _window.with_webview(|webview| unsafe { crate::mouse::may_be_caught(webview.inner()) })
    {
        log::warn!("the game can't catch the mouse: {e}");
    }
    shown(app);
    Ok(())
}

/// From the game page when it has no session: a single-use login code for it, after signing up if it
/// was given a name. Errors are the helper's codes; `signed_out` means there's no account yet.
#[tauri::command]
pub async fn enter_world(app: AppHandle, name: Option<String>) -> Result<String, String> {
    let helper = app.state::<Arc<Helper>>().inner().clone();
    let new = name.is_some();
    let result = tauri::async_runtime::spawn_blocking(move || {
        if let Some(name) = name {
            helper.call(json!({ "cmd": "signUp", "name": name }))?;
        }
        helper.call(json!({ "cmd": "openWorld" }))
    })
    .await
    .map_err(|_| "internal".to_string())??;
    // A new account starts at login, as the menu bar app always did.
    if new {
        if let Err(e) = app.autolaunch().enable() {
            log::warn!("could not turn on launch at login: {e}");
        }
    }
    result["code"]
        .as_str()
        .map(String::from)
        .ok_or_else(|| "internal".into())
}

/// From the game page: the line to run on another computer to add its usage to this account (it
/// installs the CLI there, with a link code good for 10 minutes).
#[tauri::command]
pub async fn link_computer(app: AppHandle) -> Result<String, String> {
    let helper = app.state::<Arc<Helper>>().inner().clone();
    let result =
        tauri::async_runtime::spawn_blocking(move || helper.call(json!({ "cmd": "linkComputer" })))
            .await
            .map_err(|_| "internal".to_string())??;
    result["command"]
        .as_str()
        .map(String::from)
        .ok_or_else(|| "internal".into())
}

/// From the game page: whether this computer has a Capy API key (`connected`). With `key`, the helper
/// checks it with Capy and saves it first, or says why not (`problem`).
#[tauri::command]
pub async fn capy(app: AppHandle, key: Option<String>) -> Result<serde_json::Value, String> {
    let helper = app.state::<Arc<Helper>>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || helper.call(json!({ "cmd": "capy", "key": key })))
        .await
        .map_err(|_| "internal".to_string())?
}

/// From the game page: a link out of the game (a company's website) opens in the browser. The page
/// asks for this itself, as WebKit doesn't reliably hand `target="_blank"` links to the handlers above.
#[tauri::command]
pub fn open_link(app: AppHandle, url: String) -> Result<(), String> {
    let url: Url = url.parse().map_err(|_| "bad url".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("only web links open".into());
    }
    app.opener()
        .open_url(url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// A window closed: back to the menu bar only once none are left.
pub fn closed(_app: &AppHandle) {
    #[cfg(target_os = "macos")]
    if _app.webview_windows().is_empty() {
        let _ = _app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    }
}

fn shown(_app: &AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = _app.set_activation_policy(tauri::ActivationPolicy::Regular);
    #[cfg(target_os = "macos")]
    let _ = _app.show();
}

/// Brings an open window to the front; false if it isn't open.
fn focus(app: &AppHandle, label: &str) -> bool {
    let Some(window) = app.get_webview_window(label) else {
        return false;
    };
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
    shown(app);
    true
}
