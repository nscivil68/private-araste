//! Streaming reverse proxy to the Node API (the legacy implementation being migrated endpoint-by-endpoint).
use crate::state::AppState;
use axum::{
    body::Body,
    extract::{ConnectInfo, Request, State},
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
};
use std::net::SocketAddr;

const HOP_BY_HOP: [&str; 8] = [
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
];

pub fn api_error(status: StatusCode, code: &str, message: &str, request_id: &str) -> Response {
    let body = serde_json::json!({ "code": code, "message": message, "requestId": request_id })
        .to_string();
    let mut r = Response::new(Body::from(body));
    *r.status_mut() = status;
    r.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    r.headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    r
}

fn is_hop(name: &HeaderName, extra: &[String]) -> bool {
    let n = name.as_str();
    HOP_BY_HOP.contains(&n) || extra.iter().any(|e| e == n)
}

fn connection_tokens(h: &HeaderMap) -> Vec<String> {
    h.get_all(header::CONNECTION)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(','))
        .map(|t| t.trim().to_ascii_lowercase())
        .filter(|t| !t.is_empty())
        .collect()
}

pub fn client_ip(trust_xff: bool, headers: &HeaderMap, peer: SocketAddr) -> String {
    if trust_xff {
        if let Some(first) = headers
            .get("x-forwarded-for")
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.split(',').next())
            .map(str::trim)
        {
            if first.parse::<std::net::IpAddr>().is_ok() {
                return first.to_string();
            }
        }
    }
    peer.ip().to_string()
}

pub fn request_id(headers: &HeaderMap) -> String {
    headers
        .get("x-request-id")
        .and_then(|v| v.to_str().ok())
        .filter(|v| {
            (8..=64).contains(&v.len())
                && v.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        })
        .map(str::to_string)
        .unwrap_or_else(|| format!("req-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]))
}

pub async fn proxy(
    State(st): State<AppState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    req: Request,
) -> Response {
    let rid = request_id(req.headers());
    // Load shedding: fail fast instead of queueing unboundedly when the upstream is saturated.
    let Ok(_permit) = st.in_flight.clone().try_acquire_owned() else {
        st.metrics
            .shed
            .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let mut r = api_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "OVERLOADED",
            "سرور در حال حاضر شلوغ است. چند لحظه بعد دوباره تلاش کنید.",
            &rid,
        );
        r.headers_mut()
            .insert(header::RETRY_AFTER, HeaderValue::from_static("1"));
        return r;
    };

    let (parts, body) = req.into_parts();
    let path_q = parts
        .uri
        .path_and_query()
        .map(|p| p.as_str())
        .unwrap_or("/");
    let url = format!("{}{}", st.cfg.upstream, path_q);
    let extra = connection_tokens(&parts.headers);

    let mut rb = st
        .http
        .request(parts.method.clone(), &url)
        .timeout(st.cfg.upstream_timeout);
    for (k, v) in parts.headers.iter() {
        if k == header::HOST
            || is_hop(k, &extra)
            || k.as_str() == "x-forwarded-for"
            || k.as_str() == "x-request-id"
        {
            continue;
        }
        rb = rb.header(k, v);
    }
    let ip = client_ip(st.cfg.trust_xff, &parts.headers, peer);
    let xff = match parts
        .headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
    {
        Some(prev) if st.cfg.trust_xff => format!("{prev}, {}", peer.ip()),
        _ => peer.ip().to_string(),
    };
    rb = rb
        .header("x-forwarded-for", xff)
        .header("x-request-id", &rid)
        .header(
            "x-forwarded-proto",
            if st.cfg.is_prod { "https" } else { "http" },
        );
    if let Some(h) = parts.headers.get(header::HOST) {
        rb = rb.header("x-forwarded-host", h);
    }
    let _ = ip;
    rb = rb.body(reqwest::Body::wrap_stream(body.into_data_stream()));

    match rb.send().await {
        Ok(resp) => {
            let mut out = Response::builder().status(resp.status());
            let up_extra = connection_tokens(resp.headers());
            if let Some(h) = out.headers_mut() {
                for (k, v) in resp.headers().iter() {
                    if !is_hop(k, &up_extra) {
                        h.append(k, v.clone()); // keeps duplicate Set-Cookie headers intact
                    }
                }
                h.insert("x-request-id", HeaderValue::from_str(&rid).unwrap());
            }
            out.body(Body::from_stream(resp.bytes_stream()))
                .unwrap_or_else(|_| {
                    api_error(
                        StatusCode::BAD_GATEWAY,
                        "BAD_GATEWAY",
                        "پاسخ نامعتبر از سرور.",
                        &rid,
                    )
                })
        }
        Err(e) => {
            st.metrics
                .proxy_errors
                .fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            tracing::warn!(error = %e, url = %url, "upstream error");
            if e.is_timeout() {
                api_error(
                    StatusCode::GATEWAY_TIMEOUT,
                    "UPSTREAM_TIMEOUT",
                    "پاسخ سرور بیش از حد طول کشید. دوباره تلاش کنید.",
                    &rid,
                )
            } else {
                api_error(
                    StatusCode::BAD_GATEWAY,
                    "UPSTREAM_UNAVAILABLE",
                    "سرویس موقتاً در دسترس نیست. لطفاً چند لحظه بعد تلاش کنید.",
                    &rid,
                )
            }
        }
    }
}

#[allow(dead_code)]
pub fn into_response(r: impl IntoResponse) -> Response {
    r.into_response()
}
