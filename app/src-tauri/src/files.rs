use std::path::{Path, PathBuf};

pub const MAX_BYTES: usize = 4_000_000;

const ENDINGS: [&str; 1] = [".txt"];

pub fn safe_name(name: &str) -> Option<&str> {
    let ok_chars = name.chars().all(|c| c.is_alphanumeric() || " ._-()".contains(c));
    let ok_end = ENDINGS.iter().any(|e| name.ends_with(e));
    let ok = !name.is_empty()
        && name.len() <= 90
        && ok_chars
        && ok_end
        && !name.starts_with('.')
        && !name.contains("..");
    ok.then_some(name)
}

fn free_path(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
        return first;
    }
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    (2..1000)
        .map(|n| dir.join(format!("{stem} ({n}).{ext}")))
        .find(|p| !p.exists())
        .unwrap_or(first)
}

pub fn save(dir: &Path, name: &str, data: &str) -> Result<PathBuf, String> {
    let name = safe_name(name).ok_or_else(|| "not a file name this app writes".to_string())?;
    if data.len() > MAX_BYTES {
        return Err("file is too large".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = free_path(dir, name);
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names() {
        for ok in ["Animals-import.txt", "deck.txt", "TestDeck-import (1).txt"] {
            assert!(safe_name(ok).is_some(), "{ok}");
        }
        for bad in [
            "",
            "x.exe",
            "../a.txt",
            "a/b.txt",
            "a\\b.txt",
            ".txt",
            "a..txt",
            "notes.md",
            "backup.json",
            "x.html",
        ] {
            assert!(safe_name(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn never_overwrites() {
        let dir = std::env::temp_dir().join(format!("fuwa-cards-files-test-{}", std::process::id()));
        let a = save(&dir, "deck.txt", "one").unwrap();
        let b = save(&dir, "deck.txt", "two").unwrap();
        assert_ne!(a, b);
        assert_eq!(std::fs::read_to_string(&a).unwrap(), "one");
        assert!(b.ends_with("deck (2).txt"));
        assert!(save(&dir, "../x.txt", "x").is_err());
        assert_eq!(std::fs::read_to_string(save(&dir, "empty.txt", "").unwrap()).unwrap(), "");
        let _ = std::fs::remove_dir_all(dir);
    }
}