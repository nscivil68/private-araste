use arasteh_gateway::{build_app, config::Config, native, state::AppState};
use std::{net::SocketAddr, time::Duration};

#[tokio::main]
async fn main() {
    let cfg = match Config::from_env() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[config] refusing to start: {e}");
            std::process::exit(1);
        }
    };
    let filter =
        tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into());
    if cfg.is_prod {
        tracing_subscriber::fmt()
            .json()
            .with_env_filter(filter)
            .init();
    } else {
        tracing_subscriber::fmt().with_env_filter(filter).init();
    }

    let redis = match &cfg.redis_url {
        Some(url) => match redis::Client::open(url.as_str()) {
            Ok(c) => match tokio::time::timeout(
                Duration::from_secs(5),
                redis::aio::ConnectionManager::new(c),
            )
            .await
            {
                Ok(Ok(m)) => {
                    tracing::info!("redis connected (shared rate limiting)");
                    Some(m)
                }
                Ok(Err(e)) => {
                    tracing::warn!("redis unavailable ({e}); using in-memory rate limiting");
                    None
                }
                Err(_) => {
                    tracing::warn!("redis connection timed out; using in-memory rate limiting");
                    None
                }
            },
            Err(e) => {
                tracing::warn!("invalid REDIS_URL: {e}");
                None
            }
        },
        None => None,
    };
    let db = match &cfg.database_url {
        Some(url) => match sqlx::mysql::MySqlPoolOptions::new()
            .max_connections(10)
            .acquire_timeout(Duration::from_secs(5))
            .connect(url)
            .await
        {
            Ok(p) => {
                tracing::info!("mysql connected (native endpoints enabled)");
                Some(p)
            }
            Err(e) => {
                tracing::warn!("mysql unavailable ({e}); native endpoints fall back to upstream");
                None
            }
        },
        None => None,
    };

    let port = cfg.port;
    let st = AppState::build(cfg, redis, db);
    native::spawn_cache_invalidator(st.clone());
    let app = build_app(st);
    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], port)))
        .await
        .expect("bind");
    tracing::info!("arasteh-gateway listening on :{port}");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(async {
        let _ = tokio::signal::ctrl_c().await;
    })
    .await
    .expect("server");
}
