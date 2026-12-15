-- The move tool's own login (phase 21, D6 "each part its own login").
--
-- * rezero_move: the Python move tool (tools/move) that loads gen 1's data. It
--   joins the rights groups of the areas it writes: area_core (the story
--   world, ratings and reading) and area_ops (job runs). Not media (covers
--   and files come with phase 22, which adds that right), not sheet, not
--   auth: the move can't read or change a sign-in.
-- * It starts with a random password nobody knows, like the other logins
--   (00008), on every branch. That is the first of the move's three locks: it
--   can't sign in anywhere until Bobi sets a password on that branch on
--   purpose (docs/runbook.md, "The move"). Production's stays unknown until
--   the day of the switch.
-- * No password is in this file.
--
-- Only adds a role: the previous version of the app runs on the migrated
-- database unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
-- +goose StatementBegin
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'rezero_move') THEN
        EXECUTE format('CREATE ROLE rezero_move LOGIN PASSWORD %L',
                       gen_random_uuid()::text || gen_random_uuid()::text);
    END IF;
END;
$$;
-- +goose StatementEnd

GRANT area_core, area_ops TO rezero_move;

-- +goose Down
REVOKE area_core, area_ops FROM rezero_move;
DROP ROLE rezero_move;
