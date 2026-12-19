# PASMS Deployment Hardening (server/WAF/edge)

This is the baseline deployment hardening checklist for PASMS APIs.

## Edge / TLS
- Terminate TLS 1.2+ (prefer TLS 1.3) at a trusted reverse proxy/WAF (Cloud Run ingress, nginx, Cloudflare, etc.).
- Redirect HTTP to HTTPS. HSTS enabled only on production HTTPS domains.
- Restrict admin endpoints by IP/VPN where possible.

## Reverse proxy headers (nginx example)
```nginx
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer" always;
add_header X-Frame-Options "DENY" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
add_header Content-Security-Policy "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" always;
proxy_hide_header X-Powered-By;
limit_req_zone $binary_remote_addr zone=pasms_api:10m rate=10r/s;
```

## App server
- Run `enrollment-http` / `trusted-server` behind TLS proxy; do not expose directly to public internet.
- Set `corsOrigin` to exact trusted origin (never `*` in production).
- Set `enrollmentSecret` and require `x-enrollment-secret` for enrollment endpoint.
- Configure `rateLimit` (e.g. `{ windowMs: 60000, max: 60 }` general, stricter for auth/enroll).
- Keep `maxBodyBytes` small (default 1MB).
- Log audit events to persistent store/SIEM; monitor 401/403/429/5xx spikes.
- Run as non-root user; read-only filesystem where possible; secrets from secret manager/env, never in repo.

## WAF / DDoS
- Enable managed WAF rules (OWASP CRS / provider managed rules).
- Rate limit by IP and route; bot protection on public endpoints.
- Block unexpected methods and oversized bodies at edge.

## Verification
- Run `npm test` (includes authZ role-matrix tests).
- Run authenticated endpoint smoke with valid/invalid tokens before release.
- Review audit logs for export/delete/credential events.
