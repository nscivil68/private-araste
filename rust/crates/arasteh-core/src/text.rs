//! Persian text canonicalisation (parity with `normalizeFa` in server/security.ts): banned-term checks must not be
//! dodgable with Arabic letters, ZWNJ, tatweel/harakat or digit variants.
use unicode_normalization::UnicodeNormalization;

pub fn normalize_fa(input: &str) -> String {
    let mapped: String = input
        .nfkc()
        .filter_map(|c| match c {
            '\u{064A}' | '\u{0649}' => Some('\u{06CC}'),
            '\u{0643}' => Some('\u{06A9}'),
            '\u{200B}'..='\u{200D}'
            | '\u{2060}'
            | '\u{FEFF}'
            | '\u{0640}'
            | '\u{064B}'..='\u{065F}' => None,
            '\u{06F0}'..='\u{06F9}' => char::from_digit(c as u32 - 0x06F0, 10),
            '\u{0660}'..='\u{0669}' => char::from_digit(c as u32 - 0x0660, 10),
            _ => Some(c),
        })
        .collect();
    mapped
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// Returns the banned terms present in `text` (only enforced for medical risk tier 3).
pub fn banned_hits<'a>(text: &str, banned: &'a [String], risk_tier: u8) -> Vec<&'a str> {
    if risk_tier < 3 {
        return vec![];
    }
    let n = normalize_fa(text);
    banned
        .iter()
        .filter(|t| {
            let t = normalize_fa(t);
            !t.is_empty() && n.contains(&t)
        })
        .map(String::as_str)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn resists_obfuscation() {
        let banned = vec!["بهترین".to_string(), "تخفیف".to_string()];
        assert_eq!(banned_hits("بهتريـن تخفیف", &banned, 3).len(), 2);
        assert_eq!(banned_hits("ت\u{200c}خفیف", &banned, 3), vec!["تخفیف"]);
        assert!(banned_hits("تخفیف", &banned, 1).is_empty());
        assert_eq!(normalize_fa("۱۲۳  ٤٥٦"), "123 456");
    }
}
