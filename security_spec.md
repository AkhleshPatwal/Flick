# Flick Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **Event Ownership & Creation**: Every event must be created atomically alongside `/events/{eventId}/secrets/host` using `request.auth.uid` as `hostUid`, with `totalPhotos == 0`, `photoLimit` in `1..100`, and server timestamps (`request.time`). Host settings updates are restricted to `hostUid == request.auth.uid`.
2. **Write-Only PIN Hash**: `/events/{eventId}/secrets/host` must NEVER be readable by any client (`allow read: if false`). Host Override is authorized only when `attemptPinHash` matches the stored `pinHash` in an atomic batch with `events/{eventId}`.
3. **Blind Roll Privacy**: Photos in `/events/{eventId}/photos/{photoId}` and notes in `/events/{eventId}/photos/{photoId}/notes/{noteId}` cannot be `get` or `list` read before `resource.data.revealAt` unless `resource.data.isUnlocked == true`. Captions can only be edited after reveal by the photographer or host.
4. **Shot Limit Integrity**: A guest can only create a photo in `/events/{eventId}/photos/{photoId}` with `guestUid == request.auth.uid`, incrementing their own `/events/{eventId}/guests/{guestUid}.shotsTaken` by exactly `1` (strictly `<= event.photoLimit`) and incrementing `/events/{eventId}.totalPhotos` by `1` in the same atomic batch.
5. **No Blanket Queries & Owner-Only Profiles**: `/events` list queries are restricted to `resource.data.hostUid == request.auth.uid`. `/users/{userId}` profiles can only be read or written by `request.auth.uid == userId`. `/guests` list queries must evaluate `resource.data.eventId == eventId`.

## 2. The "Dirty Dozen" Malicious Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Event Creation**: Create `/events/ABC123` with `request.auth == null`.
2. **Host UID Spoofing**: Create `/events/ABC123` with `hostUid: "other_uid"` when `request.auth.uid == "attacker"`.
3. **Pre-Unlocked Event Bypass**: Create `/events/ABC123` with `revealAt` present and `isUnlocked: true`, or `totalPhotos: 50`.
4. **Shadow Field Injection on Event**: Create `/events/ABC123` with extra field `isAdmin: true`.
5. **ID Poisoning**: Create `/events/invalid_lowercase_1234567890` violating `^[A-Z0-9]{6,10}$`.
6. **PIN Hash Read Attempt**: Read `/events/ABC123/secrets/host` as any signed-in user.
7. **Unauthorized Host Override (Wrong PIN)**: Update `/events/ABC123` setting `isUnlocked: true` without matching `attemptPinHash` in `/events/ABC123/secrets/host`.
8. **Blind Roll Early Leak (List)**: Query `/events/ABC123/photos` while `isUnlocked == false` and `request.time.toMillis() < revealAt`.
9. **Blind Roll Early Leak (Get)**: Read `/events/ABC123/photos/p_1` directly while `isUnlocked == false` and `request.time.toMillis() < revealAt`.
10. **Photo Limit Bypass**: Create `/events/ABC123/photos/p_99` when guest's `shotsTaken >= event.photoLimit` or without atomically incrementing `shotsTaken` and `totalPhotos`.
11. **Pre-Reveal Photo Deletion**: Delete `/events/ABC123/photos/p_1` as a guest while `isUnlocked == false` and `request.time.toMillis() < revealAt`.
12. **Cross-User Profile Read/Write**: Read or update `/users/other_uid` when `request.auth.uid == "attacker"`.
