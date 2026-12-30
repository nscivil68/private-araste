# سناریوی تست یک‌میلیون اتصال TCP واقعی آراسته

## تصمیم فنی

این تست باید در staging مستقل اجرا شود. Sandbox فعلی برای یک‌میلیون socket پایدار، چند generator و تنظیمات kernel مناسب نیست. هیچ generator یا load balancer نباید به production، MySQL واقعی یا Redis واقعی متصل شود.

تست در دو سناریو اجرا می‌شود:

1. **اتصال باز و idle:** یک‌میلیون TCP connection باز می‌ماند و هر اتصال heartbeat کم‌حجم دارد. این مرحله ظرفیت socket، file descriptor، memory و connection tracking را اندازه می‌گیرد.
2. **اتصال فعال HTTP:** همان اتصال‌ها با الگوی واقعی درخواست به `/healthz` و مسیرهای read-only استفاده می‌شوند. این مرحله ظرفیت worker، load balancer، TLS و event loop را اندازه می‌گیرد.

نتیجهٔ مرحلهٔ اول به‌تنهایی ظرفیت کاربر فعال را نشان نمی‌دهد. نتیجهٔ مرحلهٔ دوم باید با RPS، latency و نرخ خطا گزارش شود.

## توپولوژی پیشنهادی

```text
Rust TCP/HTTP generators
  gen-01 ... gen-08
  هرکدام 125,000 connection هدف
          |
          | چند source IP برای جلوگیری از محدودیت ephemeral port
          v
Isolated L4/L7 load balancer
  TCP pass-through در تست اتصال
  HTTP keep-alive در تست فعال
          |
          v
Arasteh staging
  lb-01/02 یا یک VIP خصوصی
  app-01 ... app-04، هرکدام 4 worker
          |
          +--> MySQL staging مستقل
          +--> Redis staging مستقل
          +--> metrics/log collector
```

برای شروع، هشت generator پیشنهاد می‌شود. ظرفیت هر generator باید با یک تست جداگانه تا ۱۲۵٬۰۰۰ اتصال تأیید شود. اگر هر generator از نظر CPU، RSS یا file descriptor به سقف رسید، تعداد generatorها افزایش پیدا می‌کند.

برای یک مقصد و یک source IP، فضای port معمولاً حدود ۶۵٬۰۰۰ اتصال یکتا فراهم می‌کند. بنابراین برای یک‌میلیون اتصال باید source IPهای متعدد یا IPv6 استفاده شود. این محدودیت باید پیش از شروع ramp با یک تست ۵۰٬۰۰۰تایی اثبات شود.

## پیش‌شرط‌های staging

- کپی مستقل schema و fixtureهای آزمایشی MySQL
- Redis مستقل با namespace و credential جدا
- SMS و payment fake provider؛ هیچ پیامک یا پرداخت واقعی ارسال نشود
- دامنهٔ staging و TLS جدا از production
- چهار app replica قابل مشاهده و restartشدنی
- load balancer با connection limit و health check ثبت‌شده
- لاگ‌ها و metrics خارج از process اصلی ذخیره شوند
- cleanup خودکار fixtureها و snapshot قبل از شروع
- firewall طوری تنظیم شود که فقط generatorها به staging دسترسی داشته باشند
- دسترسی به endpointهای write برای generatorها بسته باشد، مگر در سناریوی جداگانهٔ write با fixture

## تنظیمات میزبان

مقادیر نهایی باید از ظرفیت واقعی ماشین به دست آیند. این اعداد نقطهٔ شروع هستند:

```bash
# روی هر generator، با توجه به limit سرویس و ظرفیت واقعی ماشین
ulimit -n 400000
sysctl -w net.ipv4.ip_local_port_range='1024 65535'
sysctl -w net.ipv4.tcp_tw_reuse=1
sysctl -w net.core.somaxconn=262144
sysctl -w net.ipv4.tcp_max_syn_backlog=262144

# روی load balancer و app hostها
sysctl -w net.core.netdev_max_backlog=250000
```

`tcp_tw_reuse` فقط برای staging و با بررسی نسخهٔ kernel فعال شود. تنظیمات kernel باید در ابتدای هر اجرا ثبت شوند. افزایش limit بدون افزایش RAM و ظرفیت شبکه، نتیجه را بهتر نمی‌کند.

برای هر process این موارد ثبت شود:

- `RLIMIT_NOFILE`
- تعداد file descriptor باز
- `ss -s` و تعداد `ESTAB`, `SYN-RECV`, `TIME-WAIT`
- تعداد socketهای process
- RSS، heap و تعداد thread
- packet drop، retransmit و NIC errors
- conntrack usage و سقف آن

## رفتار generator

برای مرحلهٔ TCP idle، generator باید با epoll یا io_uring کار کند و برای هر socket یک task سنگین نسازد. state حداقلی هر connection شامل fd، زمان آخرین heartbeat، state و شمارندهٔ خطا باشد.

برای مرحلهٔ HTTP فعال، generator باید این قابلیت‌ها را داشته باشد:

- اتصال TCP یا TLS قابل انتخاب
- HTTP/1.1 keep-alive با pool ثابت
- انتخاب تصادفی محدود از endpointهای read-only
- نرخ درخواست مستقل از تعداد connection
- timeout اتصال، TLS، header و body جداگانه
- شمارش status code، reset، refused، timeout و protocol error
- histogram محلی و خروجی JSONL
- shutdown مرحله‌ای و بستن graceful
- جلوگیری از retry بی‌نهایت

باینری فعلی `arasteh-loadtest` برای virtual user و درخواست‌های کوتاه مناسب است. generator مستقل `arasteh-tcpgen` برای socketهای raw TCP با event loop کم‌حافظه ساخته شده است. این generator نباید به APIهای write آراسته دست بزند.

ساخت و اجرای نمونه روی یک generator:

```bash
cargo build --manifest-path rust/Cargo.toml -p arasteh-tcpgen --release
ulimit -n 400000
./rust/target/release/arasteh-tcpgen \
  --target 10.20.0.10:443 \
  --connections 125000 \
  --ramp-per-sec 2000 \
  --hold-secs 1800 \
  --heartbeat-secs 30
```

`arasteh-tcpgen` برای listener خام TCP یا لایهٔ hold در staging است. برای HTTP/TLS فعال از generator درخواست‌محور استفاده شود، چون یک newline خام پاسخ HTTP معتبر تولید نمی‌کند. target باید IP staging باشد و قبل از اجرای ramp با health check و allowlist شبکه تأیید شود.

## مراحل اجرا

### مرحلهٔ صفر: صحت و baseline

- یک app replica، ۱۰۰۰ connection
- سپس ۱۰٬۰۰۰ connection
- endpoint: `/healthz`
- بررسی status، fd، RSS و connection count
- تست بستن و بازکردن مجدد connectionها

قبولی مرحلهٔ صفر یعنی هیچ leak، reset غیرمنتظره یا افزایش پیوستهٔ RSS وجود نداشته باشد.

### مرحلهٔ یک: ramp اتصال idle

ramp پیشنهادی:

| پله | اتصال تجمعی | زمان پایدارسازی | شرط توقف |
|---:|---:|---:|---|
| 1 | 10,000 | 5 دقیقه | error یا fd exhaustion |
| 2 | 50,000 | 5 دقیقه | افت health check |
| 3 | 100,000 | 10 دقیقه | RSS یا conntrack غیرعادی |
| 4 | 250,000 | 10 دقیقه | packet drop یا reset |
| 5 | 500,000 | 15 دقیقه | افزایش خطا یا memory pressure |
| 6 | 750,000 | 15 دقیقه | هر stop threshold |
| 7 | 1,000,000 | حداقل ۳۰ دقیقه | هر stop threshold |

در پایان هر پله، ۱۰٪ connectionها به‌صورت کنترل‌شده بسته و دوباره باز شوند. این کار رفتار churn را جدا از ظرفیت steady-state اندازه می‌گیرد.

### مرحلهٔ دو: HTTP فعال روی connectionهای پایدار

ابتدا با ۱۰٬۰۰۰، سپس ۱۰۰٬۰۰۰ و در پایان ۱٬۰۰۰٬۰۰۰ connection اجرا شود. تعداد connection زیاد است، اما RPS جداگانه کنترل می‌شود:

- ۱۰٬۰۰۰ connection با ۱٬۰۰۰ RPS
- ۱۰۰٬۰۰۰ connection با ۵٬۰۰۰ RPS
- ۱٬۰۰۰٬۰۰۰ connection با ۱۰٬۰۰۰ RPS
- در صورت سلامت، افزایش RPS تا نقطهٔ خطای ۰٫۱٪

هر مرحله حداقل ۳۰ دقیقه steady-state و سپس ۱۵ دقیقه churn داشته باشد. endpointهای پیشنهادی `/healthz`، `/api/v1/cities` و `/api/v1/categories` هستند. مسیر `/api/v1/home` باید در اجرای جداگانه سنجیده شود، چون payload و محاسبهٔ آن سنگین‌تر است.

## معیارهای پذیرش

### اتصال

- یک‌میلیون connection در وضعیت `ESTABLISHED` برای حداقل ۳۰ دقیقه
- خطای connection setup کمتر از `0.1%`
- reset غیرمنتظره کمتر از `0.1%`
- هیچ file descriptor exhaustion، conntrack exhaustion یا SYN backlog overflow
- RSS پس از steady-state روند افزایشی نداشته باشد
- health check در تمام پله‌ها 2xx بماند

### HTTP فعال

- error rate کمتر از `0.1%`
- timeout rate کمتر از `0.1%`
- هیچ 5xx ناشی از saturation
- p95 و p99 در سقف توافق‌شدهٔ محصول باقی بمانند
- queue و event-loop lag پس از ramp به baseline برگردند
- MySQL pool wait و Redis latency به سقف تعیین‌شده نرسند

### پایداری و بازیابی

- خاموشی graceful یک app replica باعث از دست رفتن کل اتصال‌ها نشود
- load balancer اتصال‌های جدید را به replicaهای سالم منتقل کند
- بازگشت replica ظرف زمان توافق‌شده انجام شود
- قطع و وصل یک generator باعث اختلال در staging نشود
- بعد از پایان تست، هیچ fixture یا job باقی‌مانده در MySQL/Redis نماند

## توقف اضطراری

تست فوراً متوقف شود اگر یکی از این موارد رخ دهد:

- error rate بیشتر از `1%` برای ۶۰ ثانیه
- 5xx بیشتر از `0.5%`
- OOM، exit code `137` یا restart خودکار هر app node
- RSS هر node به ۸۰٪ limit برسد
- file descriptor مصرف‌شده به ۸۵٪ limit برسد
- packet drop یا retransmit به‌صورت پایدار افزایش یابد
- MySQL یا Redis از دسترس خارج شود
- latency health check از ۲ ثانیه بیشتر شود
- هر نشانه‌ای از دسترسی به production یا تغییر دادهٔ واقعی دیده شود

در حالت توقف، ابتدا ramp متوقف شود، سپس connectionها با نرخ محدود بسته شوند. kill همزمان یک‌میلیون socket انجام نشود.

## گزارش خروجی

گزارش هر اجرا باید شامل این موارد باشد:

- commit برنامه و image digest
- topology و تعداد workerها
- مشخصات generatorها، source IPها و NIC
- limitهای kernel و file descriptor
- تعداد connection در هر پله
- setup rate و churn rate
- error، reset، timeout و refused
- RPS، p50، p95، p99 و max latency
- CPU، RSS، heap، event-loop lag و open fd برای هر app replica
- LB active connections، queue، handshake و backend errors
- MySQL pool wait، slow query و error count
- Redis connected clients، latency، evictions و errors
- زمان شروع، steady-state، پایان و علت توقف

## ترتیب اجرای امن

1. staging و credentialهای مستقل آماده شود.
2. `/healthz` و isolation شبکه بررسی شود.
3. generator واحد تا ۵۰٬۰۰۰ connection آزمایش شود.
4. ramp مرحلهٔ idle تا ۱٬۰۰۰٬۰۰۰ اجرا شود.
5. churn و restart یک replica آزمایش شود.
6. HTTP فعال با RPS محدود اجرا شود.
7. مسیرهای read-only سنگین‌تر جداگانه آزمایش شوند.
8. تنها پس از قبولی این مراحل، سناریوی write با fixture، idempotency و cleanup مستقل طراحی شود.

## نتیجه‌ای که نباید ادعا شود

قبولی یک‌میلیون TCP connection idle فقط ظرفیت نگهداری اتصال را اثبات می‌کند. برای ادعای «یک‌میلیون کاربر همزمان»، باید هم‌زمان نرخ درخواست، الگوی استفاده، session، cache، DB، Redis، TLS و رفتار load balancer نیز در گزارش آمده باشد.
