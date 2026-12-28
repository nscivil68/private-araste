//! Arasteh edge gateway: serves the SPA, shields and observes the API, answers hot read endpoints natively and
//! proxies everything else to the Node API while modules are migrated to Rust one at a time.
pub mod config;
pub mod limiter;
pub mod metrics;
pub mod native;
pub mod proxy;
pub mod security;
pub mod state;

use axum::{
    Json, Router,
    extract::{ConnectInfo, Request, State},
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, get},
};
use state::AppState;
use std::{net::SocketAddr, sync::atomic::Ordering::Relaxed, time::Instant};
use tower_http::{
    compression::CompressionLayer,
    limit::RequestBodyLimitLayer,
    services::{ServeDir, ServeFile},
};

/// Observability + request id for every request.
async fn observe(State(st): State<AppState>, mut req: Request, next: Next) -> Response {
    let started = Instant::now();
    let rid = proxy::request_id(req.headers());
    req.headers_mut()
        .insert("x-request-id", HeaderValue::from_str(&rid).unwrap());
    st.metrics.in_flight.fetch_add(1, Relaxed);
    let mut res = next.run(req).await;
    st.metrics.in_flight.fetch_sub(1, Relaxed);
    st.metrics
        .observe(res.status().as_u16(), started.elapsed().as_micros() as u64);
    res.headers_mut()
        .entry("x-request-id")
        .or_insert(HeaderValue::from_str(&rid).unwrap());
    res
}

async fn rate_limit(
    State(st): State<AppState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    req: Request,
    next: Next,
) -> Response {
    let (name, window, max) = limiter::policy_for(req.uri().path(), req.method());
    let ip = proxy::client_ip(st.cfg.trust_xff, req.headers(), peer);
    // Authenticated traffic is limited per user (a shared NAT must not starve everyone); auth endpoints stay per-IP.
    let who = if name.starts_with("otp") || name == "auth" {
        format!("ip:{ip}")
    } else {
        req.headers()
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .and_then(|t| st.verifier.as_ref()?.verify(t, now_ms()))
            .map(|c| format!("u:{}", c.sub))
            .unwrap_or_else(|| format!("ip:{ip}"))
    };
    let d = st
        .limiter
        .hit(&format!("{name}:{who}"), window, max * st.cfg.rate_scale)
        .await;
    if !d.allowed {
        st.metrics.rate_limited.fetch_add(1, Relaxed);
        let rid = proxy::request_id(req.headers());
        let mut r = proxy::api_error(
            StatusCode::TOO_MANY_REQUESTS,
            "RATE_LIMITED",
            "تعداد درخواست‌های شما بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.",
            &rid,
        );
        r.headers_mut()
            .insert(header::RETRY_AFTER, HeaderValue::from(d.retry_after_secs));
        r.headers_mut()
            .insert("x-ratelimit-remaining", HeaderValue::from(0u64));
        return r;
    }
    let mut res = next.run(req).await;
    res.headers_mut()
        .insert("x-ratelimit-remaining", HeaderValue::from(d.remaining));
    res
}

pub fn now_ms() -> f64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as f64)
        .unwrap_or(0.0)
}

async fn healthz() -> impl IntoResponse {
    Json(serde_json::json!({ "status": "ok", "service": "arasteh-gateway" }))
}

async fn readyz(State(st): State<AppState>) -> Response {
    let up = st
        .http
        .get(format!("{}/healthz", st.cfg.upstream))
        .timeout(std::time::Duration::from_secs(2))
        .send()
        .await;
    let upstream_ok = up.map(|r| r.status().is_success()).unwrap_or(false);
    let redis_ok = match &st.redis {
        Some(c) => redis::cmd("PING")
            .query_async::<String>(&mut c.clone())
            .await
            .is_ok(),
        None => true,
    };
    let db_ok = match &st.db {
        Some(p) => sqlx::query("SELECT 1").execute(p).await.is_ok(),
        None => true,
    };
    let ok = upstream_ok && redis_ok && db_ok;
    let body = Json(
        serde_json::json!({ "status": if ok { "ready" } else { "degraded" }, "upstream": upstream_ok, "redis": redis_ok, "database": db_ok }),
    );
    (
        if ok {
            StatusCode::OK
        } else {
            StatusCode::SERVICE_UNAVAILABLE
        },
        body,
    )
        .into_response()
}

async fn metrics(State(st): State<AppState>) -> Response {
    let mut r = Response::new(axum::body::Body::from(st.metrics.render()));
    r.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/plain; version=0.0.4"),
    );
    r
}

pub fn build_app(st: AppState) -> Router {
    let api = Router::new()
        .route("/api/v1/cities", get(native::cities))
        .route("/api/v1/categories", get(native::categories))
        .route("/api/{*rest}", any(proxy::proxy))
        .layer(middleware::from_fn_with_state(st.clone(), rate_limit))
        .layer(RequestBodyLimitLayer::new(st.cfg.max_body_bytes));

    let index = st.cfg.static_dir.join("index.html");
    let spa = ServeDir::new(&st.cfg.static_dir)
        .append_index_html_on_directories(true)
        .fallback(ServeFile::new(index));
    let spa = Router::new()
        .fallback_service(spa)
        .layer(middleware::from_fn(security::static_cache));

    Router::new()
        .route("/healthz", get(healthz))
        .route("/readyz", get(readyz))
        .route("/metrics", get(metrics))
        .merge(api)
        .merge(spa)
        .layer(CompressionLayer::new())
        .layer(middleware::from_fn_with_state(
            st.clone(),
            security::headers,
        ))
        .layer(middleware::from_fn_with_state(st.clone(), observe))
        .with_state(st)
}
