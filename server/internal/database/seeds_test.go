package database

import (
	"context"
	"testing"

	"github.com/jackc/pgx/v5"
)

// TestTheSeeds: the seeded rows' counts, as the golden page shows them, and
// the facts they hold (phase 7).
func TestTheSeeds(t *testing.T) {
	pool := testPool(t)
	inTx(t, pool, func(tx pgx.Tx) {
		ctx := context.Background()
		counts, err := seedCounts(ctx, tx)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range counts {
			if !c.OK() {
				t.Errorf("%s: %d, want %d", c.Name, c.Got, c.Want)
			}
		}

		// One query per fact; each must be true.
		facts := map[string]string{
			"v3 is Current since 28 Nov 2026, two decimals, v3's formula": `SELECT status = 'current' AND introduced_on = DATE '2026-11-28'
				AND score_decimals = 2 AND formula = 'v3' AND definition LIKE '**Score.**%' FROM core.rubric_version WHERE code = 'v3'`,
			"v2 is Archived, one decimal, v2's formula": `SELECT status = 'archived' AND score_decimals = 1 AND formula = 'v2'
				FROM core.rubric_version WHERE code = 'v2'`,
			"v3's components: Character, World, Reach 0 to 5 (Yield), Craft −3 to +1": `SELECT string_agg(c.code || ' ' || c.min_value || ' ' || c.max_value || ' ' || c.role, ', ' ORDER BY c.position)
				= 'character 0.00 5.00 yield, world 0.00 5.00 yield, reach 0.00 5.00 yield, craft -3.00 1.00 modifier'
				FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id WHERE v.code = 'v3'`,
			"v2's components: Psychology, Lore 0 to 4.5, Delivery −3 to +1": `SELECT string_agg(c.code || ' ' || c.min_value || ' ' || c.max_value || ' ' || c.role, ', ' ORDER BY c.position)
				= 'psychology 0.00 4.50 additive, lore 0.00 4.50 additive, delivery -3.00 1.00 additive'
				FROM core.rubric_component c JOIN core.rubric_version v ON v.id = c.rubric_version_id WHERE v.code = 'v2'`,
			"v3's parts have their items (phase 60), 5 worth of each and −3 to +1 in Craft, and filling them was no edit": `SELECT string_agg(s.code || ' ' || s.items || ' ' || s.below || ' ' || s.above, ', ' ORDER BY s.position)
				= 'character 5 0.00 5.00, world 5 0.00 5.00, reach 5 0.00 5.00, craft 5 -3.00 1.00' AND bool_and(s.note <> '' AND s.version = 1)
				FROM (SELECT c.code, c.position, c.note, c.version, count(*) AS items,
					sum(least(i.worth, 0))::numeric(5,2) AS below, sum(greatest(i.worth, 0))::numeric(5,2) AS above
					FROM core.rubric_item i JOIN core.rubric_component c ON c.id = i.component_id
					JOIN core.rubric_version v ON v.id = c.rubric_version_id WHERE v.code = 'v3'
					GROUP BY c.id) s`,
			"v2's parts have none": `SELECT count(*) = 0 AND bool_and(c.note = '') IS NOT FALSE FROM core.rubric_item i JOIN core.rubric_component c ON c.id = i.component_id
				JOIN core.rubric_version v ON v.id = c.rubric_version_id WHERE v.code = 'v2'`,
			"Volume 2's text starts on page 13, Volume 3's on 14, the rest on 1": `SELECT bool_and(w.first_text_page = CASE mv.number WHEN 2 THEN 13 WHEN 3 THEN 14 ELSE 1 END)
				AND bool_and(w.pages IS NULL AND w.title IS NULL)
				FROM core.main_volume mv JOIN core.work w ON w.id = mv.work_id`,
			"volumes sit in their arcs (01)": `SELECT string_agg(arc_number::text, ',' ORDER BY number)
				= '1,2,2,3,3,3,3,3,3,4,4,4,4,4,4,5,5,5,5,5,6,6,6,6,6,7,7,7,7,7,7,7,7,8,8,8,8,8,9,9,9,9,9,10,10,10'
				FROM core.main_volume`,
			"each volume has its own book, \"Re:Zero Volume N\", included with LN volume": `SELECT bool_and(p.name = 'Re:Zero Volume ' || mv.number AND p.number = mv.number
				AND t.name = 'Included with LN volume' AND p.came_with_volume IS NULL AND p.cover_file_id IS NULL)
				FROM core.main_volume mv JOIN core.work w ON w.id = mv.work_id
				JOIN core.publication p ON p.id = w.publication_id JOIN core.source_type t ON t.id = p.source_type_id`,
			"no arc has a name (names come later)":  `SELECT bool_and(name IS NULL) FROM core.arc`,
			"story periods past Arc 3 have no name": `SELECT bool_and(name IS NULL) FROM core.story_period WHERE sort_key >= 4 AND kind <> 'if_route'`,
			"story periods: kinds in order": `SELECT string_agg(kind, ',' ORDER BY sort_key)
				= 'prequel,arc,interlude,arc,interlude,arc,arc,interlude,arc,arc,arc,arc,arc,arc,if_route' FROM core.story_period`,
			"the 13 source types, in gen 1's order": `SELECT string_agg(name, '|' ORDER BY sort_key)
				= 'Included with LN volume|Tanpenshuu|Shouhenshuu|EX volume|Standalone novel|Web novel|Shop special|Comic Alive|Guidebook / Visual book|Blu-ray bonus|Manga volume bonus|Event special|Other'
				FROM core.source_type`,
			"camps are shown (met), with no first volume": `SELECT bool_and(visibility = 'met' AND first_volume IS NULL AND NOT from_master_list)
				FROM core.entity WHERE kind = 'camp'`,
			"settings: gen 1's defaults": `SELECT journey_start = DATE '2026-07-01' AND planning_pace IS NULL AND stats_from_day = 1
				AND list_density = 'comfortable' AND date_format = 'd MMM yyyy' AND NOT show_all_covers
				AND english_volumes_released = 30 FROM core.settings`,
		}
		for name, q := range facts {
			var ok *bool
			if err := tx.QueryRow(ctx, q).Scan(&ok); err != nil {
				t.Errorf("%s: %v", name, err)
				continue
			}
			if ok == nil || !*ok {
				t.Errorf("not true: %s", name)
			}
		}
	})
}
