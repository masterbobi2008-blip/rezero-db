-- The move tool may write files (phase 22, D6 "each part its own login").
--
-- * rezero_move (00013) joined area_core and area_ops. Phase 22 moves gen 1's
--   covers and attached file: the tool puts them in the private Blob store
--   and writes their media.file rows (the checksum, the type, the size and the
--   pixel size) and the links (publication and side-story covers, and
--   core.work_attachment, which area_core already covers). So it joins
--   area_media too.
-- * area_media is the group the media service's login (rezero_media) holds:
--   it reads and writes media.file's every column, the storage key included.
--   That is the move's need as well (it writes the key and reads it back to
--   count). Still not sheet, not auth: the move can't read or change a
--   sign-in.
-- * Nothing about the API's login changes: it still sees a file's details and
--   never its storage key (00008).
--
-- Only adds a right: the previous version of the app runs on the migrated
-- database unchanged, so a rollback of the deployment stays safe (phase 8).

-- +goose Up
GRANT area_media TO rezero_move;

-- +goose Down
REVOKE area_media FROM rezero_move;
