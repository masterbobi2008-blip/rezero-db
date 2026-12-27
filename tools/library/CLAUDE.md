# tools/library/: Python code rules

The library tool (phase 38.1): prepares the story library on the laptop. It cuts the omnibus into pieces and checks the full list and its matches against them (phase 38.2); phase 38.3 adds the PDFs. The root `CLAUDE.md` and `docs/GEN2-DECISIONS.md` (D18) still apply, above all the spoiler rules. Where the sources come from and the cutting rules: `docs/design/library-pdf/library-sources.md`. How Bobi runs it: `docs/runbook.md`, "The library tool".

## The tool sees everything: it must print nothing from it
The omnibus holds the whole series, and the file names inside it are titles too. **Claude never opens, lists, prints or searches `data/sealed/`** (not `data/sealed/library/`, and not what the tool writes there), never runs the tool on the real file (except in the run of phases 38.2 to 39.2, as the root `CLAUDE.md` says), and builds and tests only against the made-up book (`library fake`, `rezero_library/fake.py`).
- **Everything printed goes through `safe.say`** (or `say_error`). It refuses a line holding `CANARY#`. Never `print`, `logging`, `warnings` output, `traceback` or `repr` of a value (ruff's `T20` bans `print`).
- **What may be printed:** counts, piece and story numbers, contents-entry and document numbers, short codes and words the tool's own source holds (a fixed list of element names for the notes). Never a title, a file or folder name from inside a book, a line of text, an attribute's value or an exception's message.
- **An error is a `LibraryError(code, entry, document)`.** **Always `raise LibraryError(...) from None`** inside an `except`, because the original error's text quotes the path or the text.
- **Never format an exception into text** except a `LibraryError`'s own. A crash prints only the stage and the exception's class name (`safe.install_excepthook`, `main`'s last handler). No traceback, no `--verbose`, no debug flag.
- **Test data is made up, with `CANARY#` in every title, file name and text** (except the few titles the rules compare word for word). `tests/test_safe_output.py` runs every command and every error code and searches everything printed; `test_every_error_code_has_a_case` fails on a new code without a case.
- No name, event or place from a volume Bobi hasn't read, anywhere (code, comments, tests, docs). The spoiler guard checks every commit; never skip it.

## Layout (`src/rezero_library/`)
- `cli.py`: the commands `inspect`, `split`, `match`, `fake`. Exit codes: 0 fine, 2 a refusal or a bad file, 3 unexpected, 130 interrupted.
- `safe.py`: `LibraryError`, the printer, the crash line.
- `markup.py`: XHTML and XML read with `html.parser`, keeping each element's place, so copies change only the links. `epub.py`: the zip (opened read-only), the reading order and the contents list, and `resolve` (a link never leaves the book).
- `rules.py`: **pure code**: the piles, the one-work headings, the labels and the pieces. A rule changes here and in `library-sources.md` together.
- `refs.py`: what each link and picture points at. `notes.py`: cutting one note out of the Notes document.
- `cut.py`: the one code path of `inspect` and `split` (only the writer differs). `report.py`: the printed counts beside the expected ones.
- `output.py`: the temporary folder, the swap, and the check that a folder to be replaced is the tool's own.
- `shelf.py` (38.2): reads the cut pieces back, `omnibus/` and `extra/` as one set. `listing.py`: reads `list.json` and finds everything in it that doesn't fit (**it never compares titles**; the matching was done in the planning chat). `matching.py`: the counts beside the expected ones.
- `fake.py`: the made-up book. `fake_library.py`: a whole made-up library folder (`library fake OUTDIR --library`).

## Decisions the code keeps
- **Every output name is made by the tool** (`0001/`, `01.xhtml`, `picture-01.png`, the extension from the media type). Nothing from inside a book ever names a file.
- **The omnibus is only read.** The tool replaces only its own `omnibus/` folder (an `index.json` with `made_by`).
- **The same input gives the same bytes:** no clock, no randomness, no order taken from a set.
- **A link that can't be kept is taken out** (its text stays) and counted; a broken one is counted and reported with its piece number.
- **The index records facts and decides nothing** about duplicates, placement or matching (38.2).
- **`extra/` and `list.json` are the planning chat's:** the tool only reads them, and `split` never touches them.
- **The list grows.** Every command must work with a newer one; a story's number never changes.

## Tooling
- **Python 3.15** and **uv** (its own uv project, like `tools/move/`). Run from `tools/library/`, or from the root with `uv run --project tools/library library …`.
- **The standard library only.** **A new module needs Bobi's OK first**, with its licence and why. Dev tools are the move tool's, at the same exact versions, with the committed `uv.lock` and the 7-day wait.
- **ruff** (`uv run ruff check .`, `uv run ruff format --check .`), **mypy** strict (`uv run mypy`), **pytest** (`uv run pytest -q`). CI runs all four in the Python job.
