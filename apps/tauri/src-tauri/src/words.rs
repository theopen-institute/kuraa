// The words of the app's own first and closing pages (pages/starting.html, pages/closing.html; an iPhone's
// starting.html), in the language last chosen in Kuraa (1155): the page has the language packs, so it says them as it
// opens, and they are kept in the app's data for the next time a page of the app's own is shown. None kept: those
// pages' own English.
use serde_json::{Map, Value};
use std::path::Path;

const FILE: &str = "words.json";

/// The words as they may be kept: each a short line, and few of them; anything else is left out.
fn checked(words: &Value) -> Value {
    let Some(given) = words.as_object() else { return Value::Null };
    let kept: Map<String, Value> = given.iter().filter(|(k, v)| k.len() <= 40 && v.as_str().is_some_and(|s| s.len() <= 1000)).take(40).map(|(k, v)| (k.clone(), v.clone())).collect();
    if kept.is_empty() { Value::Null } else { Value::Object(kept) }
}

/// The words kept with the app's data, or null.
pub fn kept(data: Option<&Path>) -> Value {
    let text = data.and_then(|d| std::fs::read_to_string(d.join(FILE)).ok());
    text.and_then(|t| serde_json::from_str(&t).ok()).map_or(Value::Null, |v| checked(&v))
}

/// The words kept from now on; null, none: the pages' own.
pub fn keep(data: Option<&Path>, words: &Value) -> Result<(), String> {
    let data = data.ok_or("no data folder")?;
    let words = checked(words);
    if words == kept(Some(data)) {
        return Ok(());
    }
    if words.is_null() {
        return std::fs::remove_file(data.join(FILE)).map_err(|e| e.to_string());
    }
    std::fs::create_dir_all(data).map_err(|e| e.to_string())?;
    std::fs::write(data.join(FILE), format!("{words}\n")).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn kept_for_the_next_time_and_taken_away() {
        let dir = std::env::temp_dir().join(format!("kuraa-words-{}", std::process::id()));
        assert_eq!(kept(Some(&dir)), Value::Null);
        keep(Some(&dir), &json!({ "starting": "Kuraa démarre…", "bad": 3 })).unwrap();
        assert_eq!(kept(Some(&dir)), json!({ "starting": "Kuraa démarre…" }));
        keep(Some(&dir), &Value::Null).unwrap();
        assert_eq!(kept(Some(&dir)), Value::Null);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
