-- Sign-in (D8 A3, phase 12): the one admin account, its sessions and the
-- sign-in tries that slow repeated failures down.
--
-- * auth.account: at most ONE row (a unique constant), made by the account
--   command on the laptop, never by a web form. The password is kept only as
--   an argon2id hash (its text carries its own settings, so they can change
--   later and the next sign-in rehashes).
-- * auth.session: one row per signed-in device. The cookie holds a random
--   token; only its SHA-256 hash is stored, so a copy of this table (a
--   preview's branch, a backup) can't be used to sign in. A session is
--   revoked by deleting its row.
-- * auth.sign_in_try: every password check, kept 24 hours (each write deletes
--   the older rows, like ops.log), so the API can count failures per address
--   and overall in Postgres.
--
-- Only adds tables: the previous version of the app runs on the migrated
-- database unchanged, so a rollback of the deployment stays safe (phase 8).
-- The rights come from area_auth's default privileges (migration 00008).

-- +goose Up
CREATE TABLE auth.account (
    id                   uuid        PRIMARY KEY DEFAULT uuidv4(),
    -- A constant that must be true and is unique: a second account can't exist.
    only_one             boolean     NOT NULL DEFAULT true UNIQUE CHECK (only_one),
    -- Written in lower case: signing in ignores case.
    name                 text        NOT NULL CHECK (name = lower(btrim(name)) AND char_length(name) BETWEEN 1 AND 64),
    password_hash        text        NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
    created_at           timestamptz NOT NULL DEFAULT now(),
    password_changed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth.session (
    id            uuid        PRIMARY KEY DEFAULT uuidv7(),
    account_id    uuid        NOT NULL REFERENCES auth.account (id) ON DELETE CASCADE,
    -- SHA-256 of the 32-byte token in the cookie.
    token_hash    bytea       NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
    -- Fixed codes from the browser's description ("Windows · Chrome").
    device        text        NOT NULL CHECK (btrim(device) <> '' AND char_length(device) <= 60),
    signed_in_at  timestamptz NOT NULL DEFAULT now(),
    last_used_at  timestamptz NOT NULL DEFAULT now(),
    CHECK (last_used_at >= signed_in_at)
);
CREATE INDEX session_account ON auth.session (account_id);

CREATE TABLE auth.sign_in_try (
    id         uuid        PRIMARY KEY DEFAULT uuidv7(),
    tried_at   timestamptz NOT NULL DEFAULT now(),
    -- The counted address: Vercel's x-real-ip, an IPv6 one cut to its /64.
    source     text        NOT NULL CHECK (btrim(source) <> '' AND char_length(source) <= 64),
    succeeded  boolean     NOT NULL
);
CREATE INDEX sign_in_try_source ON auth.sign_in_try (source, tried_at);
CREATE INDEX sign_in_try_recent ON auth.sign_in_try (tried_at);

-- +goose Down
DROP TABLE auth.sign_in_try;
DROP TABLE auth.session;
DROP TABLE auth.account;
