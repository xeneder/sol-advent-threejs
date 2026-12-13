// SOL ADVENT — standalone shell.
//
// The whole game is the web bundle in ../dist, embedded into this binary by
// tauri::generate_context!. The shell is almost empty: a window, and the two
// commands that put the save on disk, because a web page in a WebView has no
// way to write a file the player can find.
//
// The save is one number. It is written as JSON so it can be read by eye, and
// read back by pulling the digits out of it rather than by parsing — the file
// holds a single value between 1 and 3 and that is the whole grammar.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use tauri::Manager;

const SAVE_FILE: &str = "save.json";

#[tauri::command]
fn save_day(app: tauri::AppHandle, day: u8) {
    if !(1..=3).contains(&day) {
        return;
    }
    if let Ok(dir) = app.path().app_data_dir() {
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(dir.join(SAVE_FILE), format!("{{\"day\": {}}}", day));
    }
}

#[tauri::command]
fn load_day(app: tauri::AppHandle) -> Option<u8> {
    let dir = app.path().app_data_dir().ok()?;
    let text = fs::read_to_string(dir.join(SAVE_FILE)).ok()?;
    let digits: String = text.chars().filter(char::is_ascii_digit).collect();
    digits.parse::<u8>().ok().filter(|d| (1..=3).contains(d))
}

/// The jam's page, and the only address this shell will ever open.
///
/// The command below takes **no argument**, which is the point of it. One that
/// opened whatever string the WebView handed over would be a hole the size of
/// the internet: anything that ever got text into the page would have the
/// player's browser with it. The game needs exactly one link, so the link lives
/// here, in the binary, where the page cannot reach it.
const JAM_URL: &str = "https://gamin.me/compos/gaminator/29";

/// Opens that page in the player's own browser.
///
/// Following a link *inside* the WebView is not an option: the window has no
/// address bar and no back button, so it would simply stop being Sol Advent
/// with no way back short of restarting it. Same reason the save is a command
/// — some things a page in a box cannot do for itself.
#[tauri::command]
fn open_jam_page() {
    // `rundll32` rather than `cmd /C start`: the shell flashes a console window
    // over the game for as long as it takes to hand the URL on, and this does
    // not. Nothing is read back — if the browser will not open there is
    // nothing useful to say about it from in here.
    #[cfg(target_os = "windows")]
    let _ = std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", JAM_URL])
        .spawn();
    #[cfg(target_os = "macos")]
    let _ = std::process::Command::new("open").arg(JAM_URL).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = std::process::Command::new("xdg-open").arg(JAM_URL).spawn();
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![save_day, load_day, open_jam_page])
        .run(tauri::generate_context!())
        .expect("failed to start Sol Advent");
}
