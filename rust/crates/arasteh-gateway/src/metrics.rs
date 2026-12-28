use std::sync::atomic::{AtomicU64, Ordering::Relaxed};

#[derive(Default)]
pub struct Metrics {
    pub requests: AtomicU64,
    pub s2xx: AtomicU64,
    pub s3xx: AtomicU64,
    pub s4xx: AtomicU64,
    pub s5xx: AtomicU64,
    pub rate_limited: AtomicU64,
    pub shed: AtomicU64,
    pub proxy_errors: AtomicU64,
    pub native_hits: AtomicU64,
    pub cache_hits: AtomicU64,
    pub in_flight: AtomicU64,
    pub latency_us_sum: AtomicU64,
}

impl Metrics {
    pub fn observe(&self, status: u16, micros: u64) {
        self.requests.fetch_add(1, Relaxed);
        self.latency_us_sum.fetch_add(micros, Relaxed);
        match status {
            200..=299 => &self.s2xx,
            300..=399 => &self.s3xx,
            400..=499 => &self.s4xx,
            _ => &self.s5xx,
        }
        .fetch_add(1, Relaxed);
    }

    /// Prometheus text exposition format.
    pub fn render(&self) -> String {
        let g = |a: &AtomicU64| a.load(Relaxed);
        let mut o = String::new();
        let mut m = |name: &str, help: &str, kind: &str, labels: &str, v: u64| {
            o.push_str(&format!(
                "# HELP {name} {help}\n# TYPE {name} {kind}\n{name}{labels} {v}\n"
            ));
        };
        m(
            "arasteh_gateway_requests_total",
            "Requests handled",
            "counter",
            "",
            g(&self.requests),
        );
        for (c, a) in [
            ("2xx", &self.s2xx),
            ("3xx", &self.s3xx),
            ("4xx", &self.s4xx),
            ("5xx", &self.s5xx),
        ] {
            m(
                "arasteh_gateway_responses_total",
                "Responses by class",
                "counter",
                &format!("{{class=\"{c}\"}}"),
                g(a),
            );
        }
        m(
            "arasteh_gateway_rate_limited_total",
            "Requests rejected by rate limiting",
            "counter",
            "",
            g(&self.rate_limited),
        );
        m(
            "arasteh_gateway_shed_total",
            "Requests shed under overload",
            "counter",
            "",
            g(&self.shed),
        );
        m(
            "arasteh_gateway_proxy_errors_total",
            "Upstream failures",
            "counter",
            "",
            g(&self.proxy_errors),
        );
        m(
            "arasteh_gateway_native_hits_total",
            "Requests answered natively by Rust",
            "counter",
            "",
            g(&self.native_hits),
        );
        m(
            "arasteh_gateway_cache_hits_total",
            "Native cache hits",
            "counter",
            "",
            g(&self.cache_hits),
        );
        m(
            "arasteh_gateway_in_flight",
            "Requests in flight",
            "gauge",
            "",
            g(&self.in_flight),
        );
        m(
            "arasteh_gateway_latency_microseconds_sum",
            "Sum of request latency",
            "counter",
            "",
            g(&self.latency_us_sum),
        );
        o
    }
}
