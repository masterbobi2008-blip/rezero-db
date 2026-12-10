-- Seeds 1 (phase 7, option A: seeds are migrations, run once per database):
-- the story world. Arcs, story periods, the 13 source types, and Volumes
-- 1–46, each a work with its own book (D6).
--
-- This repository is public, so the seeds hold no name past Bobi's reading
-- position (ROADMAP, phase 7):
-- * arcs are numbers only; their names come later (the reference loader,
--   phase 23, or typed by Bobi);
-- * story periods are named only up to Arc 3; later ones have no name, and
--   reveal shows them as "Arc 4", "Arc 4.5"… (D6, 5a);
-- * a volume's book is "Re:Zero Volume N": series and number only;
-- * volumes have no pages, edition or cover yet: the move (phase 21) brings
--   gen 1's, filling in these rows rather than making new ones.
-- Once seeded, these rows are Bobi's data: a later fix is a new migration.

-- +goose Up
-- Volumes belong to arcs (01): Arc 1 = Vol 1; Arc 2 = 2–3; Arc 3 = 4–9;
-- Arc 4 = 10–15; Arc 5 = 16–20; Arc 6 = 21–25; Arc 7 = 26–33;
-- Arc 8 = 34–38; Arc 9 = 39–43; Arc 10 = 44–46.
INSERT INTO core.arc (number)
SELECT n FROM generate_series(1, 10) AS n;

-- Kinds: prequel, arc, interlude (between two arcs), IF route (02).
INSERT INTO core.story_period (name, sort_key, kind) VALUES
    ('Prequel',             0,   'prequel'),
    ('Arc 1',               1,   'arc'),
    ('Between Arc 1 and 2', 1.5, 'interlude'),
    ('Arc 2',               2,   'arc'),
    ('Arc 2.5',             2.5, 'interlude'),
    ('Arc 3',               3,   'arc'),
    (NULL,                  4,   'arc'),
    (NULL,                  4.5, 'interlude'),
    (NULL,                  5,   'arc'),
    (NULL,                  6,   'arc'),
    (NULL,                  7,   'arc'),
    (NULL,                  8,   'arc'),
    (NULL,                  9,   'arc'),
    (NULL,                  10,  'arc'),
    ('IF route',            99,  'if_route');

-- One list for works and books (D6), in gen 1's order (02).
INSERT INTO core.source_type (name, sort_key) VALUES
    ('Included with LN volume', 1),
    ('Tanpenshuu',              2),
    ('Shouhenshuu',             3),
    ('EX volume',               4),
    ('Standalone novel',        5),
    ('Web novel',               6),
    ('Shop special',            7),
    ('Comic Alive',             8),
    ('Guidebook / Visual book', 9),
    ('Blu-ray bonus',           10),
    ('Manga volume bonus',      11),
    ('Event special',           12),
    ('Other',                   13);

-- Each volume's own book holds its cover and edition (D6). Its source type
-- is "Included with LN volume" (phase 7): gen 1 paired that type with a
-- main volume's book, and a story in that book shares it.
INSERT INTO core.publication (name, source_type_id, number)
SELECT 'Re:Zero Volume ' || n,
       (SELECT id FROM core.source_type WHERE name = 'Included with LN volume'),
       n
  FROM generate_series(1, 46) AS n;

-- A main volume's work has no title (it shows as "Volume N"). Page numbers
-- in the log are the book's own: Volume 2's text starts on page 13 and
-- Volume 3's on page 14 (01).
INSERT INTO core.work (kind, first_text_page, publication_id)
SELECT 'main_volume',
       CASE p.number WHEN 2 THEN 13 WHEN 3 THEN 14 ELSE 1 END,
       p.id
  FROM core.publication p
 WHERE p.name = 'Re:Zero Volume ' || p.number AND p.number BETWEEN 1 AND 46;

INSERT INTO core.main_volume (work_id, number, arc_number)
SELECT w.id, p.number,
       CASE
           WHEN p.number = 1  THEN 1
           WHEN p.number <= 3  THEN 2
           WHEN p.number <= 9  THEN 3
           WHEN p.number <= 15 THEN 4
           WHEN p.number <= 20 THEN 5
           WHEN p.number <= 25 THEN 6
           WHEN p.number <= 33 THEN 7
           WHEN p.number <= 38 THEN 8
           WHEN p.number <= 43 THEN 9
           ELSE 10
       END
  FROM core.work w
  JOIN core.publication p ON p.id = w.publication_id
 WHERE w.kind = 'main_volume';

-- +goose Down
-- Deleting a volume's work removes its main-volume row too (cascade).
DELETE FROM core.work w
 USING core.main_volume mv
 WHERE mv.work_id = w.id AND mv.number BETWEEN 1 AND 46;
DELETE FROM core.publication p
 WHERE p.name = 'Re:Zero Volume ' || p.number AND p.number BETWEEN 1 AND 46;
DELETE FROM core.source_type
 WHERE name IN ('Included with LN volume', 'Tanpenshuu', 'Shouhenshuu', 'EX volume',
                'Standalone novel', 'Web novel', 'Shop special', 'Comic Alive',
                'Guidebook / Visual book', 'Blu-ray bonus', 'Manga volume bonus',
                'Event special', 'Other');
DELETE FROM core.story_period WHERE sort_key IN (0, 1, 1.5, 2, 2.5, 3, 4, 4.5, 5, 6, 7, 8, 9, 10, 99);
DELETE FROM core.arc WHERE number BETWEEN 1 AND 10;
