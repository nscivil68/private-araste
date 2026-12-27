//! Endpoints already served natively by Rust straight from PostgreSQL (strangler step 1).
//! Responses are byte-for-byte the same JSON the Node API produced, cached and invalidated by the DB change feed.
use crate::{proxy, state::AppState};
use axum::{
    body::Body,
    extract::{ConnectInfo, Query, Request, State},
    http::{HeaderValue, StatusCode, header},
    response::Response,
};
use serde_json::{Value, json};
use sqlx::{PgPool, postgres::PgListener};
use std::{collections::HashMap, net::SocketAddr, sync::Arc, sync::atomic::Ordering::Relaxed};

async fn load(st: &AppState, pool: &PgPool, collection: &'static str) -> Result<Arc<Value>, String> {
    if let Some(hit) = st.cache.get(collection).await {
        st.metrics.cache_hits.fetch_add(1, Relaxed);
        return Ok(hit);
    }
    let rows: Vec<(Value,)> = sqlx::query_as("SELECT data FROM platform.documents WHERE collection = $1 ORDER BY seq")
        .bind(collection)
        .fetch_all(pool)
        .await
        .map_err(|e| e.to_string())?;
    let v = Arc::new(Value::Array(rows.into_iter().map(|r| r.0).collect()));
    st.cache.insert(collection.to_string(), v.clone()).await;
    Ok(v)
}

fn json_response(v: Value) -> Response {
    let mut r = Response::new(Body::from(v.to_string()));
    r.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static("application/json; charset=utf-8"));
    // Public, slowly-changing reference data: safe for CDN/browser caching for a short time.
    r.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("public, max-age=30, stale-while-revalidate=60"));
    r.headers_mut().insert("x-served-by", HeaderValue::from_static("rust"));
    r
}

pub async fn cities(State(st): State<AppState>, peer: ConnectInfo<SocketAddr>, req: Request) -> Response {
    let Some(pool) = st.db.clone() else { return proxy::proxy(State(st), peer, req).await };
    match load(&st, &pool, "cities").await {
        Ok(items) => {
            st.metrics.native_hits.fetch_add(1, Relaxed);
            json_response(json!({ "items": *items }))
        }
        Err(e) => {
            tracing::warn!(error = %e, "native cities failed, falling back to upstream");
            proxy::proxy(State(st), peer, req).await
        }
    }
}

pub async fn categories(State(st): State<AppState>, peer: ConnectInfo<SocketAddr>, Query(q): Query<HashMap<String, String>>, req: Request) -> Response {
    let Some(pool) = st.db.clone() else { return proxy::proxy(State(st), peer, req).await };
    match load(&st, &pool, "serviceTypes").await {
        Ok(all) => {
            st.metrics.native_hits.fetch_add(1, Relaxed);
            let kind = q.get("kind");
            let items: Vec<&Value> = all
                .as_array()
                .map(|a| a.iter().filter(|t| t["isActive"] == json!(true) && kind.is_none_or(|k| t["kind"].as_str() == Some(k.as_str()))).collect())
                .unwrap_or_default();
            json_response(json!({ "items": items }))
        }
        Err(e) => {
            tracing::warn!(error = %e, "native categories failed, falling back to upstream");
            proxy::proxy(State(st), peer, req).await
        }
    }
}

/// Keeps the native caches coherent: any committed change to these collections drops the cached copy immediately.
pub fn spawn_cache_invalidator(st: AppState) {
    let Some(pool) = st.db.clone() else { return };
    tokio::spawn(async move {
        loop {
            match PgListener::connect_with(&pool).await {
                Ok(mut l) => {
                    if l.listen("arasteh_changes").await.is_err() {
                        tokio::time::sleep(std::time::Duration::from_secs(2)).await;
                        continue;
                    }
                    // anything may have changed while we were disconnected
                    st.cache.invalidate_all();
                    while let Ok(n) = l.recv().await {
                        if let Ok(v) = serde_json::from_str::<Value>(n.payload()) {
                            if matches!(v["c"].as_str(), Some("cities" | "serviceTypes")) {
                                st.cache.invalidate(v["c"].as_str().unwrap()).await;
                            }
                        }
                    }
                }
                Err(e) => tracing::warn!(error = %e, "change-feed connect failed"),
            }
            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
    });
}

#[allow(dead_code)]
fn _status() -> StatusCode {
    StatusCode::OK
}
