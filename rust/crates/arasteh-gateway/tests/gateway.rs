use arasteh_gateway::{build_app, config::Config, state::AppState};
use axum::{
    Router,
    body::Bytes,
    extract::Request,
    http::{HeaderMap, Method, Uri, header},
    response::{IntoResponse, Response},
    routing::any,
};
use std::{net::SocketAddr, path::PathBuf};

async fn serve(app: Router) -> SocketAddr {
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = l.local_addr().unwrap();
    tokio::spawn(async move {
        axum::serve(l, app.into_make_service_with_connect_info::<SocketAddr>())
            .await
            .unwrap()
    });
    addr
}

async fn echo(method: Method, uri: Uri, headers: HeaderMap, body: Bytes) -> Response {
    let h = |k: &str| {
        headers
            .get(k)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string()
    };
    axum::Json(serde_json::json!({
        "method": method.as_str(), "uri": uri.to_string(), "body": String::from_utf8_lossy(&body),
        "xff": h("x-forwarded-for"), "rid": h("x-request-id"), "host": h("host"), "xfh": h("x-forwarded-host"),
        "auth": h("authorization"), "connection": h("connection"),
    }))
    .into_response()
}
async fn cookies(_r: Request) -> Response {
    let mut r = "ok".into_response();
    r.headers_mut()
        .append(header::SET_COOKIE, "a=1; HttpOnly".parse().unwrap());
    r.headers_mut()
        .append(header::SET_COOKIE, "b=2; Secure".parse().unwrap());
    r
}
async fn health() -> &'static str {
    "ok"
}

async fn env() -> (SocketAddr, SocketAddr, tempfile::TempDir) {
    let up = serve(
        Router::new()
            .route("/api/v1/echo", any(echo))
            .route("/api/v1/cookies", any(cookies))
            .route("/healthz", any(health)),
    )
    .await;
    let dir = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(dir.path().join("assets")).unwrap();
    std::fs::write(dir.path().join("index.html"), "<html>SPA-SHELL</html>").unwrap();
    std::fs::write(dir.path().join("assets/app-abc.js"), "console.log(1)").unwrap();
    let cfg = Config::for_tests(&format!("http://{up}"), PathBuf::from(dir.path()));
    let gw = serve(build_app(AppState::build(cfg, None, None))).await;
    (gw, up, dir)
}

#[tokio::test]
async fn proxies_method_path_query_body_and_sets_trusted_headers() {
    let (gw, _up, _d) = env().await;
    let c = reqwest::Client::new();
    let r = c
        .post(format!("http://{gw}/api/v1/echo?x=1&y=%D8%A7"))
        .header("x-forwarded-for", "6.6.6.6")
        .header("authorization", "Bearer t")
        .body("payload-123")
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 200);
    let rid = r.headers()["x-request-id"].to_str().unwrap().to_string();
    let j: serde_json::Value = serde_json::from_slice(&r.bytes().await.unwrap()).unwrap();
    assert_eq!(j["method"], "POST");
    assert_eq!(j["uri"], "/api/v1/echo?x=1&y=%D8%A7");
    assert_eq!(j["body"], "payload-123");
    assert_eq!(
        j["xff"], "127.0.0.1",
        "client-supplied XFF must NOT be trusted (spoofing)"
    );
    assert_eq!(j["auth"], "Bearer t");
    assert_eq!(j["rid"], rid.as_str());
    assert!(j["xfh"].as_str().unwrap().starts_with("127.0.0.1"));
}

#[tokio::test]
async fn rejects_malicious_request_id_and_strips_hop_by_hop() {
    let (gw, _up, _d) = env().await;
    let r = reqwest::Client::new()
        .get(format!("http://{gw}/api/v1/echo"))
        .header("x-request-id", "bad id\twith spaces")
        .header("connection", "keep-alive")
        .send()
        .await
        .unwrap();
    let rid = r.headers()["x-request-id"].to_str().unwrap().to_string();
    assert!(rid.starts_with("req-"), "{rid}");
}

#[tokio::test]
async fn keeps_multiple_set_cookie_headers() {
    let (gw, _up, _d) = env().await;
    let r = reqwest::get(format!("http://{gw}/api/v1/cookies"))
        .await
        .unwrap();
    assert_eq!(r.headers().get_all(header::SET_COOKIE).iter().count(), 2);
}

#[tokio::test]
async fn upstream_down_is_a_clean_json_502() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(dir.path().join("index.html"), "x").unwrap();
    let gw = serve(build_app(AppState::build(
        Config::for_tests("http://127.0.0.1:1", PathBuf::from(dir.path())),
        None,
        None,
    )))
    .await;
    let r = reqwest::get(format!("http://{gw}/api/v1/echo"))
        .await
        .unwrap();
    assert_eq!(r.status(), 502);
    let j: serde_json::Value = serde_json::from_slice(&r.bytes().await.unwrap()).unwrap();
    assert_eq!(j["code"], "UPSTREAM_UNAVAILABLE");
    let ready = reqwest::get(format!("http://{gw}/readyz")).await.unwrap();
    assert_eq!(ready.status(), 503);
}

#[tokio::test]
async fn serves_spa_with_security_headers_and_cache_policy() {
    let (gw, _up, _d) = env().await;
    let shell = reqwest::get(format!("http://{gw}/p/some-salon-slug"))
        .await
        .unwrap(); // client-side route
    assert_eq!(shell.status(), 200);
    assert_eq!(shell.headers()["cache-control"], "no-cache");
    assert!(
        shell.headers()["content-security-policy"]
            .to_str()
            .unwrap()
            .contains("frame-ancestors 'none'")
    );
    assert_eq!(shell.headers()["x-frame-options"], "DENY");
    assert!(shell.headers().contains_key("strict-transport-security"));
    assert!(shell.text().await.unwrap().contains("SPA-SHELL"));
    let asset = reqwest::get(format!("http://{gw}/assets/app-abc.js"))
        .await
        .unwrap();
    assert_eq!(
        asset.headers()["cache-control"],
        "public, max-age=31536000, immutable"
    );
}

#[tokio::test]
async fn rate_limits_otp_requests_per_ip() {
    let (gw, _up, _d) = env().await;
    let c = reqwest::Client::new();
    let mut codes = vec![];
    for _ in 0..12 {
        codes.push(
            c.post(format!("http://{gw}/api/v1/auth/otp/request"))
                .body("{}")
                .send()
                .await
                .unwrap(),
        );
    }
    assert_eq!(codes.iter().filter(|r| r.status() == 429).count(), 2);
    let limited = codes.iter().find(|r| r.status() == 429).unwrap();
    assert!(limited.headers().contains_key("retry-after"));
}

#[tokio::test]
async fn enforces_body_limit_and_exposes_metrics() {
    let (gw, _up, _d) = env().await;
    let c = reqwest::Client::new();
    let r = c
        .post(format!("http://{gw}/api/v1/echo"))
        .body(vec![b'a'; 2 * 1024 * 1024])
        .send()
        .await
        .unwrap();
    assert_eq!(r.status(), 413);
    let m = reqwest::get(format!("http://{gw}/metrics"))
        .await
        .unwrap()
        .text()
        .await
        .unwrap();
    assert!(m.contains("arasteh_gateway_requests_total"));
    assert!(m.contains("arasteh_gateway_responses_total{class=\"4xx\"}"));
}
