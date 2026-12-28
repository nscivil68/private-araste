//! Cross-language contract: tokens minted by the Node API must verify in Rust (and be rejected when altered).
use arasteh_core::token::AccessVerifier;
use serde_json::Value;

#[test]
fn rust_verifies_tokens_signed_by_node() {
    let f: Value = serde_json::from_str(include_str!("fixtures/node_tokens.json")).unwrap();
    let v = AccessVerifier::new(f["secret"].as_str().unwrap());
    let ok = v
        .verify(f["valid"].as_str().unwrap(), 1_700_000_000_000.0)
        .expect("valid Node token must verify");
    assert_eq!(
        (ok.sub.as_str(), ok.sid.as_str(), ok.ep),
        ("u-abc123", "sid-1", 3)
    );
    assert!(
        v.verify(f["expired"].as_str().unwrap(), 1_700_000_000_000.0)
            .is_none(),
        "expired"
    );
    assert!(
        v.verify(f["tampered"].as_str().unwrap(), 1_700_000_000_000.0)
            .is_none(),
        "tampered"
    );
    assert!(
        AccessVerifier::new("another-secret-another-secret-another-1")
            .verify(f["valid"].as_str().unwrap(), 1.0)
            .is_none()
    );
}
