-- "No volume" for a story (phase 45, Bobi's picks: a move offers the volumes
-- read or being read, and "No volume"). read_after_override already holds a
-- volume chosen by hand, and empty means "from the log"; choosing none needs a
-- value of its own, or the log would put the story back.
--
-- Only adds: the version before this one runs on the migrated database
-- unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
ALTER TABLE core.side_story
    ADD COLUMN read_after_none boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT side_story_read_after_one_choice
        CHECK (NOT (read_after_none AND read_after_override IS NOT NULL));

-- +goose Down
ALTER TABLE core.side_story
    DROP CONSTRAINT side_story_read_after_one_choice,
    DROP COLUMN read_after_none;
