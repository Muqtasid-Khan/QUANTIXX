# QUANTIX Security Specification (Phase 0 TDD)

## 1. Data Invariants
- Every user profile at `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId` with verified email (`request.auth.token.email_verified == true`), and contains zero PII (`email` remains exclusively in Firebase Auth).
- Every portfolio (`/portfolios/{portfolioId}`), experiment (`/experiments/{experimentId}`), dataset (`/datasets/{datasetId}`), and report (`/reports/{reportId}`) must have `ownerId == request.auth.uid`, an `id` matching the document path ID (`^[a-zA-Z0-9_\\-]+$`, max 128 chars), and server timestamps (`request.time`) for `createdAt` / `updatedAt`.
- `ownerId`, `id`, and `createdAt` are immutable after document creation.
- Every list query (`allow list`) strictly enforces `resource.data.ownerId == request.auth.uid`.
- Every string, number, and array field is explicitly bounded (`symbols.size() <= 25`, `csvPayload.size() <= 400000`, etc.) and checked with `hasAll` + `hasOnly` (no shadow fields).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `uid = null` attempting `get` or `create` on `/portfolios/p1` -> DENIED.
2. **Unverified Email Write**: `uid = "u1", email_verified = false` creating `/users/u1` -> DENIED.
3. **Cross-Owner Spoof**: `uid = "u1"` creating `/portfolios/p1` with `ownerId: "u2"` -> DENIED.
4. **Shadow Field Injection**: `uid = "u1"` creating `/users/u1` with extra field `isAdmin: true` -> DENIED.
5. **Privilege Role Escalation**: `uid = "u1"` creating `/users/u1` with `role: "admin"` -> DENIED.
6. **Document ID Poisoning**: `uid = "u1"` creating `/portfolios/bad$id` or 200-char ID -> DENIED.
7. **ID Mismatch**: `uid = "u1"` creating `/portfolios/p1` with body `{ id: "p2" }` -> DENIED.
8. **Blanket Collection Listing**: `uid = "u1"` querying `/portfolios` without `where("ownerId", "==", "u1")` -> DENIED.
9. **Client Timestamp Forgery**: `uid = "u1"` creating `/experiments/e1` with backdated `createdAt` instead of `request.time` -> DENIED.
10. **Immutable Field Tampering**: `uid = "u1"` updating `/portfolios/p1` to change `ownerId` or `createdAt` -> DENIED.
11. **Unbounded Array / Resource Exhaustion**: `uid = "u1"` creating `/portfolios/p1` with 250 symbols or 2MB `csvPayload` -> DENIED.
12. **PII / Cross-User Profile Access**: `uid = "u1"` attempting `get` on `/users/u2` or `list` on `/users` -> DENIED.
