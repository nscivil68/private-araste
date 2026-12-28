use crate::{config::Config, limiter::Limiter, metrics::Metrics};
use arasteh_core::token::AccessVerifier;
use moka::future::Cache;
use redis::aio::ConnectionManager;
use sqlx::MySqlPool;
use std::sync::Arc;
use tokio::sync::Semaphore;

#[derive(Clone)]
pub struct AppState {
    pub cfg: Arc<Config>,
    pub http: reqwest::Client,
    pub limiter: Arc<Limiter>,
    pub redis: Option<ConnectionManager>,
    pub db: Option<MySqlPool>,
    pub verifier: Option<AccessVerifier>,
    pub metrics: Arc<Metrics>,
    pub in_flight: Arc<Semaphore>,
    /// natively served, rarely-changing lists (cities, categories), invalidated by the Redis change feed
    pub cache: Cache<String, Arc<serde_json::Value>>,
}

impl AppState {
    pub fn build(cfg: Config, redis: Option<ConnectionManager>, db: Option<MySqlPool>) -> Self {
        let limiter = match &redis {
            Some(c) => Limiter::Redis(c.clone()),
            None => Limiter::memory(),
        };
        let http = reqwest::Client::builder()
            .pool_max_idle_per_host(512)
            .pool_idle_timeout(std::time::Duration::from_secs(60))
            .connect_timeout(std::time::Duration::from_secs(2))
            .tcp_nodelay(true)
            .redirect(reqwest::redirect::Policy::none())
            .no_proxy()
            .build()
            .expect("http client");
        Self {
            verifier: cfg.session_secret.as_deref().map(AccessVerifier::new),
            in_flight: Arc::new(Semaphore::new(cfg.max_in_flight)),
            cfg: Arc::new(cfg),
            http,
            limiter: Arc::new(limiter),
            redis,
            db,
            metrics: Arc::new(Metrics::default()),
            cache: Cache::builder()
                .max_capacity(256)
                .time_to_live(std::time::Duration::from_secs(60))
                .build(),
        }
    }
}
