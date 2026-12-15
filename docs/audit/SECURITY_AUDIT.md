# Security audit — status 2026-12-15

The full security review (headers, CSP, exposed files, redirects, dependencies, workflow permissions) was done on 2026-11-17 and is in [`docs/AUDIT_2026-11.md`](../AUDIT_2026-11.md) and `SECURITY_PENTEST.md`. **This batch did not repeat it.** Only the deltas are recorded here.

## Changes in this batch with security relevance

- **New public page `/data`.** It is static and renders only aggregate counts, dates and public source hostnames. It contains no secrets, API keys or internal URLs. `lib/sources.ts` deliberately lists hostnames, not the endpoints with query strings.
- **Refresh workflow.** Added a `Data-quality gate` step (`npm run quality -- --strict`). It runs repository code only, with no new third-party actions and no new permissions. Effect: a corrupted fetch (duplicates, out-of-range values, bad dates) now fails the run before commit instead of being published.
- **Fetchers (NJ, NC).** They now refuse to write when upstream copies of a draw disagree (NJ) or when the upstream file is shorter than history on disk (NC). Downloaded data is still treated as untrusted. Values are parsed as digits and dates, never executed or rendered as HTML.

## Open items (unchanged from November)

| Item | Owner action |
|---|---|
| Cloudflare zone sends `Strict-Transport-Security: max-age=0`, overriding the origin's HSTS | Cloudflare dashboard → SSL/TLS → Edge Certificates → HSTS: enable, max-age 12 months |
| `www` DNS record | See November report |
| Georgia data | Read from the public results page. The API key embedded in galottery.com is intentionally **not** used. |

Not re-checked this batch: `npm audit`, action pinning by SHA, and GitHub token scopes. Re-run before the next release.
