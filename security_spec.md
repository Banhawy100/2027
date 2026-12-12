# Security Specification — 2027 Quality Team Attendance & Leave Registry

## 1. Data Invariants
1. A workspace at `/workspaces/{workspaceId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == workspaceId` and `ownerId == request.auth.uid`.
2. An employee document at `/workspaces/{workspaceId}/employees/{employeeId}` cannot exist without a valid parent workspace belonging to `request.auth.uid`, and `employeeId` must match `^emp(0[1-9]|1[0-5])$`.
3. A month log document at `/workspaces/{workspaceId}/monthLogs/{monthId}` cannot exist without a valid parent workspace belonging to `request.auth.uid`, and `monthId` must match `^2027_(0[1-9]|1[0-2])$`.
4. Every employee attendance string (`emp01`..`emp15`) must strictly contain only allowed status codes (`_`, `H`, `A`, `E`, `G`, `M`, `F`) with length between 28 and 31 characters.
5. `ownerId`, `createdAt`, `year`, `code`, `order`, and `month` remain immutable after creation.
6. All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/workspaces/uid123`.
2. Authenticated user with `email_verified: false` attempting to create `/workspaces/uid123`.
3. User A (`uidA`) attempting to read or list User B's (`uidB`) employees or monthLogs.
4. User A attempting to create `/workspaces/uidA` with `ownerId: "uidB"` (Identity Spoofing).
5. User A attempting to inject a shadow field (`isAdmin: true`) into `/workspaces/uidA` or an employee doc.
6. User A attempting to inject a 1MB string into `employee.name` or `workspace.title` (Resource Poisoning).
7. User A attempting to create `/workspaces/uidA/employees/emp99` (invalid employee slot ID).
8. User A attempting to create `/workspaces/uidA/monthLogs/2027_13` (invalid month ID).
9. User A attempting to write invalid attendance characters (`emp01: "XXXX..."`) or oversized string (> 31 chars) in `monthLogs`.
10. User A attempting to change `ownerId` or `createdAt` on an existing workspace or employee document.
11. User A attempting to forge a client-side `updatedAt` timestamp not equal to `request.time`.
12. User A attempting to set `annualBalance: -5` or `annualBalance: 999` (out-of-bounds leave balance).
