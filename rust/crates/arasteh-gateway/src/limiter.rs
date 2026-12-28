//! Fixed-window rate limiter: Redis (shared by every gateway pod) with an in-memory fallback.
use dashmap::DashMap;
use redis::aio::ConnectionManager;
use std::time::{Duration, Instant};

pub enum Limiter {
    Redis(ConnectionManager),
    Memory(DashMap<String, (u64, Instant)>),
}

pub struct Decision {
    pub allowed: bool,
    pub remaining: u64,
    pub retry_after_secs: u64,
}

impl Limiter {
    pub fn memory() -> Self {
        Limiter::Memory(DashMap::new())
    }

    pub async fn hit(&self, key: &str, window: Duration, max: u64) -> Decision {
        match self {
            Limiter::Memory(map) => {
                let now = Instant::now();
                if map.len() > 500_000 {
                    map.retain(|_, (_, reset)| *reset > now);
                }
                let mut e = map.entry(key.to_string()).or_insert((0, now + window));
                if e.1 <= now {
                    *e = (0, now + window);
                }
                e.0 += 1;
                let (count, reset) = *e;
                Decision {
                    allowed: count <= max,
                    remaining: max.saturating_sub(count),
                    retry_after_secs: reset.saturating_duration_since(now).as_secs().max(1),
                }
            }
            Limiter::Redis(conn) => {
                let mut c = conn.clone();
                let redis_key = format!("gw:{key}");
                let res: redis::RedisResult<(u64, i64)> = redis::pipe()
                    .atomic()
                    .incr(&redis_key, 1u64)
                    .pttl(&redis_key)
                    .query_async(&mut c)
                    .await;
                match res {
                    Ok((count, ttl)) => {
                        let mut ttl_ms = ttl;
                        if count == 1 || ttl < 0 {
                            let _: redis::RedisResult<()> = redis::cmd("PEXPIRE")
                                .arg(&redis_key)
                                .arg(window.as_millis() as u64)
                                .query_async(&mut c)
                                .await;
                            ttl_ms = window.as_millis() as i64;
                        }
                        Decision {
                            allowed: count <= max,
                            remaining: max.saturating_sub(count),
                            retry_after_secs: ((ttl_ms.max(1000)) / 1000) as u64,
                        }
                    }
                    // Redis outage must not take the edge down: fail open (Node still enforces its own limits).
                    Err(_) => Decision {
                        allowed: true,
                        remaining: max,
                        retry_after_secs: 1,
                    },
                }
            }
        }
    }
}

/// Route-class policies: (name, window, max per window).
pub fn policy_for(path: &str, method: &axum::http::Method) -> (&'static str, Duration, u64) {
    let min = Duration::from_secs(60);
    if path == "/api/v1/auth/otp/request" && method == axum::http::Method::POST {
        ("otp-request", min, 10)
    } else if path.starts_with("/api/v1/auth/") {
        ("auth", min, 60)
    } else if path.starts_with("/api/v1/search")
        || path.starts_with("/api/v1/home")
        || path.starts_with("/api/v1/ads/events")
    {
        ("discovery", min, 240)
    } else {
        ("api", min, 900)
    }
}
