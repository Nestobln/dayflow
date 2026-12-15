# DAYFLOW V43 – release gate

Status: integrated development candidate; release remains blocked. Production V42 and production Supabase remain unchanged.

## Candidate implementation
- Per-profile AES-256-GCM encrypted IndexedDB records; PBKDF2 passphrase wrapper and WebAuthn PRF device-key wrapper. A lock gate starts the 46 original app scripts only after successful unlock. Separate profile storage; explicit legacy adoption, byte-for-byte readback, portable authenticated encrypted archive, optional explicit cleanup. Original legacy data is never removed automatically. DAYFLOW and We're Even SDKs now use scoped encrypted session adapters; old sign-in storage is removed only after explicit cleanup, verified account ownership and encrypted write. Portable backups exclude SDK session records. Real account login and token refresh testing remain required.
- Photo/PDF adapter, local-storage facade with queued encrypted writes, three-minute idle lock and immediate background lock, exclusive browser lease. Hardware/OS authentication depends on WebAuthn PRF support; passphrase fallback remains required.
- TOTP enrollment and login challenge; candidate restrictive RLS and Edge Function checks for opted-in users. Not enforced on production.
- Gemini private mode defaults on; browser speech recognition disabled while private, explicit confirmation and API opt-in flag for remote text.
- Twelve-character minimum for registration/reset frontend. Server-side password configuration still needs dashboard access. Leaked password paid protection not enabled.
- Self-hosted pinned Supabase JS 2.120.0 and PDF.js 6.5.438 assets, script integrity, CSP, offline asset list; mailparser/IMAP/SDK updates staged in five server candidates. PDF.js loading-task cleanup corrected after browser test found API change. Runtime packages still need reviewed pinned tarball integrity and dependency advisory checks.
- Atomic rate quotas and MFA SQL candidates, not applied. Health pairing/sync quotas and public news/diagnostic retry cooldowns are staged. All eight Edge Functions have candidate versions; none deployed.
- CI tests for encryption, migration, archive, lock, CSP, browser and isolated PostgreSQL. Deployment requires explicit approval and passes the frontend checks before uploading only dist.

## Verified so far
- Previous CI run: 14/14 crypto, migration, archive and storage tests passed; static/CSP and build passed.
- PostgreSQL fixture: opted-in MFA denial at AAL1, AAL2 and unenrolled account access, row ownership, quota isolation and limits all passed.
- Chromium reached verified migration, explicit cleanup of synthetic legacy data, restored photo/PDF bytes, lock and password re-entry. It stopped at updated PDF.js API cleanup; fixed. Latest archive-manifest tamper test and full browser rerun must pass before approval.

## Release blockers
- Verify latest complete CI run including encrypted session adapters and offline reload. Earlier Chromium test reached PDF rendering and account switch, then failed at service-worker registration on secure loopback; corrected.  exercise WebAuthn PRF on the actual Android/PWA and test account login/MFA/password recovery; test device and browser background behavior.
- Validate legacy migration on an isolated copy of user's data, interruption, storage quota and concurrent legacy tab behavior. Verify encrypted archive and recovery before any explicit cleanup. If originals retained, protection is incomplete. Legacy SDK session cleanup and same-origin isolation require real device/account review.
- Validate the staged Health and public endpoint controls; test staged Edge Functions, OAuth, mail/PDF imports, DHL, Gemini, step sync and We're Even with a test account. Do not deploy incompatible changes independently. Server-side password policy requires dashboard configuration.
- Review dependency lock/integrity and backup consistency during concurrent writes. Ensure production database policy migration and Edge rollout have rollback and are coordinated with new frontend. Keep approval false until verified.
- No billing changes or paid services. GitHub Pages meta CSP cannot set frame-ancestors; distinct origin/response headers need separate review.

Do not merge or deploy this draft until release gate is satisfied.

## Additional release validation
- Final CI must cover the encrypted SDK session adapters, archive exclusion, updated Health RPC and corrected offline cache. Existing 15 unit tests passed before the latest two auth tests were added.
- Auth configuration (12-character server minimum) is not accessible through the connected Supabase management tools; set it in the project dashboard and verify it before approval. No paid password screening or SMS is enabled.
- Roll out SQL and Edge Functions only when the V43 frontend is ready; the explicit Gemini opt-in API change is not compatible with V42's current request body.

## 14 December: verified test results and release prerequisites
- Full CI at commit 54046ff3dd116e9713f8beb50097eb837623a714: 17/17 unit tests, real Chromium local migration, profile switch, encrypted photo/PDF handling, lock, wrong password, offline restart, PostgreSQL MFA and Health quotas all passed (run 49411578903). Tests use synthetic records.
- Edge runtime checks now exercise all eight candidate handlers with actual pinned SDK imports and synthetic API responses. No production network calls. Authentication, MFA and quota denial tested; high-severity dependency audit returned no known vulnerabilities (run 49412700874).
- Vendor tarball and asset hashes pinned in security/vendor-lock.json; Deno dependency graph frozen in security/edge-dependencies.lock. Every deployment must pass reusable frontend, database and Edge checks.
- MFA management now includes cancellation and removal after AAL2. Chromium virtual WebAuthn PRF check added; rerun after localhost RP correction. It is not a physical Android verification.
- Remaining manual prerequisites: hosted Auth email password minimum 12, verify actual TOTP enrollment and recovery with a test account, physical device unlock and secure legacy migration on user's browser. No paid branch, paid password screening or SMS. Keep release approval false until completed and verify production backend rollout with rollback instructions.

## Production rollout — 14 December 2026
- User supplied screenshot from the isolated device test showing 4/4 passed on the actual device. This confirms WebAuthn PRF, passphrase and synthetic encrypted record roundtrip, not production-account authentication.
- Full security pipeline at 93b147bdce72c0a76b931223cc409a30a10a5240 passed (49412923090). All subsequent code changes require green CI.
- Production database migration dayflow_v43_api_limits_and_opt_in_mfa applied successfully. Verified five restrictive policies, service-only quota access and quota threshold in rolled-back synthetic transaction. No existing records intentionally changed.
- Seven compatible functions deployed: daily-news v11, gmx-connectivity v7, dhl-tracking v4, dayflow-steps v2, gmx-tickets v8, parcel-mail v5, gmail-callback v12. The assistant must be switched after the V43 frontend is deployed because V42 has no explicit consent field. Existing JWT gateway configuration retained.
- User previously requested production publication and completed the physical-device test. Release may proceed as a staged rollout after green CI. Existing local originals are not automatically deleted; user must explicitly adopt them and may keep them during initial verification. The live-account login, TOTP recovery, external service and real-data migration still need verification on the user's device. Hosted email minimum password length remains a manual dashboard task; do not activate any paid service. This is not a certification of all security properties.

## V44 rollback of mandatory local vault
User explicitly requested removing the vault after lockout. Normal startup and native localStorage/IndexedDB return. No encrypted record is deleted; optional local recovery page can decrypt using the original passphrase or enrolled WebAuthn credential and copy missing records. Conflicts are preserved by default; local settings replacement requires separate consent and backs up prior values. No authentication tokens are exported or copied. Local data at rest and SDK sessions no longer have V43 vault protection. CSP, vendored libraries, Gemini consent, MFA and server limits remain. Test normal boot, old data preservation, optional recovery, conflict handling and offline launch. No change to production database or billing for this rollback.

## V46: security without a mandatory vault
- User requested all remaining improvements except the vault. No unlock screen, encryption migration, additional passphrase or automatic local lock is introduced.
- DAYFLOW's localStorage-backed features, photo/ticket IndexedDB names, separate Even session and optional V43 recovery now follow the selected local account workspace. Existing already-associated legacy data remains in place. Unassigned data is explicitly adopted only after verified cloud user confirmation; alternate data stays accessible via profile. Offline keeps the last selected account; explicit logout uses separate guest storage. No originals deleted. Local account namespacing is not encryption or device access control.
- Gemini Edge Function v3 deployed 2026-12-15 from the previously tested V45 candidate; source verified against deployed function. Frontend already sends explicit consent. MFA for enrolled accounts and persisted API quota enabled. No real Gemini request made as part of audit.
- TOTP enrollment is already available in profile, but owner must scan and verify authenticator code. No forced enrollment, no SMS fees. Server password minimum requires manual Auth dashboard change; frontend retains 12-character minimum. Hosted compromised-password screening remains disabled under no-paid-services constraint.
- Weekly repository security checks scheduled Monday 05:15 UTC. Additional read-only ChatGPT weekly audit created. CI must pass before publishing.
