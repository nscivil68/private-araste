# CI/CD — مدل امنیتی و راه‌اندازی

## جریان
`PR → ci.yml (node, rust, rust-audit, secrets, containers, workflows) + codeql.yml` ⟶ merge ⟶ تگ `vX.Y.Z` ⟶
`release.yml`: اجرای دوبارهٔ CI ⟶ build ⟶ **اسکن Trivy پیش از push** ⟶ push با SBOM+provenance ⟶ امضای cosign ⟶ attestation ⟶
(اختیاری) `deploy` با تأیید دستی محیط `production` ⟶ `scripts/deploy.sh` روی سرور: **تأیید امضا ⟶ pull ⟶ healthcheck ⟶ rollback خودکار**.

## کارهایی که فقط در تنظیمات GitHub ممکن است (از داخل مخزن قابل اعمال نیست)
1. **Branch protection روی `main`**: الزام PR، حداقل ۱ بازبین، CODEOWNERS، الزام چک‌های `node`, `rust`, `rust-audit`, `secrets`, `containers`, `workflows`, `analyze`، ممنوعیت force-push، commit امضاشده.
2. **Environment `production`**: Required reviewers + محدود به تگ‌های `v*`.
3. **Secrets/Variables** (در Environment، نه سطح مخزن): `DEPLOY_SSH_KEY` (کلید اختصاصی با دسترسی محدود)، `DEPLOY_KNOWN_HOSTS`؛ متغیرها: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`.
4. Settings → Actions → «Workflow permissions: read-only» و «Require approval for all outside collaborators».
5. فعال‌سازی Secret scanning + Push protection و Dependabot alerts.
6. در `CODEOWNERS` و `Dockerfile*` مقادیر `your-org` را با نام واقعی جایگزین کنید.

## تأیید دستی یک ایمیج
```
cosign verify ghcr.io/<owner>/<repo>-api:vX.Y.Z \
  --certificate-identity-regexp '^https://github\.com/<owner>/<repo>/\.github/workflows/release\.yml@refs/tags/v' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

## محدودیت‌های شناخته‌شده
- ایمیج‌های پایه با تگ شناور (`node:22-alpine`, `rust:1.85-bookworm`, `debian:bookworm-slim`) هستند؛ اسکن Trivy و Dependabot آن‌ها را پوشش می‌دهد، ولی pin با `@sha256` نیازمند دسترسی به registry است و باید در محیط شما انجام شود.
- `cargo fmt --check` فعلاً توصیه‌ای است (کد Rust هنوز یک‌بار با `cargo fmt` فرمت نشده)؛ پس از فرمت اولیه `continue-on-error` را بردارید.
