use mio::{Events, Interest, Poll, Token, net::TcpStream};
use serde::Serialize;
use std::{
    collections::HashMap,
    env,
    io::{self, Read, Write},
    net::SocketAddr,
    time::{Duration, Instant},
};

#[derive(Debug, Clone)]
struct Config {
    target: SocketAddr,
    connections: usize,
    ramp_per_sec: usize,
    hold: Duration,
    heartbeat: Duration,
}

#[derive(Default, Serialize)]
struct Stats {
    requested: usize,
    launched: usize,
    established: usize,
    closed: usize,
    connect_errors: usize,
    read_errors: usize,
    write_errors: usize,
    heartbeats: usize,
}

struct Conn {
    stream: TcpStream,
    established: bool,
    next_heartbeat: Instant,
}

fn arg(name: &str, default: &str) -> String {
    let needle = format!("--{name}");
    let args: Vec<String> = env::args().collect();
    args.windows(2)
        .find(|pair| pair[0] == needle)
        .map(|pair| pair[1].clone())
        .unwrap_or_else(|| default.to_string())
}

fn config() -> Config {
    let target: SocketAddr = arg("target", "127.0.0.1:3000")
        .parse()
        .expect("--target must be an IP:port address; resolve DNS before starting the generator");
    let connections = arg("connections", "1000")
        .parse()
        .expect("--connections must be an integer");
    let ramp_per_sec = arg("ramp-per-sec", "1000")
        .parse()
        .expect("--ramp-per-sec must be an integer");
    let hold_secs = arg("hold-secs", "60")
        .parse()
        .expect("--hold-secs must be an integer");
    let heartbeat_secs = arg("heartbeat-secs", "30")
        .parse()
        .expect("--heartbeat-secs must be an integer");
    assert!(connections > 0, "--connections must be positive");
    assert!(ramp_per_sec > 0, "--ramp-per-sec must be positive");
    assert!(heartbeat_secs > 0, "--heartbeat-secs must be positive");
    Config {
        target,
        connections,
        ramp_per_sec,
        hold: Duration::from_secs(hold_secs),
        heartbeat: Duration::from_secs(heartbeat_secs),
    }
}

fn register(poll: &Poll, token: Token, stream: &mut TcpStream) -> io::Result<()> {
    poll.registry()
        .register(stream, token, Interest::WRITABLE | Interest::READABLE)
}

fn main() -> io::Result<()> {
    if env::args().any(|a| a == "--help" || a == "-h") {
        println!(
            "arasteh-tcpgen --target IP:PORT --connections N --ramp-per-sec N --hold-secs N --heartbeat-secs N"
        );
        println!(
            "Opens real non-blocking TCP sockets, keeps them established, and sends a small heartbeat."
        );
        println!("This is a raw TCP tool; use it only against an isolated staging listener.");
        return Ok(());
    }

    let cfg = config();
    let mut poll = Poll::new()?;
    let mut events = Events::with_capacity(16_384);
    let mut conns: HashMap<Token, Conn> = HashMap::new();
    let mut stats = Stats {
        requested: cfg.connections,
        ..Stats::default()
    };
    let started = Instant::now();
    let deadline = started + cfg.hold;
    let mut next_token = 1usize;
    let mut last_ramp = started;
    let mut ramp_credit = 0f64;
    let heartbeat = vec![b'\n'];

    eprintln!(
        "target={} connections={} ramp_per_sec={} hold_secs={} heartbeat_secs={}",
        cfg.target,
        cfg.connections,
        cfg.ramp_per_sec,
        cfg.hold.as_secs(),
        cfg.heartbeat.as_secs()
    );

    while Instant::now() < deadline || !conns.is_empty() {
        let now = Instant::now();
        if now < deadline && stats.launched < cfg.connections {
            let elapsed = now.duration_since(last_ramp).as_secs_f64();
            ramp_credit += elapsed * cfg.ramp_per_sec as f64;
            last_ramp = now;
            let to_launch = ramp_credit.floor() as usize;
            let remaining = cfg.connections - stats.launched;
            for _ in 0..to_launch.min(remaining) {
                let token = Token(next_token);
                next_token += 1;
                match TcpStream::connect(cfg.target) {
                    Ok(mut stream) => {
                        if register(&poll, token, &mut stream).is_ok() {
                            conns.insert(
                                token,
                                Conn {
                                    stream,
                                    established: false,
                                    next_heartbeat: now + cfg.heartbeat,
                                },
                            );
                            stats.launched += 1;
                        } else {
                            stats.connect_errors += 1;
                        }
                    }
                    Err(_) => stats.connect_errors += 1,
                }
            }
            ramp_credit -= to_launch.min(remaining) as f64;
        }

        poll.poll(&mut events, Some(Duration::from_millis(100)))?;
        for event in events.iter() {
            let token = event.token();
            let Some(conn) = conns.get_mut(&token) else {
                continue;
            };
            if !conn.established && event.is_writable() {
                if conn.stream.take_error()?.is_some() {
                    stats.connect_errors += 1;
                    poll.registry().deregister(&mut conn.stream)?;
                    conns.remove(&token);
                    continue;
                }
                conn.established = true;
                conn.next_heartbeat = Instant::now() + cfg.heartbeat;
                stats.established += 1;
            }
            if event.is_readable() {
                let mut buf = [0u8; 256];
                loop {
                    match conn.stream.read(&mut buf) {
                        Ok(0) => {
                            stats.closed += 1;
                            poll.registry().deregister(&mut conn.stream)?;
                            conns.remove(&token);
                            break;
                        }
                        Ok(_) => {}
                        Err(e) if e.kind() == io::ErrorKind::WouldBlock => break,
                        Err(_) => {
                            stats.read_errors += 1;
                            poll.registry().deregister(&mut conn.stream)?;
                            conns.remove(&token);
                            break;
                        }
                    }
                }
            }
        }

        let now = Instant::now();
        for conn in conns
            .values_mut()
            .filter(|c| c.established && c.next_heartbeat <= now)
        {
            match conn.stream.write(&heartbeat) {
                Ok(_) => {
                    stats.heartbeats += 1;
                    conn.next_heartbeat = now + cfg.heartbeat;
                }
                Err(e) if e.kind() == io::ErrorKind::WouldBlock => {}
                Err(_) => stats.write_errors += 1,
            }
        }

        if stats.launched == cfg.connections && now >= deadline {
            // Drain established sockets after the requested hold period.
            for (_, mut conn) in conns.drain() {
                let _ = poll.registry().deregister(&mut conn.stream);
                stats.closed += 1;
            }
        }
    }

    println!(
        "{}",
        serde_json::to_string(&stats).expect("stats serialize")
    );
    Ok(())
}
