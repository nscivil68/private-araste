use std::{path::PathBuf, time::Duration};

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub upstream: String,
    pub static_dir: PathBuf,
    pub session_secret: Option<String>,
    pub redis_url: Option<String>,
    pub database_url: Option<String>,
    pub app_url: String,
    pub is_prod: bool,
    /// Trust the left-most X-Forwarded-For (only when a trusted CDN/LB is in front).
    pub trust_xff: bool,
    pub max_body_bytes: usize,
    pub upstream_timeout: Duration,
    pub max_in_flight: usize,
    /// Multiplies every rate-limit ceiling. ONLY for load tests (default 1); refused in production.
    pub rate_scale: u64,
}

fn env(name: &str) -> Option<String> {
    std::env::var(name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}
fn flag(name: &str, default: bool) -> bool {
    env(name)
        .map(|v| matches!(v.to_lowercase().as_str(), "1" | "true" | "yes"))
        .unwrap_or(default)
}
fn num<T: std::str::FromStr>(name: &str, default: T) -> T {
    env(name).and_then(|v| v.parse().ok()).unwrap_or(default)
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let is_prod = env("NODE_ENV").as_deref() == Some("production") || flag("PRODUCTION", false);
        let session_secret = env("SESSION_SECRET");
        if is_prod && session_secret.as_deref().map(str::len).unwrap_or(0) < 32 {
            return Err("SESSION_SECRET (>= 32 chars) is required in production".into());
        }
        Ok(Self {
            port: num("GATEWAY_PORT", 8080),
            upstream: env("UPSTREAM_URL")
                .unwrap_or_else(|| "http://127.0.0.1:3000".into())
                .trim_end_matches('/')
                .to_string(),
            static_dir: env("STATIC_DIR")
                .map(PathBuf::from)
                .unwrap_or_else(|| PathBuf::from("dist")),
            session_secret,
            redis_url: env("REDIS_URL"),
            database_url: env("DATABASE_URL"),
            app_url: env("APP_URL")
                .unwrap_or_default()
                .trim_end_matches('/')
                .to_string(),
            is_prod,
            trust_xff: flag("TRUST_XFF", false),
            max_body_bytes: num("MAX_BODY_BYTES", 16 * 1024 * 1024),
            upstream_timeout: Duration::from_millis(num("UPSTREAM_TIMEOUT_MS", 30_000)),
            max_in_flight: num("MAX_IN_FLIGHT", 4096),
            rate_scale: if is_prod {
                1
            } else {
                num("RATE_LIMIT_SCALE", 1u64).max(1)
            },
        })
    }

    pub fn for_tests(upstream: &str, static_dir: PathBuf) -> Self {
        Self {
            port: 0,
            upstream: upstream.trim_end_matches('/').into(),
            static_dir,
            session_secret: Some("t".repeat(48)),
            redis_url: None,
            database_url: None,
            app_url: String::new(),
            is_prod: true,
            trust_xff: false,
            max_body_bytes: 1024 * 1024,
            upstream_timeout: Duration::from_secs(5),
            max_in_flight: 64,
            rate_scale: 1,
        }
    }
}
