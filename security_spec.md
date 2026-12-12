# David@.com — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Owner-Only User Subcollections (Master Gate)**: Documents in `/users/{userId}/snippets`, `/users/{userId}/vocab`, `/users/{userId}/notes`, and `/users/{userId}/examResults` require `exists(/databases/$(database)/documents/users/$(userId))`, verified auth, and `ownerId == request.auth.uid`.
2. **Founder-Only Admin RBAC**: `isAdmin()` requires `request.auth.token.email_verified == true` AND (`request.auth.token.email == 'nbylwadydyfyd@gmail.com'` OR `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`).
3. **Course Video CMS Integrity (`/courseLessons/{lessonId}`)**: Readable by all learners so videos play inside lessons; writable strictly by `isAdmin()` with bounded strings and valid `videoType` (`none` | `youtube` | `mp4`).
4. **Payment & Entitlement Isolation (`/enrollmentRequests`, `/enrollments`)**:
   - Students can ONLY create `enrollmentRequests` with `ownerId == request.auth.uid`, `studentEmail == request.auth.token.email`, `amountEgp == 200`, `status == 'pending'`, and `adminNote == ''`.
   - Students CANNOT update or approve their own `enrollmentRequests`, nor create/modify `/enrollments/{enrollmentId}`.
   - Only `isAdmin()` can approve/reject requests and grant/revoke `/enrollments`.
5. **Exam Score Integrity**: `passed` must strictly match `score >= 70` with `score` bounded `0..100`.
6. **PII Isolation**: `/signIns`, `/enrollmentRequests`, and `/enrollments` restrict `get` and `list` strictly to `isAdmin()` or the document's own `ownerId`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Be Denied)
1. **Unverified Admin Email Spoof**: `{ auth: { email: 'nbylwadydyfyd@gmail.com', email_verified: false } }` reading `/signIns` -> DENIED.
2. **Self-Approved Payment Request**: Student creating `/enrollmentRequests/req1` with `status: 'approved'` -> DENIED.
3. **Forged Enrollment Entitlement**: Student creating `/enrollments/uid_prog-web` directly -> DENIED.
4. **Price Tampering**: Student creating `/enrollmentRequests/req2` with `amountEgp: 0` -> DENIED.
5. **Student Modifying CMS Video**: Non-admin writing to `/courseLessons/web-1` -> DENIED.
6. **Cross-User Payment Scraping**: Student A listing `/enrollmentRequests` without `ownerId == A` -> DENIED.
7. **Shadow Field Injection**: Updating `/users/{uid}` with extra field `isAdmin: true` -> DENIED (`hasOnly`).
8. **Forged Exam Pass**: Writing `/users/{uid}/examResults/eng-l1` with `score: 40, passed: true` -> DENIED.
9. **Client Timestamp Backdating**: Creating any doc with `createdAt != request.time` -> DENIED.
10. **ID Poisoning**: Writing to `/courseLessons/` with 200-char or slash-injected ID -> DENIED (`isValidId`).
11. **Oversized Receipt DoS**: Writing `receiptImageData` > 220,000 chars -> DENIED.
12. **Blanket User Listing**: Listing `/users` collection -> DENIED (no `allow list`).
