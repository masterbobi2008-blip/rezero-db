package database

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// insufficientPrivilege is Postgres's "permission denied".
const insufficientPrivilege = "42501"

// asLogin makes the rest of the transaction run with a login's rights
// (migration 00008). The owner that ran the migrations may hand itself the
// role for this transaction only; the rollback takes it back.
func asLogin(t *testing.T, tx pgx.Tx, login string) {
	t.Helper()
	exec(t, tx, `GRANT `+login+` TO current_user`)
	exec(t, tx, `SET LOCAL ROLE `+login)
}

// denied runs one statement inside a savepoint and expects "permission
// denied".
func denied(t *testing.T, tx pgx.Tx, stmt string) {
	t.Helper()
	ctx := context.Background()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = sp.Rollback(ctx) }()
	_, err = sp.Exec(ctx, stmt)
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) || pgErr.Code != insufficientPrivilege {
		t.Errorf("%s: want permission denied, got %v", stmt, err)
	}
}

// allowed runs one statement inside a savepoint and expects it to work.
func allowed(t *testing.T, tx pgx.Tx, stmt string) {
	t.Helper()
	ctx := context.Background()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = sp.Rollback(ctx) }()
	if _, err := sp.Exec(ctx, stmt); err != nil {
		t.Errorf("%s: %v", stmt, err)
	}
}

// aFile adds a made-up file row (as the owner) and returns its ID.
func aFile(t *testing.T, tx pgx.Tx) string {
	t.Helper()
	return id(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
		VALUES ('made-up/key', 'attachment', 'made-up.pdf', 'application/pdf', 10, repeat('a', 64)) RETURNING id::text`)
}

// TestTheAPILoginStaysInItsAreas: rezero_api reads and writes core, ops,
// sheet and auth, reads a file's details, and nothing more (phase 7,
// option A).
func TestTheAPILoginStaysInItsAreas(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		file := aFile(t, tx)
		asLogin(t, tx, APILogin)

		// Its own areas. An insert runs track_change, which takes the next
		// change counter as the caller.
		allowed(t, tx, `INSERT INTO core.work (kind, title) VALUES ('other', 'Made-up notebook')`)
		allowed(t, tx, `UPDATE core.settings SET show_all_covers = true`)
		allowed(t, tx, `INSERT INTO ops.job_run (job) VALUES ('made-up job')`)
		allowed(t, tx, `INSERT INTO core.change_log (save_id, table_name, row_id, action, actor)
			VALUES (uuidv7(), 'work', uuidv4(), 'insert', 'bobi')`)
		allowed(t, tx, `SELECT max(version_id) FROM public.goose_db_version`)
		// Sign-in's tables (phase 12): the API reads and writes them.
		allowed(t, tx, `SELECT id, name, password_hash FROM auth.account`)
		allowed(t, tx, `DELETE FROM auth.session`)
		allowed(t, tx, `INSERT INTO auth.sign_in_try (source, succeeded) VALUES ('made-up', false)`)

		// A file's details, and its ID in a foreign key (checked with the
		// owner's rights), but never its storage key or a change to it.
		allowed(t, tx, `SELECT id, original_name, size_bytes FROM media.file`)
		allowed(t, tx, `INSERT INTO core.work_attachment (work_id, file_id)
			VALUES ((SELECT work_id FROM core.main_volume WHERE number = 1), '`+file+`')`)
		denied(t, tx, `SELECT storage_key FROM media.file`)
		denied(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('other/key', 'cover', 'x.png', 'image/png', 1, repeat('b', 64))`)
		denied(t, tx, `UPDATE media.file SET original_name = 'renamed.pdf'`)
		denied(t, tx, `DELETE FROM media.file`)

		// The change log is a record.
		denied(t, tx, `UPDATE core.change_log SET actor = 'job'`)
		denied(t, tx, `DELETE FROM core.change_log`)

		// No changes to the database's shape.
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
		denied(t, tx, `ALTER TABLE core.arc ADD COLUMN made_up int`)
		denied(t, tx, `DROP TABLE core.queue_entry`)
		denied(t, tx, `TRUNCATE core.reading_session`)
		denied(t, tx, `CREATE SCHEMA made_up`)
	})
}

// TestTheMediaLoginStaysInItsArea: rezero_media touches media only.
func TestTheMediaLoginStaysInItsArea(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		asLogin(t, tx, "rezero_media")
		allowed(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('made-up/key', 'cover', 'x.png', 'image/png', 1, repeat('c', 64))`)
		denied(t, tx, `SELECT id FROM core.work`)
		denied(t, tx, `SELECT id FROM ops.job_run`)
		denied(t, tx, `SELECT password_hash FROM auth.account`) // sign-in is the API's alone
		denied(t, tx, `CREATE TABLE media.made_up (id int)`)
	})
}

// TestTheMoveLoginStaysInItsAreas: rezero_move (migration 00013, phase 21;
// 00014, phase 22) writes the story world, ratings and reading, job runs and
// files (media); it can't touch sign-in or the shape of a table, and it can
// empty and refill what the move writes (it needs DELETE on the tables it
// reloads).
func TestTheMoveLoginStaysInItsAreas(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		asLogin(t, tx, "rezero_move")

		// What the move does: empty, fill in, insert, read the change counter.
		allowed(t, tx, `DELETE FROM core.rating_value`)
		allowed(t, tx, `DELETE FROM core.work WHERE kind <> 'main_volume'`)
		allowed(t, tx, `DELETE FROM core.entity WHERE kind <> 'camp'`)
		allowed(t, tx, `UPDATE core.arc SET name = 'Made-up arc' WHERE number = 1`)
		allowed(t, tx, `UPDATE core.settings SET show_all_covers = true`)
		allowed(t, tx, `INSERT INTO core.work (kind, title) VALUES ('other', 'Made-up notebook')`)
		allowed(t, tx, `INSERT INTO ops.job_run (job) VALUES ('move')`)
		allowed(t, tx, `DELETE FROM ops.job_run WHERE job LIKE 'gen1.sheet.%'`)
		allowed(t, tx, `SELECT last_value FROM core.change_seq`)

		// The files (phase 22): the rows, the links to them, and letting them go.
		allowed(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('gen1/cover/made-up', 'cover', 'cover.png', 'image/png', 1, repeat('c', 64))`)
		allowed(t, tx, `SELECT storage_key FROM media.file`)
		allowed(t, tx, `UPDATE core.publication SET cover_file_id = (SELECT id FROM media.file LIMIT 1)
			WHERE id = (SELECT id FROM core.publication LIMIT 1)`)
		allowed(t, tx, `UPDATE core.publication SET cover_file_id = NULL WHERE cover_file_id IS NOT NULL`)
		allowed(t, tx, `DELETE FROM core.work_attachment`)
		allowed(t, tx, `DELETE FROM media.file WHERE starts_with(storage_key, 'gen1/')`)

		// Nothing else: sign-in is the API's alone, and no login changes a
		// table's shape.
		denied(t, tx, `SELECT password_hash FROM auth.account`)
		denied(t, tx, `DELETE FROM auth.session`)
		denied(t, tx, `INSERT INTO auth.sign_in_try (source, succeeded) VALUES ('made-up', false)`)
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
		denied(t, tx, `DROP TABLE core.queue_entry`)
		denied(t, tx, `TRUNCATE core.reading_session`)

		// The change log is a record, as for the API.
		denied(t, tx, `DELETE FROM core.change_log`)
		denied(t, tx, `UPDATE core.change_log SET actor = 'job'`)
	})
}

// TestTheReferenceLoginOnlyAdds: rezero_ref (migration 00015, phase 23) reads
// the story world and adds the rows the reference loader makes, plus its one
// job-run record. It can never change or remove a row, so "never overwrites,
// never deletes" is the database's rule, not only the loader's.
func TestTheReferenceLoginOnlyAdds(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		file := aFile(t, tx)
		asLogin(t, tx, "rezero_ref")

		// Reading: everything in core the views are built from, a file's
		// details and the change counter's sequence.
		allowed(t, tx, `SELECT id, kind, name, first_volume, visibility, from_master_list FROM core.entity`)
		allowed(t, tx, `SELECT alias FROM core.entity_alias`)
		allowed(t, tx, `SELECT research_key, research_name FROM core.chapter_map`)
		allowed(t, tx, `SELECT title FROM core.chapter_part`)
		allowed(t, tx, `SELECT number, name FROM core.arc`)
		allowed(t, tx, `SELECT original_name, size_bytes FROM media.file WHERE id = '`+file+`'`)
		allowed(t, tx, `SELECT id FROM ops.job_run`)

		// Adding: what the loader makes. An insert runs track_change, which
		// takes the next change counter as the caller.
		allowed(t, tx, `INSERT INTO core.entity (kind, name, first_volume, from_master_list)
			VALUES ('character', 'Made-up person', 3, true)`)
		allowed(t, tx, `INSERT INTO core.entity_alias (entity_id, alias, position)
			VALUES ((SELECT id FROM core.entity WHERE kind = 'camp' LIMIT 1), 'Made-up alias', 0)`)
		allowed(t, tx, `INSERT INTO core.chapter_map (research_key, research_name) VALUES ('made-up-key', 'Made-up map')`)
		allowed(t, tx, `WITH m AS (INSERT INTO core.chapter_map (research_key) VALUES ('made-up-key-2') RETURNING id)
			INSERT INTO core.chapter_part (chapter_map_id, position, kind, title)
			SELECT id, 0, 'prologue', 'Made-up title' FROM m`)
		allowed(t, tx, `INSERT INTO ops.job_run (job, status, started_at, finished_at, rows_written, report)
			VALUES ('reference', 'succeeded', now(), now(), 0, 'made-up counts')`)

		// Never: changing or removing a row, anywhere.
		denied(t, tx, `UPDATE core.entity SET name = 'Renamed'`)
		denied(t, tx, `UPDATE core.entity SET visibility = 'hidden'`)
		denied(t, tx, `UPDATE core.entity_alias SET alias = 'Renamed'`)
		denied(t, tx, `UPDATE core.chapter_map SET research_name = 'Renamed'`)
		denied(t, tx, `UPDATE core.chapter_part SET title = 'Renamed'`)
		denied(t, tx, `UPDATE ops.job_run SET status = 'failed'`)
		denied(t, tx, `DELETE FROM core.entity`)
		denied(t, tx, `DELETE FROM core.entity_alias`)
		denied(t, tx, `DELETE FROM core.chapter_map`)
		denied(t, tx, `DELETE FROM core.chapter_part`)
		denied(t, tx, `DELETE FROM ops.job_run`)

		// Nothing outside the loader's tables: no stories, sessions or
		// settings written; no change log; no sign-in; no storage key.
		denied(t, tx, `INSERT INTO core.work (kind, title) VALUES ('other', 'Made-up notebook')`)
		denied(t, tx, `UPDATE core.settings SET show_all_covers = true`)
		denied(t, tx, `INSERT INTO core.change_log (save_id, table_name, row_id, action, actor)
			VALUES (uuidv7(), 'work', uuidv4(), 'insert', 'job')`)
		denied(t, tx, `SELECT password_hash FROM auth.account`)
		denied(t, tx, `SELECT id FROM auth.session`)
		denied(t, tx, `SELECT storage_key FROM media.file`)
		denied(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('other/key', 'cover', 'x.png', 'image/png', 1, repeat('b', 64))`)
		denied(t, tx, `INSERT INTO ops.log (level, event) VALUES ('info', 'made.up')`)

		// No changes to the database's shape.
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
		denied(t, tx, `DROP TABLE core.queue_entry`)
		denied(t, tx, `TRUNCATE core.entity`)
	})
}

// TestTheLibraryLoginOnlyAdds: rezero_library (migration 00018, phase 39.2)
// reads what the views read and adds library rows and its job-run record. It
// can't change or remove one, nor touch a story of Bobi's; the API's login
// can't write the library at all.
func TestTheLibraryLoginOnlyAdds(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		file := aFile(t, tx)
		asLogin(t, tx, "rezero_library")
		allowed(t, tx, `SELECT title, app_title FROM core.library_story`)
		allowed(t, tx, `SELECT library_story, library_pages FROM core.side_story`)
		allowed(t, tx, `SELECT title, pages FROM core.work`)
		allowed(t, tx, `SELECT session_date FROM core.reading_session`)
		allowed(t, tx, `SELECT original_name FROM media.file WHERE id = '`+file+`'`)

		allowed(t, tx, `INSERT INTO core.library_story (number, title, arc, kind, translation) VALUES (9500, 'A made-up title', 1, 'chapters', 'human')`)
		// Each check is undone at once, so a row brings its story along.
		const story = `WITH s AS (INSERT INTO core.library_story (number, title, arc, kind, translation)
			VALUES (9500, 'A made-up title', 1, 'chapters', 'human') RETURNING number) `
		allowed(t, tx, story+`INSERT INTO core.library_chapter (story, position, title, unlock_arc) SELECT number, 1, 'Made up', 1 FROM s`)
		allowed(t, tx, story+`INSERT INTO core.library_pdf (story, step_arc, chapters, pages, estimate) SELECT number, 1, 1, 10, false FROM s`)
		allowed(t, tx, story+`INSERT INTO core.library_text (story, kind, chapter, position, text) SELECT number, 'note', 1, 1, 'Made up' FROM s`)
		allowed(t, tx, `INSERT INTO ops.job_run (job, status, started_at, finished_at, rows_written, report)
			VALUES ('library', 'succeeded', now(), now(), 0, 'made-up counts')`)

		for _, table := range []string{"library_story", "library_chapter", "library_pdf", "library_text"} {
			denied(t, tx, `DELETE FROM core.`+table)
			denied(t, tx, `TRUNCATE core.`+table)
		}
		denied(t, tx, `UPDATE core.library_story SET title = 'Renamed'`)
		denied(t, tx, `UPDATE core.library_chapter SET title = 'Renamed'`)
		denied(t, tx, `UPDATE core.library_pdf SET pages = 1`)
		denied(t, tx, `UPDATE core.library_text SET text = 'Changed'`)
		denied(t, tx, `UPDATE core.side_story SET library_story = 9500`)
		denied(t, tx, `UPDATE core.work SET pages = 1`)
		denied(t, tx, `INSERT INTO core.work (kind, title) VALUES ('other', 'Made-up notebook')`)
		denied(t, tx, `INSERT INTO core.chapter_map (research_key) VALUES ('made-up-key')`)
		denied(t, tx, `INSERT INTO core.entity (kind, name) VALUES ('character', 'Made-up person')`)
		denied(t, tx, `DELETE FROM core.side_story`)
		denied(t, tx, `SELECT password_hash FROM auth.account`)
		denied(t, tx, `SELECT storage_key FROM media.file`)
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
	})
	inTx(t, pool, func(tx pgx.Tx) {
		asLogin(t, tx, APILogin)
		allowed(t, tx, `SELECT title FROM core.library_story`)
		denied(t, tx, `INSERT INTO core.library_story (number, title, arc, kind, translation) VALUES (9501, 'A made-up title', 1, 'short', 'human')`)
		denied(t, tx, `UPDATE core.library_story SET title = 'Renamed'`)
		denied(t, tx, `DELETE FROM core.library_pdf`)
	})
}

// TestTheSpinesLoginOnlySetsSpines: rezero_spines (migration 00024) brings spine
// pictures to the live app: it adds files, says whose spine each is and logs it.
// It can't delete, change a file, or see a story, a name, a session or the
// sign-in.
func TestTheSpinesLoginOnlySetsSpines(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		file := aFile(t, tx)
		asLogin(t, tx, "rezero_spines")
		allowed(t, tx, `SELECT number FROM core.main_volume WHERE deleted_at IS NULL`)
		allowed(t, tx, `SELECT storage_key, sha256 FROM media.file`)
		allowed(t, tx, `INSERT INTO media.file (storage_key, purpose, original_name, content_type, size_bytes, sha256)
			VALUES ('made-up/spine', 'spine', 'spine.png', 'image/png', 1, repeat('c', 64)) ON CONFLICT (storage_key) DO NOTHING`)
		for _, c := range [][2]string{{"volume_spine", "volume_number"}, {"ex_spine", "number"}} {
			allowed(t, tx, `INSERT INTO core.`+c[0]+` (`+c[1]+`, file_id) VALUES (1, '`+file+`')`)
			allowed(t, tx, `UPDATE core.`+c[0]+` SET file_id = '`+file+`', deleted_at = NULL`)
			allowed(t, tx, `SELECT id FROM core.`+c[0]+` FOR UPDATE`)
			denied(t, tx, `UPDATE core.`+c[0]+` SET `+c[1]+` = 2`)
			denied(t, tx, `DELETE FROM core.`+c[0])
			denied(t, tx, `TRUNCATE core.`+c[0])
		}
		allowed(t, tx, `INSERT INTO core.change_log (save_id, table_name, row_id, action, actor)
			VALUES (uuidv7(), 'core.ex_spine', uuidv4(), 'insert', 'bobi')`)

		denied(t, tx, `UPDATE media.file SET original_name = 'renamed.png'`)
		denied(t, tx, `DELETE FROM media.file`)
		denied(t, tx, `SELECT work_id FROM core.main_volume`)
		denied(t, tx, `UPDATE core.main_volume SET deleted_at = now()`)
		denied(t, tx, `SELECT new_value FROM core.change_log`)
		for _, table := range []string{"core.work", "core.side_story", "core.publication", "core.entity", "core.chapter_part",
			"core.reading_session", "core.library_story", "core.settings", "sheet.link", "ops.job_run", "auth.account", "auth.session"} {
			denied(t, tx, `SELECT * FROM `+table)
		}
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
	})
}

// TestTheBackupLoginOnlyReads: rezero_backup (migration 00023, phase 73) reads every
// table of core, media, ops and sheet, a later one too, and the counters. It changes
// nothing anywhere, and nothing of auth is open to it: no key's hash and no session can
// get into a backup.
func TestTheBackupLoginOnlyReads(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		exec(t, tx, `CREATE TABLE core.made_up_later (id int)`)
		asLogin(t, tx, "rezero_backup")
		allowed(t, tx, `SELECT * FROM core.made_up_later`)
		allowed(t, tx, `SELECT version_id FROM public.goose_db_version`)
		for _, tb := range Tables {
			if tb.Area == "auth" {
				denied(t, tx, `SELECT * FROM `+tb.FullName())
				continue
			}
			allowed(t, tx, `SELECT * FROM `+tb.FullName())
			denied(t, tx, `DELETE FROM `+tb.FullName())
			denied(t, tx, `TRUNCATE `+tb.FullName())
			denied(t, tx, `INSERT INTO `+tb.FullName()+` DEFAULT VALUES`)
		}
		var counters int
		if err := tx.QueryRow(context.Background(), `SELECT count(*) FROM pg_sequences
			WHERE schemaname IN ('core', 'media', 'ops', 'sheet') AND has_sequence_privilege(format('%I.%I', schemaname, sequencename), 'SELECT')`).Scan(&counters); err != nil {
			t.Fatal(err)
		}
		if counters == 0 {
			t.Error("it can't read the counters")
		}
		denied(t, tx, `UPDATE core.settings SET show_all_covers = true`)
		denied(t, tx, `UPDATE sheet.link SET title = 'Changed'`)
		denied(t, tx, `UPDATE ops.backup SET laptop_at = now()`)
		denied(t, tx, `CREATE TABLE core.made_up (id int)`)
	})
}

// TestTheGoldenPageSeesTheWalls: the golden page's login rows are all green
// when it signs in as rezero_api, and say so when it doesn't.
func TestTheGoldenPageSeesTheWalls(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		ctx := context.Background()
		owner, ownerWalls, err := walls(ctx, tx)
		if err != nil {
			t.Fatal(err)
		}
		if owner == APILogin || ownerWalls[0].OK {
			t.Errorf("the owner (%s) passes as the API's login", owner)
		}
		asLogin(t, tx, APILogin)
		login, ws, err := walls(ctx, tx)
		if err != nil {
			t.Fatal(err)
		}
		if login != APILogin {
			t.Errorf("signed in as %s, want %s", login, APILogin)
		}
		for _, w := range ws {
			if !w.OK {
				t.Errorf("as %s: %q is red", login, w.Name)
			}
		}
	})
}
