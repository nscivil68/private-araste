# 04 — قرارداد API (v1)

## قراردادهای عمومی
- Base: `/v1`، JSON، UTF-8. زمان ISO-8601 UTC. پول: عدد صحیح تومان.
- **Auth**: `Authorization: Bearer <access JWT>` برای کاربران؛ `X-API-Key` برای شرکا. وب: refresh در کوکی `HttpOnly; Secure; SameSite=Lax` + CSRF header.
- **خطا**: `{ "code": "BOOKING_CONFLICT", "message": "…(فارسی)", "details": {…}, "request_id": "…" }` با HTTP status مناسب. کدها در `packages/shared`.
- **صفحه‌بندی**: لیست‌های بزرگ cursor-based `?cursor=&limit=` ( حداکثر ۵۰)؛ پاسخ `{items, next_cursor}`.
- **Idempotency**: برای `POST` رزرو/پرداخت/کمپین هدر `Idempotency-Key`.
- **Rate limit**: هدرهای `X-RateLimit-*`، پاسخ ۴۲۹ با `Retry-After`.
- هیچ endpoint بدون `@Roles()`/`@Public()` صریح ساخته نمی‌شود. مالکیت منابع در **خود کوئری** چک می‌شود (BOLA).
- OpenAPI از کد تولید و در `apps/api/openapi.json` commit می‌شود؛ `packages/api-client` از آن ساخته می‌شود.

## Auth & Users
| Method | Path | Auth | توضیح |
|---|---|---|---|
| POST | /auth/otp/request | public | `{mobile}`؛ rate limit سخت |
| POST | /auth/otp/verify | public | `{mobile, code}` → tokens, `is_new_user` |
| POST | /auth/refresh | cookie | چرخش refresh |
| POST | /auth/logout | user | ابطال session |
| GET/PATCH | /me | user | پروفایل (gender غیرقابل‌تغییر) |
| POST | /me/push-subscriptions | user | ثبت WebPush/Najva |
| DELETE | /me/push-subscriptions/{id} | user | |
| GET/PUT | /me/notification-preferences | user | |
| DELETE | /me | user | درخواست حذف حساب |

## Catalog & Public discovery
| GET | /categories?kind= | public | درخت دسته/خدمت، `risk_tier` |
| GET | /search | public* | `q, lat, lng, radius_km, mode=nearby\|at_customer, service_type_id, city_id, min_rating, price_max, sort, cursor`؛ *مخاطب: جنسیت از کاربر لاگین یا کوکی `audience_view` |
| GET | /providers/{idOrSlug} | public* | پروفایل عمومی؛ خدمات فیلترشده بر اساس مخاطب؛ بدون شماره |
| GET | /providers/{id}/services | public* | |
| GET | /providers/{id}/portfolio | public | رعایت `is_hidden_by_policy` |
| GET | /providers/{id}/reviews | public | |
| GET | /providers/{id}/availability?service_id&staff_id&date | public | اسلات‌های خالی |
| GET | /providers/{id}/covers?lat&lng | public | آیا به این نقطه خدمت می‌دهد + هزینه سفر |
| POST | /providers/{id}/contact | user | افشای شماره بر اساس `contact_visibility`؛ ثبت `contact_views`؛ سهمیه روزانه |
| GET | /home | public* | داده صفحه اول: بلوک‌های cms + جایگاه‌های تبلیغ حل‌شده + برترین‌ها |
| POST | /ads/events | public | `impression/click` دسته‌ای (بدون PII) |

## Provider (owner)
| POST | /providers | user | ایجاد پروفایل (draft) |
| PATCH | /providers/{id} | owner | ویرایش |
| POST | /providers/{id}/verification | owner | ارسال مدارک (file keys) |
| GET | /providers/{id}/verification | owner | وضعیت و دلیل رد |
| CRUD | /providers/{id}/services, /services/{id} | owner | `audience`, `delivery_mode`, قیمت، مدت |
| CRUD | /providers/{id}/staff | owner | |
| CRUD | /providers/{id}/portfolio | owner | قبل/بعد با `client_consent`؛ ممنوعیت بر اساس `ad_rules` |
| PUT | /providers/{id}/links | owner | واتس‌اپ، بله، اینستاگرام، وب‌سایت |
| CRUD | /providers/{id}/social-posts | owner | لینک پست/ریلز + thumbnail |
| PUT | /providers/{id}/working-hours, /time-off | owner | |
| PUT/GET | /providers/{id}/service-area | owner | `{mode, center, radius_m | polygon[], travel_fee_rule}` |
| PATCH | /providers/{id}/contact-visibility | owner | |
| CRUD | /providers/{id}/packages | owner | دوره‌های چندجلسه‌ای |
| GET | /providers/{id}/dashboard | owner | آمار |
| GET | /providers/{id}/ad-reports?campaign_id&range | owner | گزارش عملکرد تبلیغات |

## Booking
| POST | /bookings | customer | `{provider_id, service_id, staff_id?, starts_at, location_type, address?, location?, package_id?}` + Idempotency |
| GET | /bookings?role=customer\|provider&status | user | |
| GET | /bookings/{id} | party | |
| PATCH | /bookings/{id}/status | party | انتقال مجاز بر اساس state machine و نقش |
| POST | /bookings/{id}/reschedule | party | |
| POST/GET | /intake-forms | customer/provider | فرم ارزیابی (رمز) |
| POST/GET | /measurements | customer/provider | پیگیری پیشرفت (خصوصی) |
| POST | /bookings/{id}/review | customer | فقط `completed` |
| POST | /reviews/{id}/reply | provider | |

## Market
| POST/PATCH | /sellers, /sellers/{id} | user/owner | |
| POST | /sellers/{id}/verification | owner | |
| GET | /products | public | فیلتر/جستجو |
| GET | /products/{id} | public | |
| CRUD | /sellers/{id}/products | owner | وضعیت `pending_review` برای دسته‌های محدود |
| POST | /products/{id}/inquiries | customer | |
| POST | /sellers/{id}/contact | user | مانند provider contact |

## Engage & Media & Billing
| GET/POST/DELETE | /favorites | user | |
| POST | /reports | user | گزارش تخلف |
| GET | /notifications; PATCH /notifications/{id}/read | user | |
| POST | /uploads/presign | user | `{purpose, content_type, size}` → URL امضاشده؛ مدارک فقط bucket خصوصی |
| POST | /uploads/{id}/complete | user | شروع اسکن و پردازش |
| GET | /plans | public | |
| GET | /subscriptions/me | owner | شامل وضعیت پروموشن |
| POST | /subscriptions/checkout | owner | → payment_url (PaymentPort) |
| GET | /payments/callback | public | تأیید با درگاه (idempotent) |

## Admin (همه با `@Roles` و ممیزی)
| GET | /admin/overview | admin/finance | KPIهای درآمد |
| GET/PATCH | /admin/verifications, /admin/verifications/{id} | admin/support | مدارک با لینک امضاشده ۵ دقیقه‌ای؛ تأیید/رد/تعلیق؛ audit |
| CRUD | /admin/service-types | admin | کاتالوگ: ریسک، مخاطب، مدارک، `ad_rules` |
| GET/PATCH | /admin/users, /admin/providers | admin/support | تغییر وضعیت، تغییر جنسیت با دلیل |
| PATCH | /admin/products/{id}/moderate | admin/support | |
| GET/PATCH | /admin/reports | admin/support | |
| CRUD | /admin/plans; PUT /admin/settings/{key} | admin | شامل `promo_end_date`, `banned_ad_terms` |
| CRUD | /admin/pages; POST /admin/pages/{id}/versions; POST /admin/pages/{id}/publish; POST /admin/pages/{id}/rollback | admin/content_editor | Puck JSON |
| GET/PUT | /admin/global-settings | admin/content_editor | تم و منو |
| CRUD | /admin/ad/placements | admin | قیمت/ظرفیت |
| GET | /admin/ad/inventory?placement_id&from&to | admin/finance | اشغال اسلات‌ها |
| CRUD | /admin/ad/campaigns; POST …/{id}/approve \| reject \| pause | admin/finance | بررسی انطباق خودکار |
| POST | /admin/ad/offers; PATCH …/{id}/publish | admin | ساخت پیشنهاد ویژه |
| GET | /admin/ad/invoices; POST …/{id}/mark-paid | finance | |
| GET/POST | /admin/api-clients | admin | ساخت کلید (نمایش یک‌بار) |
| GET | /admin/logs?request_id&level&from&to | admin | جستجوی لاگ (Loki/DB) |
| GET | /admin/health | admin | سلامت ماژول‌ها/صف‌ها |
| GET | /admin/audit-logs | admin | |

## Webhooks/Partners (فاز بعد)
`POST /partner/v1/bookings` (scope `bookings:write`)، `GET /partner/v1/providers` (scope `providers:read`)؛ ثبت `Idempotency-Key`، امضای HMAC برای webhookهای خروجی.

## حالت‌های مجاز (state machines)
- booking: `pending→confirmed|rejected|cancelled|expired`; `confirmed→completed|no_show|cancelled`.
- verification: `draft→submitted→approved|rejected`; `rejected→submitted`; `approved→suspended→approved`.
- campaign: `draft→pending→approved→active→finished`; `active↔paused`; `pending→rejected`.
- product: `draft→pending_review→published|rejected`; `published↔hidden`.
