//! Shared, dependency-light building blocks. Everything here is byte-compatible with the Node.js implementation
//! so both runtimes can serve the same users during the incremental migration (strangler pattern).
pub mod text;
pub mod token;
pub mod totp;
