# Security Audit
- **Dependency Audit**: `npm audit --omit=dev --audit-level=high` — `found 0 vulnerabilities`.
- **Auth & Card Privacy**: Hidden opponent cards filtered server-side (`toPublicState(viewerId)`); guest credentials and room authorization enforced server-side.
- **Production Headers**: `CSP`, `HSTS`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` to be enforced at the HTTPS reverse-proxy layer.
