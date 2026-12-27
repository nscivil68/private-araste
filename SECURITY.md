# Security policy

## Reporting a vulnerability
Do **not** open a public issue. Email security@your-domain.example (PGP preferred) with reproduction steps.
We acknowledge within 2 business days and aim to ship a fix for high-severity issues within 7 days.

## Supported versions
Only the latest release tag receives security fixes.

## What is automated
| Control | Where |
|---|---|
| Dependency advisories (npm, RustSec) | `ci.yml` (blocking on production deps), Dependabot weekly |
| Secret scanning (full git history) | `ci.yml` → gitleaks |
| Static analysis | `codeql.yml` (security-extended), clippy |
| Workflow supply-chain lint | `ci.yml` → zizmor; every action pinned to a commit SHA |
| Container misconfiguration + CVE scan | `ci.yml` / `release.yml` → Trivy (blocks on fixed HIGH/CRITICAL) |
| Signed, attested releases | `release.yml` → cosign keyless + SLSA provenance + SBOM |
| Signature check at deploy time | `scripts/deploy.sh` |
