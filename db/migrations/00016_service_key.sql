-- The Python parts' keys (phase 38, D8 A4): one secret key per part, only its
-- SHA-256 kept here. The media service sends its key when it asks the API "may
-- this file be shown?". The key itself lives in Vercel's settings (and .env on
-- the laptop); `go run ./server/cmd/account service-key` stores the hash.
--
-- area_auth (the API's login) reads and writes it through the default
-- privileges of migration 00008. Only adds: the version before this one runs
-- on the migrated database unchanged.

-- +goose Up
CREATE TABLE auth.service_key (
    part       text        PRIMARY KEY CHECK (part IN ('media', 'jobs')),
    key_sha256 text        NOT NULL CHECK (key_sha256 ~ '^[0-9a-f]{64}$'),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE auth.service_key;
