use std::collections::{HashMap, HashSet};
use std::path::Path;

use serde_json::Value;

use crate::brainstorm::models::{
    BrainstormBoard, BrainstormCard, BrainstormColumn, BRAINSTORM_SCHEMA_VERSION,
    MAX_BRAINSTORM_BYTES, MAX_BRAINSTORM_CARDS, MAX_CARD_TAGS, MAX_CARD_TEXT_CHARS, MAX_TAG_CHARS,
};
use crate::error::AppError;

fn invalid_json_error(rel_path: &str, message: impl Into<String>) -> AppError {
    AppError::new(
        "BRAINSTORM_INVALID_JSON",
        message,
        Some(rel_path.to_string()),
        true,
        Some("resolve_conflict"),
    )
}

fn is_leap_year(year: u32) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

fn days_in_month(year: u32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if is_leap_year(year) {
                29
            } else {
                28
            }
        }
        _ => 0,
    }
}

fn parse_digits(s: &str) -> Option<u32> {
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse::<u32>().ok()
}

/// Validate strict ISO-8601 / RFC 3339 timestamp formatting (`YYYY-MM-DDTHH:MM:SS(.sss)?(Z|±HH:MM)`).
pub fn is_valid_rfc3339_timestamp(raw: &str) -> bool {
    let bytes = raw.as_bytes();
    if bytes.len() < 20 {
        return false;
    }
    if bytes[4] != b'-' || bytes[7] != b'-' || (bytes[10] != b'T' && bytes[10] != b't') {
        return false;
    }
    if bytes[13] != b':' || bytes[16] != b':' {
        return false;
    }

    let Some(year) = parse_digits(&raw[0..4]) else {
        return false;
    };
    let Some(month) = parse_digits(&raw[5..7]) else {
        return false;
    };
    let Some(day) = parse_digits(&raw[8..10]) else {
        return false;
    };
    let Some(hour) = parse_digits(&raw[11..13]) else {
        return false;
    };
    let Some(minute) = parse_digits(&raw[14..16]) else {
        return false;
    };
    let Some(second) = parse_digits(&raw[17..19]) else {
        return false;
    };

    if !(1..=12).contains(&month) {
        return false;
    }
    let max_day = days_in_month(year, month);
    if day == 0 || day > max_day {
        return false;
    }
    if hour > 23 || minute > 59 || second > 60 {
        return false;
    }

    let mut rest = &raw[19..];
    if let Some(after_dot) = rest.strip_prefix('.') {
        let frac_len = after_dot.bytes().take_while(|b| b.is_ascii_digit()).count();
        if frac_len == 0 || frac_len > 9 {
            return false;
        }
        rest = &after_dot[frac_len..];
    }

    if rest == "Z" || rest == "z" {
        return true;
    }

    if let Some(offset) = rest.strip_prefix('+').or_else(|| rest.strip_prefix('-')) {
        if offset.len() != 5 || offset.as_bytes()[2] != b':' {
            return false;
        }
        let Some(tz_hour) = parse_digits(&offset[0..2]) else {
            return false;
        };
        let Some(tz_min) = parse_digits(&offset[3..5]) else {
            return false;
        };
        return tz_hour <= 23 && tz_min <= 59;
    }

    false
}

/// Validate a stored `promotedNotePath` is workspace-relative, traversal-free, and `.md`.
pub fn is_valid_promoted_note_path(raw: &str) -> bool {
    if raw.is_empty()
        || raw.contains('\0')
        || raw.contains('\\')
        || raw.starts_with('/')
        || raw.ends_with('/')
    {
        return false;
    }

    for seg in raw.split('/') {
        if seg.is_empty() || seg == "." || seg == ".." || seg.starts_with('.') {
            return false;
        }
    }

    Path::new(raw)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("md"))
}

fn validate_card(card: &BrainstormCard, rel_path: &str) -> Result<(), AppError> {
    let trimmed_id = card.id.trim();
    if trimmed_id.is_empty() || card.id.chars().any(char::is_control) {
        return Err(invalid_json_error(
            rel_path,
            "Brainstorm card ID must be a non-empty string without control characters.",
        ));
    }

    let trimmed_text = card.text.trim();
    if trimmed_text.is_empty() {
        return Err(invalid_json_error(
            rel_path,
            format!("Brainstorm card `{}` cannot have empty text.", card.id),
        ));
    }
    if card.text.chars().count() > MAX_CARD_TEXT_CHARS {
        return Err(invalid_json_error(
            rel_path,
            format!(
                "Brainstorm card `{}` exceeds the {MAX_CARD_TEXT_CHARS}-character limit.",
                card.id
            ),
        ));
    }

    if !card.order.is_finite() {
        return Err(invalid_json_error(
            rel_path,
            format!(
                "Brainstorm card `{}` has a non-finite `order` value.",
                card.id
            ),
        ));
    }

    if card.tags.len() > MAX_CARD_TAGS {
        return Err(invalid_json_error(
            rel_path,
            format!(
                "Brainstorm card `{}` exceeds the maximum of {MAX_CARD_TAGS} tags.",
                card.id
            ),
        ));
    }
    for tag in &card.tags {
        let trimmed_tag = tag.trim();
        if trimmed_tag.is_empty() || tag.chars().any(char::is_control) {
            return Err(invalid_json_error(
                rel_path,
                format!(
                    "Brainstorm card `{}` contains an invalid empty tag.",
                    card.id
                ),
            ));
        }
        if trimmed_tag.chars().count() > MAX_TAG_CHARS {
            return Err(invalid_json_error(
                rel_path,
                format!(
                    "Brainstorm card `{}` has a tag exceeding {MAX_TAG_CHARS} characters.",
                    card.id
                ),
            ));
        }
    }

    if !is_valid_rfc3339_timestamp(&card.created_at)
        || !is_valid_rfc3339_timestamp(&card.updated_at)
    {
        return Err(invalid_json_error(
            rel_path,
            format!(
                "Brainstorm card `{}` must have valid ISO-8601/RFC 3339 `createdAt` and `updatedAt` timestamps.",
                card.id
            ),
        ));
    }

    if let Some(note_path) = &card.promoted_note_path {
        if !is_valid_promoted_note_path(note_path) {
            return Err(invalid_json_error(
                rel_path,
                format!(
                    "Brainstorm card `{}` has an unsafe or non-Markdown `promotedNotePath`.",
                    card.id
                ),
            ));
        }
    }

    Ok(())
}

/// Validate a deserialized `BrainstormBoard`, rejecting unsupported schema versions, duplicate IDs, and invalid fields.
pub fn validate_board(board: &BrainstormBoard, rel_path: &str) -> Result<(), AppError> {
    if board.schema_version != BRAINSTORM_SCHEMA_VERSION {
        return Err(AppError::new(
            "BRAINSTORM_SCHEMA_UNSUPPORTED",
            format!(
                "Unsupported brainstorm schemaVersion {} (this build supports schemaVersion {BRAINSTORM_SCHEMA_VERSION}). Original brainstorm.json was preserved.",
                board.schema_version
            ),
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        ));
    }

    if board.cards.len() > MAX_BRAINSTORM_CARDS {
        return Err(invalid_json_error(
            rel_path,
            format!(
                "Board exceeds the safety cap of {MAX_BRAINSTORM_CARDS} cards ({} found).",
                board.cards.len()
            ),
        ));
    }

    let mut seen_ids = HashSet::with_capacity(board.cards.len());
    for card in &board.cards {
        validate_card(card, rel_path)?;
        if !seen_ids.insert(card.id.as_str()) {
            return Err(AppError::new(
                "BRAINSTORM_DUPLICATE_ID",
                format!(
                    "Duplicate card ID `{}` found in brainstorm.json. Original file was preserved.",
                    card.id
                ),
                Some(rel_path.to_string()),
                true,
                Some("resolve_conflict"),
            ));
        }
    }

    Ok(())
}

/// Sort cards deterministically by column, finite `order`, creation time, and ID.
pub fn sort_cards_deterministically(cards: &mut [BrainstormCard]) {
    cards.sort_by(|a, b| {
        a.column
            .rank()
            .cmp(&b.column.rank())
            .then_with(|| a.order.total_cmp(&b.order))
            .then_with(|| a.created_at.cmp(&b.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
}

/// Validate and normalize a board prior to atomic save, trimming tags and re-indexing per-column `order` (`0, 1, 2...`).
pub fn normalize_board_for_save(
    mut board: BrainstormBoard,
    rel_path: &str,
) -> Result<BrainstormBoard, AppError> {
    validate_board(&board, rel_path)?;

    for card in &mut board.cards {
        card.id = card.id.trim().to_string();
        card.text = card.text.trim().to_string();
        let mut dedup_tags = Vec::with_capacity(card.tags.len());
        let mut seen_tags = HashSet::with_capacity(card.tags.len());
        for raw_tag in &card.tags {
            let trimmed = raw_tag.trim().to_string();
            let key = trimmed.to_lowercase();
            if seen_tags.insert(key) {
                dedup_tags.push(trimmed);
            }
        }
        card.tags = dedup_tags;
    }

    // Preserve explicit finite `order` ordering within each column, then re-index cleanly 0..N per column.
    let mut by_col: HashMap<u8, Vec<BrainstormCard>> = HashMap::new();
    for card in board.cards.drain(..) {
        by_col.entry(card.column.rank()).or_default().push(card);
    }

    let mut normalized = Vec::new();
    for col in BrainstormColumn::ALL {
        if let Some(mut list) = by_col.remove(&col.rank()) {
            list.sort_by(|a, b| a.order.total_cmp(&b.order));
            for (idx, mut card) in list.into_iter().enumerate() {
                card.order = idx as f64;
                normalized.push(card);
            }
        }
    }

    board.cards = normalized;
    Ok(board)
}

/// Parse raw `brainstorm.json` bytes strictly, preserving disk files untouched on any error.
pub fn parse_and_validate_brainstorm_bytes(
    bytes: &[u8],
    rel_path: &str,
) -> Result<BrainstormBoard, AppError> {
    if (bytes.len() as u64) > MAX_BRAINSTORM_BYTES {
        return Err(AppError::new(
            "BRAINSTORM_TOO_LARGE",
            "brainstorm.json exceeds the 5 MiB safety limit.",
            Some(rel_path.to_string()),
            false,
            None,
        ));
    }

    let raw = std::str::from_utf8(bytes).map_err(|_| {
        AppError::new(
            "INVALID_UTF8",
            "brainstorm.json contains invalid UTF-8 bytes and was preserved untouched.",
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        )
    })?;

    let value: Value = serde_json::from_str(raw).map_err(|err| {
        invalid_json_error(
            rel_path,
            format!(
                "Malformed JSON at line {}, column {}: {err}. Original brainstorm.json was preserved.",
                err.line(),
                err.column()
            ),
        )
    })?;

    let Some(obj) = value.as_object() else {
        return Err(invalid_json_error(
            rel_path,
            "brainstorm.json root must be a JSON object. Original file was preserved.",
        ));
    };

    let Some(version_val) = obj.get("schemaVersion") else {
        return Err(invalid_json_error(
            rel_path,
            "Missing required `schemaVersion` field in brainstorm.json. Original file was preserved.",
        ));
    };

    let Some(version_num) = version_val.as_i64() else {
        return Err(invalid_json_error(
            rel_path,
            "`schemaVersion` must be an integer in brainstorm.json. Original file was preserved.",
        ));
    };

    if version_num != i64::from(BRAINSTORM_SCHEMA_VERSION) {
        return Err(AppError::new(
            "BRAINSTORM_SCHEMA_UNSUPPORTED",
            format!(
                "Unsupported brainstorm schemaVersion {version_num} (this build supports schemaVersion {BRAINSTORM_SCHEMA_VERSION}). Original brainstorm.json was preserved."
            ),
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        ));
    }

    let Some(cards_val) = obj.get("cards") else {
        return Err(invalid_json_error(
            rel_path,
            "Missing required `cards` array in brainstorm.json. Original file was preserved.",
        ));
    };

    if !cards_val.is_array() {
        return Err(invalid_json_error(
            rel_path,
            "`cards` must be a JSON array in brainstorm.json. Original file was preserved.",
        ));
    }

    let mut board: BrainstormBoard = serde_json::from_value(value).map_err(|err| {
        invalid_json_error(
            rel_path,
            format!(
                "Invalid card structure in brainstorm.json ({err}). Original file was preserved."
            ),
        )
    })?;

    validate_board(&board, rel_path)?;
    sort_cards_deterministically(&mut board.cards);
    Ok(board)
}

/// Repair duplicate card IDs in memory while preserving all other validated card fields (`E-18`).
pub fn repair_duplicate_card_ids(
    bytes: &[u8],
    rel_path: &str,
) -> Result<BrainstormBoard, AppError> {
    let raw = std::str::from_utf8(bytes).map_err(|_| {
        AppError::new(
            "INVALID_UTF8",
            "brainstorm.json contains invalid UTF-8 bytes and cannot be auto-repaired.",
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        )
    })?;

    let value: Value = serde_json::from_str(raw).map_err(|err| {
        invalid_json_error(
            rel_path,
            format!("Cannot repair duplicate IDs because JSON syntax is invalid ({err})."),
        )
    })?;

    let mut board: BrainstormBoard = serde_json::from_value(value).map_err(|err| {
        invalid_json_error(
            rel_path,
            format!("Cannot repair duplicate IDs due to invalid card fields ({err})."),
        )
    })?;

    if board.schema_version != BRAINSTORM_SCHEMA_VERSION {
        return Err(AppError::new(
            "BRAINSTORM_SCHEMA_UNSUPPORTED",
            "Unsupported schema versions are never rewritten automatically.",
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        ));
    }

    if board.cards.len() > MAX_BRAINSTORM_CARDS {
        return Err(invalid_json_error(
            rel_path,
            format!("Board exceeds the safety cap of {MAX_BRAINSTORM_CARDS} cards."),
        ));
    }

    for card in &board.cards {
        validate_card(card, rel_path)?;
    }

    let mut used_ids: HashSet<String> = board
        .cards
        .iter()
        .map(|c| c.id.trim().to_string())
        .collect();
    let mut seen_first: HashSet<String> = HashSet::with_capacity(board.cards.len());

    for card in &mut board.cards {
        let base = card.id.trim().to_string();
        if seen_first.insert(base.clone()) {
            card.id = base;
            continue;
        }
        let mut suffix = 1usize;
        let candidate = loop {
            let next = format!("{base}-dup-{suffix}");
            if used_ids.insert(next.clone()) {
                break next;
            }
            suffix += 1;
        };
        seen_first.insert(candidate.clone());
        card.id = candidate;
    }

    validate_board(&board, rel_path)?;
    sort_cards_deterministically(&mut board.cards);
    Ok(board)
}
