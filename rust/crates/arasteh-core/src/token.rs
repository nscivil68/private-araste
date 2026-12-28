//! Access tokens issued by the Node API: `base64url(json).base64url(HMAC-SHA256(key, base64url(json)))`
//! with key = HKDF-SHA256(secret, salt="arasteh-v1", info=purpose). Rust verifies them natively.
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD as B64};
use hkdf::Hkdf;
use hmac::{Hmac, Mac};
use serde::Deserialize;
use sha2::Sha256;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone, Deserialize, PartialEq)]
pub struct AccessClaims {
    pub sub: String,
    pub sid: String,
    /// per-user revocation epoch (bumped on block / role change)
    pub ep: u64,
    /// expiry, milliseconds since epoch
    pub exp: f64,
}

pub fn derive_key(secret: &str, purpose: &str) -> [u8; 32] {
    let hk = Hkdf::<Sha256>::new(Some(b"arasteh-v1"), secret.as_bytes());
    let mut okm = [0u8; 32];
    hk.expand(purpose.as_bytes(), &mut okm)
        .expect("32 bytes is a valid HKDF length");
    okm
}

#[derive(Clone)]
pub struct AccessVerifier {
    key: [u8; 32],
}

impl AccessVerifier {
    pub fn new(secret: &str) -> Self {
        Self {
            key: derive_key(secret, "access-token"),
        }
    }

    /// Signature + expiry only. Revocation (Redis `rev:<sid>` / `ue:<sub>`) is checked by the caller.
    pub fn verify(&self, token: &str, now_ms: f64) -> Option<AccessClaims> {
        if token.is_empty() || token.len() > 2048 {
            return None;
        }
        let (body, sig) = token.split_once('.')?;
        if sig.contains('.') {
            return None;
        }
        let sig_bytes = B64.decode(sig).ok()?;
        let mut mac = HmacSha256::new_from_slice(&self.key).ok()?;
        mac.update(body.as_bytes());
        mac.verify_slice(&sig_bytes).ok()?; // constant-time
        let claims: AccessClaims = serde_json::from_slice(&B64.decode(body).ok()?).ok()?;
        (claims.exp >= now_ms).then_some(claims)
    }

    /// Test/dev helper: mint a token exactly like the Node implementation.
    pub fn sign(&self, sub: &str, sid: &str, ep: u64, exp_ms: f64) -> String {
        let body = B64.encode(format!(
            r#"{{"sub":"{sub}","sid":"{sid}","ep":{ep},"exp":{exp_ms}}}"#
        ));
        let mut mac = HmacSha256::new_from_slice(&self.key).expect("hmac key");
        mac.update(body.as_bytes());
        format!("{body}.{}", B64.encode(mac.finalize().into_bytes()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_and_tamper() {
        let v = AccessVerifier::new("s".repeat(48).as_str());
        let t = v.sign("u-1", "sid-1", 0, 4_102_444_800_000.0);
        assert_eq!(v.verify(&t, 1.0).unwrap().sub, "u-1");
        assert!(v.verify(&format!("{t}x"), 1.0).is_none());
        assert!(v.verify(&t, 5_000_000_000_000.0).is_none(), "expired");
        let other = AccessVerifier::new("different-secret-different-secret-12345");
        assert!(other.verify(&t, 1.0).is_none());
        assert!(v.verify("a.b.c", 1.0).is_none());
        assert!(v.verify("", 1.0).is_none());
    }
}
