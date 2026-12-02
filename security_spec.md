# Security Specification (Phase 0)

## Data Invariants
1. A `UserProfile` document at `/users/{userId}` MUST have `uid == userId == request.auth.uid`, `email_verified == true`, and on `create` MUST set `role == 'user'` (unless verified admin).
2. A user CANNOT modify `uid`, `email`, `role`, or `createdAt` after creation.
3. Subcollections `/users/{userId}/history/{historyId}`, `/users/{userId}/chats/{chatId}`, `/users/{userId}/documents/{docId}`, and `/users/{userId}/orders/{orderId}` MUST verify the parent `/users/{userId}` document exists and belongs to `userId`.
4. `BillingOrderDoc` reaches terminal `status == 'paid'` on creation and CANNOT be modified by non-admins.
5. `AdCampaignDoc` can only be created, edited, paused, or deleted by `isAdmin()`. Authenticated users may only increment `impressions` or `clicks` by `+1`.
6. `/config/app` can only be created or updated by `isAdmin()`.
7. `/feedback/{feedbackId}` requires `userId == request.auth.uid` on creation and can only be read by the author or `isAdmin()`.
8. All `createdAt` / `updatedAt` timestamps MUST equal `request.time`.

## Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation on Create**: `{ "uid": "u1", "role": "admin", ... }` -> `PERMISSION_DENIED`
2. **Role Escalation on Update**: `{ "role": "admin" }` by normal user -> `PERMISSION_DENIED`
3. **Ghost Shadow Field on User Create**: `{ ..., "isVerified": true }` -> `PERMISSION_DENIED`
4. **Cross-User Profile Read (PII Leak)**: User A reads `/users/userB` -> `PERMISSION_DENIED`
5. **Cross-User List Scraping**: User A queries `collection(db, 'users')` -> `PERMISSION_DENIED`
6. **Unverified Email Spoof**: Admin email with `email_verified: false` -> `PERMISSION_DENIED`
7. **ID Poisoning**: Creating `/users/u1/history/<200-char-id>` -> `PERMISSION_DENIED`
8. **Backdated Timestamp**: `{ ..., "createdAt": "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED`
9. **Non-Admin Ad Creation**: User A writes `/ads/ad1` -> `PERMISSION_DENIED`
10. **Non-Admin Price Tampering**: User A updates `/config/app` -> `PERMISSION_DENIED`
11. **Order Mutation After Paid**: User A updates `/users/u1/orders/ord1` -> `PERMISSION_DENIED`
12. **Feedback Author Spoofing**: User A creates feedback with `userId: "userB"` -> `PERMISSION_DENIED`
