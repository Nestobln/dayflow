# DAYFLOW V43 – release gate

Status: incomplete draft. Do not merge or deploy. Production V42 and production Supabase unchanged.

## Implemented in candidate
- Default private assistant mode; explicit consent for Gemini input; browser speech recognition disabled in private mode.
- New/password reset UI minimum 12 characters; existing login unchanged.
- TOTP enrollment and challenge UI. This does not yet enforce MFA on protected server operations.
- Build candidate vendors pinned current app SDK/PDF files and hashes every inline script, removes inline event attributes, provides CSP without inline/eval script allowances, verifies vendor assets. Browser compatibility and dependency upgrade/lockfile pending.
- AES-256-GCM/PBKDF2 account-and-record-bound primitives; WebAuthn PRF key derivation primitive. No data migration or application-wide encrypted persistence yet.
- Atomic rate quota SQL and five Edge Function candidates; updated mailparser pin. Not deployed. Validate in isolated environment before applying.
- CI workflow and explicit fail-closed deployment gate. Production approval file is false.

## Mandatory remaining work
1. Inventory all LocalStorage keys, backups, auth sessions and IndexedDB stores; map data to authenticated account or an explicitly chosen offline profile. Never autoassign unowned legacy data to the first login. Preserve existing account-specific caches and We're Even's separate auth.
2. Implement account-scoped async persistence; migrate through copy, authenticate, read back and compare before deleting legacy plaintext. Test interrupted migration, duplicate tabs, storage quota, offline startup, account switching, lost passphrase, rollback, restore and files up to existing size limits. Keep recovery export before irreversible cleanup.
3. Build local unlock screen around encryption key lifetime, not a cosmetic overlay. Implement WebAuthn platform user verification/PRF feature detection with passphrase fallback; never claim biometrics where only device PIN is verified. Invalidate key and clear decrypted UI on timeout/background. Test on user's Android and PWA.
4. Enforce MFA for enrolled accounts on database and all private Edge Functions, including cloud backup, OAuth and step pairing. Test challenge, recovery, enrollment cancellation and cross-account access. Keep new signup usable; no paid SMS or leaked-password plan. Set password length server side if available in free dashboard. 
5. Test CSP and vendor bundle (login, OAuth redirect, PDF, news images/video, voice, weather, mobility, offline, app shortcut). Resolve exact package lock/integrity from reviewed sources and upgrade SDK/PDF/IMAP dependencies only with compatibility checks. Check mailparser's transitive dependencies.
6. Validate rate limit SQL, concurrency, retention and function auth; no fail-open on quota check. Cover remaining public/health endpoints with suitable limits, not browser CORS alone. Test live only with authorization and non-destructive test account.
7. Test complete V43 in browser and on Android with synthetic data; verify data preservation. Set release-approved.json only after review. No billing changes or paid services.

CSP meta cannot provide frame-ancestors protection; dedicated origin/response headers should be reviewed separately. GitHub Pages path-based apps share an origin; use a distinct origin for strongest isolation.
