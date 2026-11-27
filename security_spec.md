# Dukaan Dost AI — Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and `/shops/{userId}` (including subcollections `customers`, `transactions`, `reminders`) can ONLY be read, listed, created, updated, or deleted when `request.auth != null && request.auth.uid == userId`.
2. Every subcollection document (`Customer`, `Transaction`, `Reminder`) requires the parent `/shops/{userId}` document to exist (Master Gate).
3. Every `Transaction` and `Reminder` must reference an existing `customerId` inside `/shops/{userId}/customers/{customerId}` on creation.
4. `createdAt` is immutable and must equal `request.time` on creation; `updatedAt` must equal `request.time` on both creation and update.
5. Financial `Transaction` records cannot change `amount`, `transactionType`, `customerId`, or `ownerId` after creation; only `status` (`CONFIRMED` -> `CORRECTED`) and `updatedAt` can be updated during an auditable reversal. Once `CORRECTED` or `REVERSED`, a transaction is terminally locked.
6. All document IDs (`userId`, `customerId`, `transactionId`, `reminderId`) match `^[a-zA-Z0-9_\-]+$` with max length 128.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/shops/uid_a/customers/cust_1` with `auth == null`.
2. **Cross-Tenant Read**: `uid_b` reads `/shops/uid_a/transactions/tx_1`.
3. **Cross-Tenant List**: `uid_b` queries `/shops/uid_a/customers`.
4. **Identity Spoofing on Create**: `uid_b` creates `/shops/uid_b/customers/c1` with `ownerId: "uid_a"`.
5. **Shadow Ghost Field**: `uid_a` creates `/users/uid_a` with extra field `isAdmin: true`.
6. **ID Poisoning**: `uid_a` creates `/shops/uid_a/customers/bad$id..` or >128-char ID.
7. **Orphaned Transaction**: `uid_a` creates a transaction referencing a non-existent `customerId`.
8. **Negative / Zero Transaction Amount**: `uid_a` creates a transaction with `amount: -500` or `amount: 0`.
9. **Client Timestamp Forgery**: `uid_a` creates a customer with `createdAt` in the past instead of `request.time`.
10. **Amount Tampering on Update**: `uid_a` updates an existing transaction's `amount` from `200` to `2000`.
11. **Terminal State Mutation**: `uid_a` updates a `CORRECTED` transaction back to `CONFIRMED`.
12. **PII Cross-User Access**: `uid_b` attempts `get` on `/users/uid_a`.
