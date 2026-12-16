# RoomSplit Security Specification

## 1. Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`) and are readable/writable strictly by `request.auth.uid == userId`.
2. Rooms (`/rooms/{roomId}`) are isolated multi-tenant workspaces; only users whose UID is in `memberUids` (bounded `<= 12`) can read or mutate the room or any of its subcollections.
3. All subcollection writes (`members`, `expenses`, `settlements`, `loans`) enforce the Master Gate (`isRoomMember(roomId)`), strict field allowlists (`hasOnly`), server-enforced timestamps (`request.time`), and `createdBy == request.auth.uid`.
4. Settled loans (`status == 'settled'`) are terminally locked against subsequent edits.
5. Room invites (`/roomInvites/{inviteCode}`) disallow `list` queries to prevent room enumeration.

## 2. Adversarial Payloads Blocked
1. Unauthenticated read on `/rooms/{roomId}` -> DENIED
2. Blanket `list` on `/users` or `/roomInvites` -> DENIED
3. Cross-room read on `/rooms/otherRoom/expenses/e1` by non-member -> DENIED
4. Identity spoofing: creating an expense with `createdBy: "victim_uid"` -> DENIED
5. Shadow field injection: adding `isAdmin: true` to `/users/{uid}` or `/rooms/{roomId}` -> DENIED
6. Unverified email write (`email_verified: false`) -> DENIED
7. Path ID poisoning (`> 128` chars or special chars in `{roomId}`) -> DENIED
8. Oversized expense title (`> 140` chars) or unbounded `participantIds` (`> 12`) -> DENIED
9. Negative or zero expense/loan/settlement amount -> DENIED
10. Client-forged `createdAt` timestamp not equal to `request.time` -> DENIED
11. Modifying immutable `lenderMemberId` or `amount` on an existing loan -> DENIED
12. Updating a loan whose `status` is already `'settled'` -> DENIED
