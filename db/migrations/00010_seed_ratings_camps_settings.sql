-- Seeds 2 (phase 7): rubric v2 and v3 with their components and texts, the
-- five camps, and the settings row.
--
-- * v3's texts are gen 1's, as its Rubric page shows them (docs/gen1-screens,
--   screen 20). v2's own text and its components' definitions exist only in
--   gen 1's data, so they start empty: the move (phase 21) copies gen 1's
--   exact texts for both versions (phase 7). Shown text uses true minus
--   signs (−3.00).
-- * The five camps are rows of data, never values in a check or in code
--   (D8). Bobi has met all five; like gen 1's fixed camp list they are always
--   shown (visibility "met") and have no first volume. Camps Bobi types later
--   ("Other") become camp rows too (D6).
-- * Settings start as gen 1's defaults (02); the move brings Bobi's own.

-- +goose Up
INSERT INTO core.rubric_version (code, name, status, score_decimals, formula, definition, introduced_on) VALUES
    ('v2', 'The Observer''s Refined Index v2', 'archived', 1, 'v2', '', NULL),
    ('v3', 'Sidecontent Rating Index v3', 'current', 2, 'v3',
     E'**Score.** Sort Character, World and Reach from high to low (Top, Mid, Low). Yield = (5×Top + 2×Mid + Low) ÷ 4. Score = Yield + Craft, floored at 0, capped at 10, shown to two decimals.\n\n'
     || E'**Craft.** Execution, −3.00 to +1.00. Negative values are the trope-share, out-of-character and fanservice penalties. Translation quality never counts.\n\n'
     || E'**Worth it.** No only when Craft ≤ −2 and Yield < 3; Yes in every other case.',
     DATE '2026-11-28');

INSERT INTO core.rubric_component (rubric_version_id, code, name, min_value, max_value, role, definition, position)
SELECT v.id, c.code, c.name, c.min_value, c.max_value, c.role, c.definition, c.position
  FROM core.rubric_version v
  JOIN (VALUES
    ('v2', 'psychology', 'Psychology', 0,  4.5, 'additive', '', 0),
    ('v2', 'lore',       'Lore',       0,  4.5, 'additive', '', 1),
    ('v2', 'delivery',   'Delivery',   -3, 1,   'additive', '', 2),
    ('v3', 'character',  'Character',  0,  5,   'yield',
     'Items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Focus, Interiority, New (canon), Pressure, Origin. Plus Substance: −0.25 + 0.5 × page share.', 0),
    ('v3', 'world',      'World',      0,  5,   'yield',
     'Items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Detail, Explained, New (canon), History, Rules. Plus Substance: −0.25 + 0.5 × page share.', 1),
    ('v3', 'reach',      'Reach',      0,  5,   'yield',
     'Items weighted 0.50 / 0.75 / 1.00 / 1.25 / 1.50: Anchored, Linked, Bridges, Reframes, Required (all but Anchored need canon). Plus Substance: −0.25 + 0.5 × page share.', 2),
    ('v3', 'craft',      'Craft',      -3, 1,   'modifier',
     'Amplified +0.5, Elevated +0.5 (needs Amplified), trope share −2 × share (max −1.0), out of character −1.0, fanservice premise −1.0.', 3)
  ) AS c (version_code, code, name, min_value, max_value, role, definition, position)
    ON c.version_code = v.code;

INSERT INTO core.entity (kind, name, visibility) VALUES
    ('camp', 'Emilia',    'met'),
    ('camp', 'Crusch',    'met'),
    ('camp', 'Felt',      'met'),
    ('camp', 'Priscilla', 'met'),
    ('camp', 'Anastasia', 'met');

INSERT INTO core.settings (journey_start, stats_from_day, list_density, date_format, english_volumes_released)
VALUES (DATE '2026-07-01', 1, 'comfortable', 'd MMM yyyy', 30);

-- +goose Down
DELETE FROM core.settings;
DELETE FROM core.entity
 WHERE kind = 'camp' AND name IN ('Emilia', 'Crusch', 'Felt', 'Priscilla', 'Anastasia');
-- Deleting a version removes its components (cascade).
DELETE FROM core.rubric_version WHERE code IN ('v2', 'v3');
