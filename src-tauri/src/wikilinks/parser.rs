use crate::wikilinks::models::ParsedWikilink;

fn parse_fence_marker(trimmed: &str) -> Option<(char, usize)> {
    let first = trimmed.chars().next()?;
    if first != '`' && first != '~' {
        return None;
    }
    let count = trimmed.chars().take_while(|&c| c == first).count();
    if count >= 3 {
        Some((first, count))
    } else {
        None
    }
}

fn split_wikilink_inner(inner: &str) -> (String, String, Option<String>, String) {
    let (target_part, alias_part) = match inner.split_once('|') {
        Some((t, a)) => (t.trim(), Some(a.trim())),
        None => (inner.trim(), None),
    };

    let (note_part, heading_part) = match target_part.split_once('#') {
        Some((n, h)) => {
            let trimmed_heading = h.trim();
            let heading = if trimmed_heading.is_empty() {
                None
            } else {
                Some(trimmed_heading.to_string())
            };
            (n.trim(), heading)
        }
        None => (target_part, None),
    };

    let raw_target = target_part.to_string();
    let target_note = note_part.to_string();
    let display_label = alias_part
        .filter(|a| !a.is_empty())
        .map(ToString::to_string)
        .unwrap_or_else(|| raw_target.clone());

    (raw_target, target_note, heading_part, display_label)
}

/// Extract `[[target]]` wikilinks from Markdown source while skipping fenced and inline code.
pub fn extract_wikilinks(markdown: &str) -> Vec<ParsedWikilink> {
    let mut results = Vec::new();
    let mut active_fence: Option<(char, usize)> = None;

    for (line_idx, raw_line) in markdown.lines().enumerate() {
        let line_num = line_idx + 1;
        let trimmed = raw_line.trim_start();

        if let Some((fence_char, fence_len)) = active_fence {
            if let Some((close_char, close_len)) = parse_fence_marker(trimmed) {
                let after = trimmed[close_char.len_utf8() * close_len..].trim();
                if close_char == fence_char && close_len >= fence_len && after.is_empty() {
                    active_fence = None;
                }
            }
            continue;
        }

        if let Some(fence) = parse_fence_marker(trimmed) {
            // Single-line fenced marker without inline backtick closing activates block fence.
            let fence_bytes = fence.0.len_utf8() * fence.1;
            let info = &trimmed[fence_bytes..];
            if !(fence.0 == '`' && info.contains('`')) {
                active_fence = Some(fence);
                continue;
            }
        }

        let bytes = raw_line.as_bytes();
        let mut i = 0;
        let mut inline_backticks: Option<usize> = None;

        while i < bytes.len() {
            // Skip escaped sequences cleanly outside inline code.
            if inline_backticks.is_none() && bytes[i] == b'\\' && i + 1 < bytes.len() {
                i += 2;
                continue;
            }

            if bytes[i] == b'`' {
                let mut tick_count = 0;
                while i + tick_count < bytes.len() && bytes[i + tick_count] == b'`' {
                    tick_count += 1;
                }
                match inline_backticks {
                    None => inline_backticks = Some(tick_count),
                    Some(open_len) if open_len == tick_count => inline_backticks = None,
                    Some(_) => {}
                }
                i += tick_count;
                continue;
            }

            if inline_backticks.is_none() && i + 1 < bytes.len() && &bytes[i..i + 2] == b"[[" {
                // Skip Markdown image embeds like `![[...]]`.
                if i > 0 && bytes[i - 1] == b'!' {
                    i += 2;
                    continue;
                }

                // Scan on the same line until `]]` (abort cleanly if nested `[[` or EOL).
                let start = i + 2;
                if let Some(rel_close) = raw_line[start..].find("]]") {
                    let inner = &raw_line[start..start + rel_close];
                    if !inner.contains("[[") {
                        let (raw_target, target_note, heading, display_label) =
                            split_wikilink_inner(inner);
                        results.push(ParsedWikilink {
                            raw_target,
                            target_note,
                            heading,
                            display_label,
                            line: line_num,
                        });
                        i = start + rel_close + 2;
                        continue;
                    }
                }
            }

            // Advance by UTF-8 character boundary cleanly.
            let ch_len = raw_line[i..].chars().next().map_or(1, char::len_utf8);
            i += ch_len;
        }
    }

    results
}
