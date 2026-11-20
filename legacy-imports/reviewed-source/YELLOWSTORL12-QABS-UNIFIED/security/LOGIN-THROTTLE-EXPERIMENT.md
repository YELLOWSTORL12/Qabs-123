# Login throttle — local-only security experiment

## Scope
This adds an in-memory, fixed-window account and socket-peer attempt limiter to the synthetic SQLite auth experiment from draft PR #6. It counts validly shaped login attempts, whether successful or not, before password verification. Unknown and known accounts receive the same behavior. Forwarded headers are ignored. The existing test suite raises the threshold only in its fixture to exercise unrelated behavior; the new suite tests smaller thresholds and HTTP behavior. Default experiment values are not production recommendations.

## Local evidence
`node --test tests/integration/isolated-auth-files.test.mjs tests/integration/login-throttle.test.mjs` on local Node 24 with synthetic loopback identities. See the draft PR for exact local and CI results. No customer credentials or production services are used. Includes positive login after expiration, negative over-limit, account and IP quotas, spray, unknown account, forged forwarding headers, bounded map exhaustion and same-process concurrency.

## Important limitations
- This applies only to this synthetic localhost server; it is not integrated with QABS Portal, Studio, Cloudflare, Medusa or any actual authentication service.
- Counters are per-process volatile memory. Restart, multiple instances, distributed IPs, boundary bursts and targeted exhaustion can evade or disrupt this control. Account quotas can be exploited to deny service to victims. Clock assumptions, operational thresholds, privacy and alerting need independent review.
- Fixed windows allow bursts across boundaries; scanning expired entries can be expensive. Invalid/malformed or incomplete request bodies are not counted, and slow connections, distributed bot attacks and upstream body/connection limits are not covered.
- Socket peer is used instead of untrusted forwarding headers; behind a proxy this may group everyone under the proxy address. A trustworthy proxy contract and infrastructure-level distributed limits are required.
- Direct SQLite/filesystem access, trusted tenant binding, secure cookies, browser sessions, CSRF, TLS, recovery, MFA, persistent revocation and audit remain unresolved. Landlock-based local process isolation was unavailable in this environment (ABI query returned ENOSYS); no OS-level file isolation is claimed.
- The 4-check scrypt capacity bound is inherited, not a complete DoS defense. No staging/production test, independent human review, security certification, merge or deployment is claimed.
