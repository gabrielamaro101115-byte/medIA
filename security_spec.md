# Security Specification & Red Team Audit — MediAgenda

## 1. Data Invariants
1. **Owner & PII Isolation**: Every `/consultations/{consultationId}` document belongs strictly to `userId == request.auth.uid`, with verified email (`request.auth.token.email_verified == true`). No unauthenticated or cross-tenant `get`, `list`, `create`, `update`, or `delete` is permitted.
2. **Temporal Integrity**: `createdAt`, `updatedAt`, `startedAt`, and `completedAt` are strictly validated against `request.time` (`serverTimestamp()`). Client-forged timestamps are rejected.
3. **Immutable Ownership & Creation Time**: `userId` and `createdAt` can never change after creation.
4. **State Machine Integrity & Terminal State Locking**:
   - Valid statuses: `Agendada`, `Confirmada`, `Em Andamento`, `Concluída`, `Cancelada`.
   - Terminal states (`Concluída`, `Cancelada`) cannot be updated or transitioned back to active states.
   - `Agendada` -> `Confirmada` | `Em Andamento` | `Cancelada`.
   - `Confirmada` -> `Em Andamento` | `Concluída` | `Cancelada`.
   - `Em Andamento` -> `Concluída` | `Cancelada`.
5. **Cancellation Reason Mandate**: Transitioning to `Cancelada` requires a non-empty `cancelReason` (3–300 chars).
6. **Strict Schema & ID Poisoning Protection**: Document IDs and `userId` must match `^[a-zA-Z0-9_\\-]+$` (`<= 128` chars), and every string field is strictly bounded. Unknown ghost fields are rejected via `hasOnly`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated List**: `list /consultations` without `request.auth`.
2. **Cross-Tenant Get**: `get /consultations/c1` where `userId != request.auth.uid`.
3. **Unscoped List Query**: `list /consultations` without `where('userId', '==', uid)`.
4. **Email Unverified Write**: `create` with `request.auth.token.email_verified == false`.
5. **Identity Spoofing**: `create` with `userId: "other-user-uid"`.
6. **Ghost Field / Shadow Update**: `update` adding `isVerified: true` or `adminOverride: true`.
7. **Forged Server Timestamp**: `create` or `update` passing client ISO string or custom `Timestamp` instead of `request.time`.
8. **Terminal State Resurrection**: `update` changing `status` from `"Cancelada"` or `"Concluída"` back to `"Agendada"`.
9. **Empty Cancellation Reason**: `update` setting `status: "Cancelada"` with `cancelReason: ""`.
10. **ID Poisoning**: `create` at `/consultations/` with 500-char ID or invalid characters (`$bad/id`).
11. **Value Poisoning**: `update` setting `notes` to a 5,000-char string or non-string boolean.
12. **State Shortcut / Backward Regression**: `update` moving `"Em Andamento"` backward to `"Agendada"` or omitting `startedAt` when starting attendance.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Blocked by `data.userId == request.auth.uid` in `isValidConsultation()` and `incoming().userId == existing().userId` on update.
- **Shadow Update**: Blocked by `data.keys().hasOnly(...)` on create and action-scoped `affectedKeys().hasOnly(...)` on update.
- **Email Spoofing**: Blocked by `isVerifiedUser()` (`request.auth.token.email_verified == true`).
- **PII Blanket Leak**: Blocked by `isOwner()` on `get` and `existing().userId == request.auth.uid` on `list`.
- **Terminal State Bypass**: Blocked by `isNonTerminalStatus(existing().status)`.
