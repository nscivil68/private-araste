use reqwest::Client;
use std::{
    env,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    time::{Duration, Instant},
};
use tokio::task::JoinSet;

#[derive(Clone, Debug)]
struct Config {
    base_url: String,
    users: u64,
    concurrency: usize,
    duration: Duration,
    timeout: Duration,
    path: String,
}

#[derive(Default, Debug)]
struct Stats {
    total: u64,
    ok: u64,
    errors: u64,
    timeouts: u64,
    status_2xx: u64,
    status_4xx: u64,
    status_5xx: u64,
    latencies_us: Vec<u64>,
}

fn arg(name: &str, default: &str) -> String {
    let needle = format!("--{name}");
    let args: Vec<String> = env::args().collect();
    args.windows(2)
        .find(|pair| pair[0] == needle)
        .map(|pair| pair[1].clone())
        .unwrap_or_else(|| default.to_string())
}

fn parse_config() -> Config {
    let users = arg("users", "1000")
        .parse()
        .expect("--users must be an integer");
    let concurrency = arg("concurrency", "100")
        .parse()
        .expect("--concurrency must be an integer");
    assert!(users > 0, "--users must be positive");
    assert!(concurrency > 0, "--concurrency must be positive");
    assert!(
        concurrency <= 100_000,
        "refusing more than 100,000 active connections on one load generator"
    );
    Config {
        base_url: arg("base-url", "http://127.0.0.1:3000")
            .trim_end_matches('/')
            .to_string(),
        users,
        concurrency,
        duration: Duration::from_secs(
            arg("duration-secs", "30")
                .parse()
                .expect("--duration-secs must be an integer"),
        ),
        timeout: Duration::from_millis(
            arg("timeout-ms", "5000")
                .parse()
                .expect("--timeout-ms must be an integer"),
        ),
        path: arg("path", "/api/v1/home"),
    }
}

async fn run_user(client: &Client, cfg: &Config, user_id: u64, stats: &mut Stats) {
    let started = Instant::now();
    let result = client
        .get(format!("{}{}", cfg.base_url, cfg.path))
        .header("x-load-user", user_id.to_string())
        .header(
            "x-audience-view",
            if user_id % 2 == 0 { "female" } else { "male" },
        )
        .send()
        .await;
    let elapsed = started.elapsed().as_micros().min(u128::from(u64::MAX)) as u64;
    stats.total += 1;
    stats.latencies_us.push(elapsed);
    match result {
        Ok(response) => {
            let status = response.status();
            if status.is_success() {
                stats.ok += 1;
                stats.status_2xx += 1;
            } else if status.is_client_error() {
                stats.errors += 1;
                stats.status_4xx += 1;
            } else if status.is_server_error() {
                stats.errors += 1;
                stats.status_5xx += 1;
            } else {
                stats.errors += 1;
            }
        }
        Err(error) => {
            stats.errors += 1;
            if error.is_timeout() {
                stats.timeouts += 1;
            }
        }
    }
}

fn percentile(sorted: &[u64], p: f64) -> u64 {
    if sorted.is_empty() {
        return 0;
    }
    let index = ((sorted.len() - 1) as f64 * p).round() as usize;
    sorted[index]
}

#[tokio::main]
async fn main() {
    let cfg = parse_config();
    let client = Client::builder()
        .pool_max_idle_per_host(cfg.concurrency.min(4096))
        .pool_idle_timeout(Duration::from_secs(60))
        .timeout(cfg.timeout)
        .build()
        .expect("HTTP client initialization failed");
    let next_user = Arc::new(AtomicU64::new(0));
    let deadline = Instant::now() + cfg.duration;
    let test_started = Instant::now();
    let mut jobs = JoinSet::new();

    eprintln!(
        "target={} users={} concurrency={} duration={}s path={}",
        cfg.base_url,
        cfg.users,
        cfg.concurrency,
        cfg.duration.as_secs(),
        cfg.path
    );
    for _ in 0..cfg.concurrency {
        let client = client.clone();
        let cfg = cfg.clone();
        let next_user = next_user.clone();
        jobs.spawn(async move {
            let mut stats = Stats::default();
            loop {
                if Instant::now() >= deadline {
                    break;
                }
                let user_id = next_user.fetch_add(1, Ordering::Relaxed);
                if user_id >= cfg.users {
                    break;
                }
                run_user(&client, &cfg, user_id, &mut stats).await;
            }
            stats
        });
    }

    let mut all = Stats::default();
    while let Some(result) = jobs.join_next().await {
        match result {
            Ok(stats) => {
                all.total += stats.total;
                all.ok += stats.ok;
                all.errors += stats.errors;
                all.timeouts += stats.timeouts;
                all.status_2xx += stats.status_2xx;
                all.status_4xx += stats.status_4xx;
                all.status_5xx += stats.status_5xx;
                all.latencies_us.extend(stats.latencies_us);
            }
            Err(error) => {
                eprintln!("worker join error: {error}");
                all.errors += 1;
            }
        }
    }
    all.latencies_us.sort_unstable();
    let elapsed = test_started.elapsed().as_secs_f64().max(0.001);
    let launched = next_user.load(Ordering::Relaxed).min(cfg.users);
    let error_rate = if all.total == 0 {
        0.0
    } else {
        all.errors as f64 / all.total as f64 * 100.0
    };
    println!(
        "{{\"target\":\"{}\",\"requested_users\":{},\"launched\":{},\"concurrency\":{},\"requests\":{},\"ok\":{},\"errors\":{},\"timeouts\":{},\"error_rate_pct\":{:.3},\"rps\":{:.2},\"p50_ms\":{:.2},\"p95_ms\":{:.2},\"p99_ms\":{:.2},\"status_2xx\":{},\"status_4xx\":{},\"status_5xx\":{}}}",
        cfg.base_url,
        cfg.users,
        launched,
        cfg.concurrency,
        all.total,
        all.ok,
        all.errors,
        all.timeouts,
        error_rate,
        all.total as f64 / elapsed,
        percentile(&all.latencies_us, 0.50) as f64 / 1000.0,
        percentile(&all.latencies_us, 0.95) as f64 / 1000.0,
        percentile(&all.latencies_us, 0.99) as f64 / 1000.0,
        all.status_2xx,
        all.status_4xx,
        all.status_5xx
    );
    if all.total == 0 || all.errors > 0 {
        std::process::exit(2);
    }
}
