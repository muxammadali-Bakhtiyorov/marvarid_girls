# Firestore Security Specification — Marvarid Girls

## 1. Data Invariants
1. All Firestore paths are denied by default unless explicitly permitted.
2. User profiles (`/users/{userId}`) contain PII (`email`, `phone`, `defaultAddress`) and may ONLY be read (`get`) or modified by the verified account owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified Admin.
3. Collection-wide listing (`list`) on `/users` is strictly restricted to verified Admins.
4. `uid` and `createdAt` are immutable once created; `createdAt` and `updatedAt` must equal `request.time`.
5. No client may create or modify `/admins/{userId}` documents (managed server-side / Firebase console only).

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. Unauthenticated read on `/users/uid123` -> `PERMISSION_DENIED`.
2. Authenticated non-owner read on `/users/otherUid` -> `PERMISSION_DENIED`.
3. Non-admin `list` query on `/users` -> `PERMISSION_DENIED`.
4. Unverified email user (`email_verified == false`) creating `/users/uid123` -> `PERMISSION_DENIED`.
5. Identity spoofing (`uid: 'victimUid'` under `/users/attackerUid`) -> `PERMISSION_DENIED`.
6. Shadow field injection (`isAdmin: true` or `role: 'admin'`) on `/users/uid123` -> `PERMISSION_DENIED`.
7. Client-forged timestamp (`createdAt != request.time`) -> `PERMISSION_DENIED`.
8. Oversized phone/address payload (> maxLength) -> `PERMISSION_DENIED`.
9. Overwriting immutable `createdAt` or `uid` on update -> `PERMISSION_DENIED`.
10. Invalid path ID containing non-alphanumeric injection characters -> `PERMISSION_DENIED`.
11. Self-promotion write to `/admins/attackerUid` -> `PERMISSION_DENIED`.
12. Unlisted collection write (e.g. `/orders_shadow/1`) -> `PERMISSION_DENIED`.
