# Linked accounts (R4-3)

Linking lets a signed-in person edit another person's entire recipe library,
including its shopping list. It is a one-way invitation from a library owner
to a co-editor, who must sign in with the invited email and accept. Public
single-recipe links use a separate flow.

## Legacy behavior

- A library owner can add an email address to the outgoing list and remove
  an entry. The entries are stored in `users.linkedAccounts`. The legacy UI
  offered these controls to owners who were using their own library.
- The invitee sees invitations discovered on sign-in. Accepting one sets
  `users.linked` on the invitee. Multiple outgoing invites and multiple
  incoming invitations are possible, with one effective library at a time.
- The legacy UI intended to let a co-editor leave or switch links. Its
  Remove Link button references an undefined store. There is no incoming
  Decline action or request.
- The server derives the effective library from `user.dbUser.linked ||
  user.email` in `src/data/functions/api.js`. Recipes retain their
  `owner.email` throughout. Accepting a link makes the owner's existing
  recipes and shopping list available under the invitee's sign-in, while the
  invitee's own records stay in their personal library. Leaving reveals
  those original personal records again. Edits made to the shared library
  stay with its owner. Existing token commands also use the effective
  account, so linked users can currently manage the owner's API tokens.

## Behavior for the rebuild

- Show the active library and the signed-in email. Show outgoing
  invitations and identify which invitees are currently editing the
  library. Accepting a different invitation switches libraries.
- Invite by email. Confirm accepting, switching or leaving with the source
  and destination libraries named. Confirm when an owner removes a
  co-editor's access. Keep failed actions retryable and show the resulting
  library only once the server confirms the change.
- Declining an incoming invitation should leave the recipient in the
  current library and suppress that pending invitation across devices.
  The existing API has no decline operation. A new account operation or
  an explicit scope decision is needed for this requirement.
- A successful owner revocation must prevent further server reads, writes
  and token administration through that co-editor's Identity session.
  API tokens are credentials for the library itself. An already-issued
  token continues to work until revoked through token management. The
  owner-facing text should make this distinction clear.

## Prerequisites before exposing the controls

1. **Server account transitions.** The current accept and leave handlers
   return before the linked-account write completes. Account resolution
   trusts the saved `linked` field and uses a process-local user cache.
   Removing an outgoing email does not invalidate an accepted link. Ensure
   the effective library reflects current persisted authorization in every
   Identity-backed recipe, shopping and token path. Await and verify
   mutations, return or reload the authoritative profile, and make repeated
   actions safe. Project incoming invite details to the fields the screen
   needs. The kept RPC store currently assigns the whole response envelope
   to `dbUser` after writes, and the set-invites request validates
   `account` while its payload and handler use `accounts`. These need to
   be resolved before wiring the controls.
2. **Local library isolation.** Dexie currently uses one `Recipes`
   database per origin, and sync picks up every row marked unsynced. Give
   cache reads, pending writes and shopping-list state a verified account
   context. Preserve unsynced edits for the library that created them and
   prevent an old request from publishing its results into a newer
   session. Close or isolate old tabs and drafts when the library changes.
   Identify legacy cache rows by recorded ownership where possible, and
   retain rows whose ownership cannot be established for recovery. Never
   silently discard them or upload them to the newly selected library.
3. **Scope.** The roadmap currently asks for unchanged kept handlers and
   requests, which cannot meet the transition and decline requirements.
   Approve a narrow prerequisite card before changing those modules.
   Server-side recipe migrations are unnecessary for linking. Any later
   recipe save or sync reconciliation change follows the existing backup
   rule.

## Verification

- Use in-memory MongoDB with two signed-in identities and a third,
  uninvited identity. Verify invitation discovery, acceptance, shared
  recipe and shopping access, leaving, switching, and owner revocation
  with warm and cold function state. Verify the uninvited identity
  cannot enter the library and a declined invite stays hidden.
- Seed distinct personal libraries with offline recipe and shopping edits.
  Switch accounts, sync, and switch back. Confirm both sets of pending
  changes stay with their original owners and late requests and open
  editors cannot change the newly selected library.
- Verify already-linked accounts keep working and personal libraries stay
  recoverable. After a simulated failed write or dropped response, reload
  the profile and confirm the client and server agree on the current
  library.
