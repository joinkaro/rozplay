# Security Specification: Support Agent System

## 1. Data Invariants
- Admin users are designated by their verified email matching `umashankarbiz29@gmail.com`.
- Clients can only read, list, and write their own messages and profiles.
- Any message must have a sender of either 'user' or 'bot', and the text content must not exceed 5000 characters.
- Non-admin users cannot unblock themselves once blocked.
- Categories and app configs are readable by any signed-in user, but can only be modified by the admin.

## 2. The "Dirty Dozen" Payloads (Shattering Security)
1. **Malicious Block Override**: Non-admin user tries to write `{ blocked: false }` to their own profile when they are blocked.
2. **Admin Email Spoofing**: User logging in with fake unverified admin email.
3. **Identity Spoofing (Foreign Inbox)**: User A tries to create or read messages under User B's `/conversations/UserB/messages/`.
4. **Junk Category Injection**: Non-admin user attempts to write a new help category.
5. **PII Blanket Theft**: User A tries to query all user profiles.
6. **Config Defacement**: Non-admin attempts to change the `botName` or `botAvatarUrl`.
7. **Junk Character Path Injection**: Attackers trying to inject 1.5KB string as a message ID.
8. **Recursive Cost-Attack**: Creating list queries without proper `resource.data` restrictions.
9. **Outcome State Lock Bypass**: Modifying a finished/resolved flag or audit log post-resolution.
10. **Ghost Field Write**: Writing unapproved fields (e.g. `isVerified: true`) during text message update.
11. **Timestamp Spoofing**: Client sending fake server-side time stamps for message creation.
12. **Out of Scope Injection**: Attempting to bypass rules via prompt injection in categories.
