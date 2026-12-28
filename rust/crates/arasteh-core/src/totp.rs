//! RFC 6238 TOTP (SHA-1, 6 digits, 30 s) — compatible with the Node implementation and any authenticator app.
use hmac::{Hmac, Mac};
use sha1::Sha1;
use subtle::ConstantTimeEq;

const B32: &[u8; 32] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

pub fn base32_decode(s: &str) -> Option<Vec<u8>> {
    let (mut bits, mut value, mut out) = (0u32, 0u32, Vec::new());
    for ch in s
        .trim_end_matches('=')
        .chars()
        .filter(|c| !c.is_whitespace())
    {
        let idx = B32
            .iter()
            .position(|&b| b as char == ch.to_ascii_uppercase())? as u32;
        value = (value << 5) | idx;
        bits += 5;
        if bits >= 8 {
            out.push(((value >> (bits - 8)) & 255) as u8);
            bits -= 8;
        }
    }
    Some(out)
}

pub fn hotp(key: &[u8], counter: u64) -> String {
    let mut mac = Hmac::<Sha1>::new_from_slice(key).expect("hmac key");
    mac.update(&counter.to_be_bytes());
    let h = mac.finalize().into_bytes();
    let off = (h[h.len() - 1] & 0x0f) as usize;
    let bin = (u32::from(h[off] & 0x7f) << 24)
        | (u32::from(h[off + 1]) << 16)
        | (u32::from(h[off + 2]) << 8)
        | u32::from(h[off + 3]);
    format!("{:06}", bin % 1_000_000)
}

/// Returns the matched time-step (for replay protection) within ±1 step of clock drift.
pub fn verify(secret_b32: &str, code: &str, now_ms: u64) -> Option<u64> {
    if code.len() != 6 || !code.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let key = base32_decode(secret_b32)?;
    let step = now_ms / 30_000;
    for w in [-1i64, 0, 1] {
        let s = (step as i64 + w) as u64;
        if hotp(&key, s).as_bytes().ct_eq(code.as_bytes()).into() {
            return Some(s);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rfc6238_vector() {
        assert_eq!(hotp(b"12345678901234567890", 59 / 30), "287082");
        assert_eq!(
            verify("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "287082", 59_000),
            Some(1)
        );
        assert_eq!(
            verify("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "000000", 59_000),
            None
        );
    }
}
