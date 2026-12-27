# 03 — پایگاه داده (PostgreSQL 16 + PostGIS)

**قواعد:** هر ماژول یک schema؛ بدون FK بین schemaها؛ شناسه‌ها `uuid` (v7 در صورت امکان)؛ زمان‌ها `timestamptz` (UTC)؛ پول `bigint` تومان؛ حذف نرم (`deleted_at`) برای موجودیت‌های کاربری؛ مهاجرت‌ها در `db/migrations/NNNN_name.sql` (قابل برگشت). ایندکس هر FK/فیلتر پرکاربرد الزامی است. داده‌های حساس: ستون `*_enc` (AES-256-GCM در لایه اپ) + `*_hash` (HMAC برای جستجو).

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;      -- لازم برای EXCLUDE با uuid
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE SCHEMA identity; CREATE SCHEMA catalog; CREATE SCHEMA provider; CREATE SCHEMA booking;
CREATE SCHEMA market; CREATE SCHEMA billing; CREATE SCHEMA engage; CREATE SCHEMA notify;
CREATE SCHEMA media; CREATE SCHEMA ads; CREATE SCHEMA cms; CREATE SCHEMA platform;

-- ================= platform =================
CREATE TABLE platform.cities (id serial PRIMARY KEY, name text NOT NULL, province text, center geography(Point,4326), is_active boolean DEFAULT true);
CREATE TABLE platform.settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_by uuid, updated_at timestamptz DEFAULT now());
-- مثال: promo_end_date, booking_pending_ttl_hours, contact_view_daily_limit, banned_ad_terms
CREATE TABLE platform.audit_logs (
  id bigserial PRIMARY KEY, actor_id uuid, actor_role text, action text NOT NULL, target_type text, target_id text,
  meta jsonb DEFAULT '{}', ip inet, request_id text, created_at timestamptz DEFAULT now());
CREATE INDEX ON platform.audit_logs (actor_id, created_at DESC); CREATE INDEX ON platform.audit_logs (target_type, target_id);
CREATE TABLE platform.outbox (id bigserial PRIMARY KEY, topic text NOT NULL, payload jsonb NOT NULL, created_at timestamptz DEFAULT now(), processed_at timestamptz);

-- ================= identity =================
CREATE TABLE identity.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mobile varchar(15) UNIQUE NOT NULL,
  first_name text, last_name text, avatar_media_id uuid,
  gender text CHECK (gender IN ('female','male')),          -- از احراز هویت؛ تغییر فقط با ادمین
  birth_year smallint, city_id int,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked','deleted')),
  profile_verified boolean NOT NULL DEFAULT false,          -- برای قانون نمایش شماره
  last_login_at timestamptz, created_at timestamptz DEFAULT now(), deleted_at timestamptz);
CREATE TABLE identity.user_roles (user_id uuid REFERENCES identity.users(id), role text CHECK (role IN
  ('customer','provider_owner','provider_staff','seller','admin','support','finance','content_editor')), PRIMARY KEY(user_id, role));
CREATE TABLE identity.otp_codes (id bigserial PRIMARY KEY, mobile varchar(15) NOT NULL, code_hash text NOT NULL,
  expires_at timestamptz NOT NULL, attempts int DEFAULT 0, used_at timestamptz, ip inet, device_id text, created_at timestamptz DEFAULT now());
CREATE INDEX ON identity.otp_codes (mobile, created_at DESC);
CREATE TABLE identity.sessions (id uuid PRIMARY KEY, user_id uuid REFERENCES identity.users(id), refresh_hash text NOT NULL,
  family_id uuid NOT NULL, ua text, ip inet, expires_at timestamptz NOT NULL, revoked_at timestamptz, rotated_from uuid, created_at timestamptz DEFAULT now());
CREATE INDEX ON identity.sessions (user_id); CREATE INDEX ON identity.sessions (family_id);
CREATE TABLE identity.verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES identity.users(id),
  subject_type text NOT NULL CHECK (subject_type IN ('provider','seller','customer')), subject_id uuid NOT NULL,
  legal_type text CHECK (legal_type IN ('natural','legal')),
  national_code_enc bytea, national_code_hash text, license_no_enc bytea, medical_council_no text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected','suspended')),
  reject_reason text, reviewed_by uuid, reviewed_at timestamptz, submitted_at timestamptz, created_at timestamptz DEFAULT now());
CREATE INDEX ON identity.verifications (status, submitted_at);
CREATE TABLE identity.verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verification_id uuid REFERENCES identity.verifications(id) ON DELETE CASCADE,
  doc_type text NOT NULL CHECK (doc_type IN ('national_card','selfie','license','medical_council_card','business_permit','gazette','iban_proof','degree')),
  private_key text NOT NULL, mime text, size_bytes int, av_status text DEFAULT 'pending' CHECK (av_status IN ('pending','clean','infected')), created_at timestamptz DEFAULT now());
CREATE TABLE identity.api_clients (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid, name text NOT NULL,
  key_prefix text NOT NULL, key_hash text NOT NULL, scopes text[] NOT NULL, rate_limit_per_min int DEFAULT 60, is_active boolean DEFAULT true,
  last_used_at timestamptz, created_at timestamptz DEFAULT now());

-- ================= catalog =================
CREATE TABLE catalog.service_types (
  id serial PRIMARY KEY, parent_id int REFERENCES catalog.service_types(id), kind text NOT NULL DEFAULT 'service' CHECK (kind IN ('service','product')),
  name text NOT NULL, slug text UNIQUE NOT NULL, icon text, color text,
  risk_tier smallint NOT NULL DEFAULT 1 CHECK (risk_tier IN (1,2,3)),
  audience text NOT NULL DEFAULT 'both' CHECK (audience IN ('women','men','both')),
  required_documents text[] NOT NULL DEFAULT '{national_card,selfie}',
  ad_rules jsonb NOT NULL DEFAULT '{}',        -- {"forbid_before_after":true,"forbid_promo_terms":true}
  supports_packages boolean DEFAULT false, requires_intake_form boolean DEFAULT false, is_restricted boolean DEFAULT false,
  is_active boolean DEFAULT true, sort int DEFAULT 0);

-- ================= media =================
CREATE TABLE media.assets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid NOT NULL,
  kind text CHECK (kind IN ('image','video')), bucket text NOT NULL DEFAULT 'public', object_key text NOT NULL,
  mime text, width int, height int, duration_s int, size_bytes bigint, poster_key text, hls_key text,
  status text DEFAULT 'processing' CHECK (status IN ('processing','ready','rejected')), av_status text DEFAULT 'pending', created_at timestamptz DEFAULT now());

-- ================= provider =================
CREATE TABLE provider.providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('individual','salon','clinic')), display_name text NOT NULL, slug text UNIQUE NOT NULL,
  bio text, avatar_media_id uuid, cover_media_id uuid, phone text, years_experience smallint,
  license_no text, medical_council_no text, city_id int REFERENCES platform.cities(id), neighborhood text, address text,
  location geography(Point,4326) NOT NULL, location_public_fuzz_m int DEFAULT 0,   -- برای ارائه‌دهنده سیار: مختصات تقریبی نمایش
  contact_visibility text NOT NULL DEFAULT 'hidden' CHECK (contact_visibility IN ('hidden','verified','all')),
  verification_status text NOT NULL DEFAULT 'draft', is_public boolean NOT NULL DEFAULT false,
  max_risk_tier smallint DEFAULT 1,
  cancel_policy_hours int DEFAULT 4, auto_confirm boolean DEFAULT false,
  rating_avg numeric(3,2) DEFAULT 0, rating_count int DEFAULT 0, created_at timestamptz DEFAULT now(), deleted_at timestamptz);
CREATE INDEX ON provider.providers USING gist(location); CREATE INDEX ON provider.providers (city_id, is_public);
CREATE TABLE provider.links (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid REFERENCES provider.providers(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('whatsapp','bale','instagram','website')), value text NOT NULL, is_active boolean DEFAULT true,
  UNIQUE(provider_id, kind));
CREATE TABLE provider.social_posts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid REFERENCES provider.providers(id) ON DELETE CASCADE,
  kind text CHECK (kind IN ('post','reel')), url text NOT NULL, thumb_media_id uuid, caption text, sort int DEFAULT 0);
CREATE TABLE provider.staff (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid REFERENCES provider.providers(id) ON DELETE CASCADE,
  user_id uuid, name text NOT NULL, title text, avatar_media_id uuid, license_no text, gender text CHECK (gender IN ('female','male')), is_active boolean DEFAULT true);
CREATE TABLE provider.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid NOT NULL REFERENCES provider.providers(id) ON DELETE CASCADE,
  service_type_id int NOT NULL, title text NOT NULL, description text,
  audience text NOT NULL DEFAULT 'both' CHECK (audience IN ('women','men','both')),
  delivery_mode text NOT NULL DEFAULT 'in_place' CHECK (delivery_mode IN ('in_place','at_customer','both')),
  price_min bigint, price_max bigint, duration_min int NOT NULL CHECK (duration_min > 0),
  is_active boolean DEFAULT true, sort int DEFAULT 0, created_at timestamptz DEFAULT now());
CREATE INDEX ON provider.services (provider_id, audience, is_active); CREATE INDEX ON provider.services (service_type_id);
CREATE TABLE provider.staff_services (staff_id uuid REFERENCES provider.staff(id) ON DELETE CASCADE, service_id uuid REFERENCES provider.services(id) ON DELETE CASCADE, PRIMARY KEY(staff_id, service_id));
CREATE TABLE provider.service_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid NOT NULL REFERENCES provider.providers(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('radius','polygon')), center geography(Point,4326), radius_m int CHECK (radius_m BETWEEN 500 AND 50000),
  area geography(Polygon,4326) NOT NULL,                 -- radius نیز به چندضلعی (ST_Buffer) تبدیل و ذخیره می‌شود
  travel_fee_rule jsonb DEFAULT '{"free_km":3,"per_km":20000}', min_order bigint DEFAULT 0, is_active boolean DEFAULT true);
CREATE INDEX ON provider.service_areas USING gist(area);
CREATE TABLE provider.portfolio_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid REFERENCES provider.providers(id) ON DELETE CASCADE,
  service_id uuid, title text, media_id uuid, before_media_id uuid, after_media_id uuid, client_consent boolean DEFAULT false,
  sort int DEFAULT 0, is_hidden_by_policy boolean DEFAULT false, created_at timestamptz DEFAULT now());
CREATE TABLE provider.working_hours (id serial PRIMARY KEY, provider_id uuid, staff_id uuid, weekday smallint CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL, end_time time NOT NULL, CHECK (end_time > start_time));   -- 0 = شنبه
CREATE TABLE provider.time_off (id serial PRIMARY KEY, provider_id uuid, staff_id uuid, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, reason text);
CREATE TABLE provider.contact_views (id bigserial PRIMARY KEY, provider_id uuid NOT NULL, viewer_user_id uuid NOT NULL, created_at timestamptz DEFAULT now());
CREATE INDEX ON provider.contact_views (viewer_user_id, created_at DESC); CREATE INDEX ON provider.contact_views (provider_id, created_at DESC);

-- ================= booking =================
CREATE TABLE booking.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, provider_id uuid NOT NULL, staff_id uuid, service_id uuid NOT NULL,
  package_id uuid, location_type text NOT NULL DEFAULT 'provider' CHECK (location_type IN ('provider','customer')),
  customer_address text, customer_location geography(Point,4326), travel_fee bigint DEFAULT 0,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','rejected','cancelled','expired','completed','no_show')),
  price_snapshot bigint, note text, cancelled_by text CHECK (cancelled_by IN ('customer','provider','system')), cancel_reason text,
  idempotency_key text, source_campaign_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  UNIQUE (customer_id, idempotency_key),
  EXCLUDE USING gist (staff_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('pending','confirmed') AND staff_id IS NOT NULL));
CREATE INDEX ON booking.bookings (provider_id, starts_at); CREATE INDEX ON booking.bookings (customer_id, starts_at DESC); CREATE INDEX ON booking.bookings (status, created_at);
CREATE TABLE booking.packages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider_id uuid NOT NULL, service_id uuid NOT NULL, title text NOT NULL,
  sessions_count smallint NOT NULL CHECK (sessions_count BETWEEN 2 AND 60), interval_days smallint, total_price bigint, is_active boolean DEFAULT true);
CREATE TABLE booking.package_enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), package_id uuid NOT NULL, customer_id uuid NOT NULL,
  sessions_done smallint DEFAULT 0, status text DEFAULT 'active' CHECK (status IN ('active','completed','cancelled')), created_at timestamptz DEFAULT now());
CREATE TABLE booking.intake_forms (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, provider_id uuid NOT NULL,
  service_type_id int, answers_enc bytea NOT NULL, consent_at timestamptz NOT NULL, consent_text_version text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE booking.measurements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), enrollment_id uuid, customer_id uuid NOT NULL, provider_id uuid NOT NULL,
  taken_at date NOT NULL, data_enc bytea NOT NULL);       -- وزن، دور کمر...؛ خصوصی بین مشتری و ارائه‌دهنده

-- ================= market =================
CREATE TABLE market.sellers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid NOT NULL, shop_name text NOT NULL, slug text UNIQUE NOT NULL,
  logo_media_id uuid, bio text, phone text, contact_visibility text DEFAULT 'hidden' CHECK (contact_visibility IN ('hidden','verified','all')),
  city_id int, address text, location geography(Point,4326), verification_status text DEFAULT 'draft', is_public boolean DEFAULT false, created_at timestamptz DEFAULT now());
CREATE TABLE market.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES market.sellers(id) ON DELETE CASCADE,
  service_type_id int NOT NULL, title text NOT NULL, description text, brand text, price bigint, is_available boolean DEFAULT true,
  status text DEFAULT 'draft' CHECK (status IN ('draft','pending_review','published','rejected','hidden')), reject_reason text,
  attributes jsonb DEFAULT '{}', created_at timestamptz DEFAULT now());
CREATE INDEX ON market.products (seller_id, status); CREATE INDEX ON market.products USING gin (title gin_trgm_ops);
CREATE TABLE market.product_media (product_id uuid REFERENCES market.products(id) ON DELETE CASCADE, media_id uuid, sort int, PRIMARY KEY(product_id, media_id));
CREATE TABLE market.inquiries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL, customer_id uuid NOT NULL, message text, status text DEFAULT 'new', created_at timestamptz DEFAULT now());

-- ================= billing =================
CREATE TABLE billing.plans (id serial PRIMARY KEY, code text UNIQUE NOT NULL, audience text CHECK (audience IN ('provider','seller')), name text NOT NULL,
  price_monthly bigint NOT NULL DEFAULT 0, limits jsonb NOT NULL DEFAULT '{}', is_active boolean DEFAULT true);
CREATE TABLE billing.subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text CHECK (subject_type IN ('provider','seller')), subject_id uuid NOT NULL,
  plan_id int REFERENCES billing.plans(id), status text CHECK (status IN ('trial','active','expired','cancelled')), starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, is_promo boolean DEFAULT false);
CREATE INDEX ON billing.subscriptions (subject_id, status);
CREATE TABLE billing.payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purpose text CHECK (purpose IN ('subscription','ad_invoice')), ref_id uuid NOT NULL,
  amount bigint NOT NULL, gateway text, authority text, gateway_ref text, status text CHECK (status IN ('init','paid','failed','refunded')), created_at timestamptz DEFAULT now(), UNIQUE(gateway, authority));

-- ================= engage =================
CREATE TABLE engage.reviews (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid UNIQUE NOT NULL, customer_id uuid NOT NULL, provider_id uuid NOT NULL,
  rating smallint CHECK (rating BETWEEN 1 AND 5), comment text, reply text, reply_at timestamptz, status text DEFAULT 'published' CHECK (status IN ('published','hidden','reported')), created_at timestamptz DEFAULT now());
CREATE INDEX ON engage.reviews (provider_id, created_at DESC);
CREATE TABLE engage.favorites (user_id uuid, target_type text CHECK (target_type IN ('provider','product')), target_id uuid, created_at timestamptz DEFAULT now(), PRIMARY KEY(user_id, target_type, target_id));
CREATE TABLE engage.reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_id uuid, target_type text, target_id uuid, reason text NOT NULL, status text DEFAULT 'open', handled_by uuid, created_at timestamptz DEFAULT now());

-- ================= notify =================
CREATE TABLE notify.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, type text NOT NULL, title text NOT NULL, body text,
  data jsonb DEFAULT '{}', read_at timestamptz, created_at timestamptz DEFAULT now());
CREATE INDEX ON notify.notifications (user_id, created_at DESC);
CREATE TABLE notify.push_subscriptions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, provider text CHECK (provider IN ('webpush','najva','fcm')),
  endpoint text NOT NULL, keys jsonb, ua text, created_at timestamptz DEFAULT now(), UNIQUE(endpoint));
CREATE TABLE notify.preferences (user_id uuid, type text, push boolean DEFAULT true, sms boolean DEFAULT true, PRIMARY KEY(user_id, type));
CREATE TABLE notify.deliveries (id bigserial PRIMARY KEY, notification_id uuid, channel text, status text, provider_ref text, error text, created_at timestamptz DEFAULT now());

-- ================= ads =================
CREATE TABLE ads.placements (id serial PRIMARY KEY, code text UNIQUE NOT NULL, name text NOT NULL,
  pricing_model text NOT NULL CHECK (pricing_model IN ('flat_week','flat_day','cpc','cpm')), unit_price bigint NOT NULL, slots int NOT NULL DEFAULT 1,
  config jsonb DEFAULT '{}', is_active boolean DEFAULT true);
CREATE TABLE ads.campaigns (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), advertiser_provider_id uuid, advertiser_seller_id uuid,
  placement_id int NOT NULL REFERENCES ads.placements(id), title text NOT NULL, subtitle text, badge text, theme jsonb, emoji text,
  creative_media_id uuid, cta_url text, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, CHECK (ends_at > starts_at),
  targeting jsonb DEFAULT '{}',                       -- {"city_ids":[1],"service_type_ids":[3],"audience":"women"}
  budget bigint, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending','approved','active','paused','rejected','finished')),
  reject_reason text, compliance_flags text[] DEFAULT '{}', reviewed_by uuid, created_by uuid, created_at timestamptz DEFAULT now());
CREATE INDEX ON ads.campaigns (status, starts_at, ends_at); CREATE INDEX ON ads.campaigns (placement_id, status);
CREATE TABLE ads.slot_bookings (id bigserial PRIMARY KEY, placement_id int NOT NULL, campaign_id uuid NOT NULL REFERENCES ads.campaigns(id) ON DELETE CASCADE,
  week_start date NOT NULL, slot_no smallint NOT NULL, UNIQUE (placement_id, week_start, slot_no));
CREATE TABLE ads.invoices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), campaign_id uuid NOT NULL, amount bigint NOT NULL, status text DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid','void')),
  payment_id uuid, issued_at timestamptz DEFAULT now(), paid_at timestamptz);
CREATE TABLE ads.events (id bigserial PRIMARY KEY, campaign_id uuid NOT NULL, kind text NOT NULL CHECK (kind IN ('impression','click')), user_id uuid, session_id text, at timestamptz DEFAULT now());
CREATE INDEX ON ads.events (user_id, kind, at DESC); CREATE INDEX ON ads.events (campaign_id, at);
CREATE TABLE ads.daily_stats (campaign_id uuid, day date, impressions int DEFAULT 0, clicks int DEFAULT 0, profile_views int DEFAULT 0, booking_starts int DEFAULT 0, bookings int DEFAULT 0, PRIMARY KEY(campaign_id, day));

-- ================= cms =================
CREATE TABLE cms.pages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug text UNIQUE NOT NULL, title text NOT NULL, kind text DEFAULT 'page' CHECK (kind IN ('home','landing','page')),
  published_version_id uuid, seo jsonb DEFAULT '{}', updated_by uuid, updated_at timestamptz DEFAULT now());
CREATE TABLE cms.page_versions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), page_id uuid NOT NULL REFERENCES cms.pages(id) ON DELETE CASCADE, version int NOT NULL,
  data jsonb NOT NULL, status text DEFAULT 'draft' CHECK (status IN ('draft','published','archived')), publish_at timestamptz, created_by uuid, created_at timestamptz DEFAULT now(), UNIQUE(page_id, version));
CREATE TABLE cms.global_settings (key text PRIMARY KEY, value jsonb NOT NULL);   -- theme (رنگ/فونت)، لوگو، منوها
```

## قواعد پرس‌وجو (الزامی)
```sql
-- فیلتر مخاطب (viewer_gender: 'female' | 'male' | NULL)
-- مرد: audience IN ('men','both')   زن: بدون فیلتر    NULL: درخواست نتیجه رد می‌شود (باید جنسیت انتخاب شود)
-- نزدیک من
SELECT p.id, ST_Distance(p.location, :pt) AS d FROM provider.providers p
WHERE p.is_public AND ST_DWithin(p.location, :pt, :radius_m) ORDER BY d LIMIT :n;
-- می‌آیند به محل من
SELECT p.id FROM provider.providers p JOIN provider.service_areas a ON a.provider_id=p.id
WHERE p.is_public AND a.is_active AND ST_Covers(a.area, :pt);
-- ایجاد ناحیه شعاعی
-- area = ST_Buffer(center, radius_m)::geography  (ST_Buffer روی geography؛ برای ۶۴ ضلعی از quad_segs=16)
```
## Seed اولیه
شهرها، `service_types` (مو، ناخن، پوست، لیزر، تزریقات، آرایش، ماساژ، فیزیوتراپی، تناسب اندام/لاغری، طب سوزنی، طب سنتی؛ و دسته‌های محصول)، پلن‌ها (`free`, `pro`, `premium` برای ارائه‌دهنده و فروشنده)، جایگاه‌های تبلیغ (`home_hero`, `home_featured`, `category_top`, `story`, `search_sponsored`)، `platform.settings` (promo_end_date، banned_ad_terms)، کاربر ادمین اولیه.
