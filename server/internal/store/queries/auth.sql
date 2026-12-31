-- Sign-in (D8 A3, phase 12): the one account, its sessions, and the tries
-- that slow repeated failures down. Times come in as arguments (never
-- now()), so a test's clock decides what has expired.

-- name: GetAccount :one
SELECT id, name, password_hash, created_at, password_changed_at FROM auth.account;

-- name: CreateAccount :one
-- The account command's: a second account is refused by the table (only_one).
INSERT INTO auth.account (name, password_hash, created_at, password_changed_at)
VALUES (@name, @password_hash, sqlc.arg(now)::timestamptz, sqlc.arg(now)::timestamptz)
RETURNING id;

-- name: ChangePassword :exec
-- A new passphrase: every device is signed out by the caller, in the same
-- transaction.
UPDATE auth.account
   SET password_hash = @password_hash, password_changed_at = sqlc.arg(now)::timestamptz;

-- name: RehashPassword :exec
-- The same passphrase under newer argon2id settings (after a sign-in that
-- noticed the stored hash is weaker than today's).
UPDATE auth.account SET password_hash = @password_hash WHERE id = @id;

-- name: CreateSession :one
-- Signs a device in. In the same statement, deletes every session that has
-- expired (a year after signing in, or 90 days unused): no job is needed.
WITH expired AS (
    DELETE FROM auth.session
     WHERE signed_in_at + interval '1 year' <= sqlc.arg(now)::timestamptz
        OR last_used_at + interval '90 days' <= sqlc.arg(now)::timestamptz
)
INSERT INTO auth.session (account_id, token_hash, device, signed_in_at, last_used_at)
VALUES (@account_id, @token_hash, @device, sqlc.arg(now)::timestamptz, sqlc.arg(now)::timestamptz)
RETURNING id;

-- name: FindSession :one
-- The session behind a cookie's token, if it is still valid: under a year
-- old, and used in the last 90 days. No row means "signed out".
-- The media service's stored key comes along (empty when it isn't set up):
-- the pictures' addresses in the answer are signed with it (phase 78, Part 3).
SELECT id, account_id, device, signed_in_at, last_used_at,
       COALESCE((SELECT key_sha256 FROM auth.service_key WHERE part = 'media'), '')::text AS picture_key
  FROM auth.session
 WHERE token_hash = @token_hash
   AND signed_in_at + interval '1 year' > sqlc.arg(now)::timestamptz
   AND last_used_at + interval '90 days' > sqlc.arg(now)::timestamptz;

-- name: TouchSession :exec
-- "Last used", at most once an hour: a write on every request would wake
-- Neon for nothing.
UPDATE auth.session
   SET last_used_at = sqlc.arg(now)::timestamptz
 WHERE id = @id AND last_used_at < sqlc.arg(now)::timestamptz - interval '1 hour';

-- name: ListSignedIn :many
-- Every valid session, the most recently used first (the Account page, the
-- account command's status).
SELECT id, device, signed_in_at, last_used_at
  FROM auth.session
 WHERE signed_in_at + interval '1 year' > sqlc.arg(now)::timestamptz
   AND last_used_at + interval '90 days' > sqlc.arg(now)::timestamptz
 ORDER BY last_used_at DESC, id DESC;

-- name: EndSession :execrows
DELETE FROM auth.session WHERE id = @id;

-- name: EndEverySession :execrows
DELETE FROM auth.session;

-- name: SignInState :one
-- What the slow-down needs, in one read: this address's failures since its
-- last success and when the last one was; the failures anywhere in the last
-- hour; and when the last password check of any kind was made.
WITH last_success AS (
    SELECT max(l.tried_at)::timestamptz AS at FROM auth.sign_in_try l WHERE l.source = @source AND l.succeeded
), mine AS (
    SELECT count(*) AS failures, max(t.tried_at)::timestamptz AS last_failure
      FROM auth.sign_in_try t
     WHERE t.source = @source AND NOT t.succeeded
       AND t.tried_at > coalesce((SELECT at FROM last_success), '-infinity'::timestamptz)
)
SELECT mine.failures::int AS source_failures,
       mine.last_failure AS source_last_failure,
       (SELECT count(*) FROM auth.sign_in_try
         WHERE NOT succeeded AND tried_at > sqlc.arg(now)::timestamptz - interval '1 hour')::int AS hour_failures,
       (SELECT max(tried_at)::timestamptz FROM auth.sign_in_try) AS last_check
  FROM mine;

-- name: RecordTry :exec
-- One password check, and in the same statement the clean-up of tries older
-- than 24 hours.
WITH expired AS (
    DELETE FROM auth.sign_in_try WHERE tried_at < sqlc.arg(now)::timestamptz - interval '24 hours'
)
INSERT INTO auth.sign_in_try (tried_at, source, succeeded)
VALUES (sqlc.arg(now)::timestamptz, @source, @succeeded);

-- name: ClearTries :exec
-- Ends every slow-down (the account command, and CI's preview clean-up).
DELETE FROM auth.sign_in_try;
