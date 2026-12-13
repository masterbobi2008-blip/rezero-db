# Phase 16 brief: design concept 3, "spirit lights through the year"

Written 13 Dec 2026 in a planning chat, for the Claude Code session of phase 16. Read `GEN2-DECISIONS.md` (G6 and its phase 14 and 15 notes) and `docs/phase-notes/14.md` and `15.md` first: concept 3 is built the same way as concepts 1 and 2.

## What changed
- **The codex is dropped.** Bobi chose a new third direction in the planning chat on 12–13 Dec 2026. Concept 3 replaces the codex in phase 16; the phase number and its place in the roadmap stay the same.
- **Where it came from:** two directions were sketched, "the year landscape" (a countryside that changes with the season and the time of day) and "spirit lights" (a dark forest where everything you've read glows). Bobi asked for a blend: **spirit lights' look and colours, under a painted scene that changes with the season and the time of day.**
- **Build it like the others:** a clickable Home at `/concept/3`, behind sign-in, in no menu, linked from Home's last line and from the other concepts' headers; the shared made-up samples (`web/src/pages/concepts/`); Dark only; its own folder and stylesheet, so it can be deleted if it isn't picked.
- **After phase 16** Bobi compares the atlas, the observatory and this one and picks, as planned; the pick goes in `docs/design/`.
- **Record it** in `GEN2-DECISIONS.md` under G6 as "Phase 16 (Bobi's picks)", and settle the open questions at the end of this brief with Bobi before building.

## The idea
The top of Home is a **painted scene**. Below it is the calm, dark **spirit-lights deck**. The scene is one of **twelve**: four seasons, three times of day (morning, day, evening and night). **Each season has its own place**, and within a season each time of day is its own view. The scene follows the real calendar and the time in Sofia, so the app looks different at 8 in the morning than at night, and different in December than in July. Bobi's journey year started in summer (1 Jul 2026) and ends in summer (the day-365 recap, 30 Jun 2027), so the scenes go all the way round with it.

## The twelve scenes
Rough sketches are in `docs/design/sketches/`: open them in a browser. They are **simple shapes for mood, colour and composition**, not finished art. Make them richer and more painterly (layers, depth, softer edges), but keep each scene's subject, palette and its one kind of motion. Each sketch also shows the greeting and a strip of the deck under the scene.

| # | Scene | What it shows | Its motion and light |
| --- | --- | --- | --- |
| 1 | Spring morning: an orchard in blossom | White and pink fruit trees on a hillside, low sun, a stone path, bushes | Petals drifting |
| 2 | Spring day: a meltwater waterfall | Fresh lime-green beech trees, a full waterfall into a pool, violet and yellow flowers, bushes, a faint rainbow | The falling water, sparkling spray |
| 3 | Spring evening: rain clearing over the fields | Yellow rapeseed fields after rain, a track lined with trees on both sides, puddles mirroring a pink and gold sunset | Drops falling from leaves and glinting |
| 4 | Summer morning: mist on the river | A broadleaf forest in front, mist over the meadow and river, the sun rising behind a hazy mountain | Mist drifting, dew glinting |
| 5 | Summer day: the full valley | Broadleaf trees framing the front, a lush meadow with flowers, a bright river, a forested mountain, tall clouds; the most vivid scene | Cloud shadows sliding over the meadow, sparkles on the river |
| 6 | Summer evening: fireflies at the riverbank | Last light behind the mountain, violet to deep-blue sky, first stars, tree silhouettes, the river reflecting | Fireflies over the grass. **Bobi: "spot on"; keep it as it is.** |
| 7 | Autumn morning: a foggy beech forest | Inside the forest, fog between grey trunks, sunbeams, a copper carpet of leaves | Beams shifting slowly, single leaves falling |
| 8 | Autumn day: a mountain lake in full colour | Hazy hills in layers, two rows of trees mirrored in a still lake, a big red maple in front. **Real tree shapes, each kind different:** gold birches (white trunks, tall narrow crowns), red maples (lobed crowns), orange beeches (broad domes), dark layered pines | Ripples breaking the reflection, leaves floating |
| 9 | Autumn evening: a harvest moon over the vineyards | Rolling vineyard hills in rust and purple, a large orange moon, a lone walnut tree, mist in the hollows | The moon rising a little, leaves glowing like embers as they fall |
| 10 | Winter morning: first snow on the pines | A quiet spruce forest after a night of snow, pink and blue dawn, deer tracks across a clearing, pines on both sides | Light snow, sparkles on the snow |
| 11 | Winter day: light snow over a frozen river | **No trees.** A clear pale-blue sky, a soft winter sun, snowy hills, a frozen river with dark open water, light snowfall in three depths | The snowfall, near flakes bigger and faster |
| 12 | Winter night: under the northern stars | Deep night, a faint Milky Way band, many stars, the Big Dipper and a bright North Star, a snowfield, one cabin with a warm window | Twinkling stars, sparkles on the snow, the window flickering |

All twelve are pure nature: nothing from the story's world, no official art, no photos. They are drawn in SVG by hand.

## The deck: the spirit-lights look
- **Colours** (starting values; phase 17 turns the chosen concept into tokens):
  - ground (deep pine) `#13241F`; moss `#2E4A3D`; thread track `#24392F`
  - spirit pale `#CDEEDD`: lit things and the main button
  - ember `#F0C86A`: the reading thread and the current item
  - text `#E4F3EA`, secondary `#C3DDD1`, muted `#8FB3A3`
- **Fonts:** Spectral (300 for the greeting, 400 for headings) and Atkinson Hyperlegible for the rest. Both are free (SIL Open Font License). Bundle the font files with the concept, as phase 15 did with Space Grotesk; the sketches load them from Google Fonts only for viewing.
- **The pieces:**
  - **The greeting** over the scene, large Spectral light, "Good morning / afternoon / evening, Bobi". Each scene sets its own text colour (dark on bright skies, light on dark ones), measured against the brightest part of the sky behind it.
  - **Now reading:** the title, the chapter line, and progress as a **thin thread of warm light** with a glowing dot at the current page.
  - **Log reading:** a pale-mint pill button.
  - **Your shelf:** **spines (the backs of the books)** for the finished volumes, and the current one outlined in ember. **Volumes not reached show nothing at all:** no placeholder, no count, no gap.
  - **This week:** seven small lights; a day with pages is lit.
  - **Up next** and **Queue finishes**, as in the other concepts.
- **The scene meets the deck** by fading into the deep pine at its bottom edge.
- **The page transition:** as in the other concepts, one page to step into. A spine on the shelf grows into the header of a stand-in "Volume N" page.

## Motion
- **Each scene has one ambient motion:** slow loops, built from several layers at different speeds, never pulling the eye. If it does, it's too strong.
- **The deck stays calm:** a short entrance, the reading thread filling, the week's lights coming on. Nothing moves for decoration on the deck.
- **The device's reduce-motion setting wins:** every animation and page transition off, as in phases 14 and 15. The scene is decoration, hidden from screen readers.
- Animate `transform` and `opacity` wherever possible.

## Choosing the scene
- **Season by date** (proposal, confirm with Bobi): March–May spring, June–August summer, September–November autumn, December–February winter.
- **Time by Sofia time** (proposal, confirm with Bobi): morning 05:00–11:59, day 12:00–17:59, evening and night 18:00–04:59. The greeting uses the same split.
- **The Sofia date and time** come from the existing time and format code, never worked out in a page.
- **For the concept, a scene switch** like the sample switch, kept in the address, for example `?scene=spring-morning`, plus **Now**, which picks by the real date and time. Bobi needs to see all twelve on both devices.

## Rules that still apply
- **No spoilers:** the shared made-up samples, no volume above 6, and the test that checks it. A design can spoil too, which is why the scenes are only nature.
- **Free only:** no paid assets, images or fonts.
- **Its own folder** (`web/src/pages/concept3/`) and stylesheet, colours as variables, so phase 17 can take tokens and the concept can be deleted cleanly.
- **Contrast measured** as in phases 14 and 15, including the greeting over every scene.
- **Weight:** load only the current scene (one SVG per scene, imported on demand), and report the sizes.
- **Phone (S26):** the scene band is shorter on the phone, cropped so each scene's focal point stays in view. The sketches are laptop width (scene 1200 × 520).

## Open questions: settle with Bobi before building
1. **Season dates:** switch on the 1st of the month as above, or blend gradually near the changes?
2. **Time of day:** are the hours above right? After midnight, the evening scene or a darker night version of it?
3. **The shelf spines:** their look. It has to be our own design, not the real books' colours.
4. **Motion:** may concept 3 use the Motion module (already in for concept 2), or CSS and View Transitions only?

## Where the sketches came from
Two design canvases in Bobi's Claude account (private, so only he can open them):
- the twelve scenes: https://claude.ai/artifact/A3iXMECkEECPot6vi341yR
- the two earlier directions, phone and laptop: https://claude.ai/artifact/2WP6j4DLTWQHpwfXEMppDs

The files in `docs/design/sketches/` are copies of the twelve scenes as of 13 Dec 2026, with Bobi's feedback applied.
