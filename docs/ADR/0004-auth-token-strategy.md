# ADR 0004: Authentication Token Strategy

## Status
Accepted

## Context
The application handles credentials and organization data in a browser-based SaaS dashboard. Tokens must be protected at rest and in transit, and refresh token theft/replay must be detectable. Social OAuth and 2FA are deferred from the initial scope.

## Decision
- Use email/password authentication with Argon2id password hashing.
- Issue short-lived JWT access tokens and rotating refresh tokens.
- Store refresh tokens hashed in PostgreSQL `RefreshSession` rows with family IDs and revocation metadata.
- Deliver refresh tokens through secure HttpOnly cookies; apply CSRF protection for cookie-authenticated state-changing requests and strict CORS.
- Detect refresh-token reuse and revoke the session family.
- Verification and password-reset tokens are random, hashed at rest, single-use, and expiring.
- Revoke sessions on password reset and logout as appropriate.

## Consequences
- Strong session security and auditability.
- Cookie/CSRF configuration must be handled consistently between web and API deployments.
- Refresh rotation and reuse detection require database writes per refresh and cleanup jobs for expired sessions.
