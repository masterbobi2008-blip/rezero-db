# What is different on purpose

The comparison of gen 1 and gen 2 (`python -m rezero_jobs compare`, phase 74.1) calls a difference `on purpose` only if a line here names its place **and** its rule finds it to be exactly that case. Everything else is `wrong`. The rules are in `purpose.py`, one small function each. A new line needs a reason a person understands, and a rule as narrow as it can be. A line that matches nothing is told, so that an old one can go.

## What the apps work out (gen 1's sheet and gen 2's cells)
| Where | Rule | Why |
| --- | --- | --- |
| app_Stories · Id | new-id | Gen 2 has its own IDs. Each of gen 1's numbers must stand for one ID and each ID for one number, in every tab. |
| app_Ratings · Rating Id | new-id | The same. |
| app_Ratings · Story Id | new-id | The same. |
| app_Sessions · Id | new-id | The same. |
| app_Sessions · Story Id | new-id | The same. |
| app_Queue · Story Id | new-id | The same. |
| app_Index · Story Id | new-id | The same. |
| app_Chapters · Story Id | new-id | The same. |
| app_Stories · v2 Score | no-v2-score | Gen 1 wrote 0 for a story that was never rated with v2; gen 2 leaves the cell empty. |
| app_Stories · Shift | shift-from-no-v2 | Gen 1 reckoned the Shift from that 0; without a v2 score there is none. |
| app_Meta · Value | pushed-at | When the sheet was written: gen 1's last push and this comparison. |
| app_Chapters · only in gen 1 | volume-not-begun | Gen 1 wrote the chapters of volumes that aren't begun too; gen 2 shows a volume's map once it is begun. |
| app_Chapters · only in gen 2 | library-chapters | The chapters of a story that gen 1 had no map for. They come from the story library (phase 39.2). |
| app_Index · Aliases | loader-aliases | Other names that gen 2's reference loader added (phase 23). Every one of gen 1's is still there. |
| app_Index · only in gen 2 | loader-name | A name in no story that the reference loader added, of a volume that is finished. |

## What the apps hold (gen 1's Excel download and gen 2's database)
| Where | Rule | Why |
| --- | --- | --- |
| Volume · FirstTextPage | seeds-first-page | Gen 1 had none typed; gen 2 keeps the one every new database starts with. |
| SourceBook · only in gen 1 | merged-book | A main volume's book is the volume itself in gen 2 (T3). Its name isn't kept; its date and cover are held to the volume's. |
| RubricComponent · Code | small-letters | Gen 2 writes the short code of a rubric's part in small letters. Its name is held to gen 1's as it is. |
| RatingValue · RubricComponentId | small-letters | The same. |
| ReadingSession · Item | one-spelling | A typed title is one work, however it was typed; the first spelling is kept. |
| QueueItem · Item | one-spelling | The same. |
| ChapterMap · CreatedAt | made-by-the-move | Gen 1 had no date for this map; gen 2's is the day of the move. |
| StoryFile · FileName | first-file-name | The same file attached twice is kept once, with the first name it was given. |
| StoryFile · FileName | file-without-name | Gen 1 had no name for the file; gen 2 calls it `file` with its ending. |
| SyncRun · Status | never-ended | A run that gen 1 never ended counts as failed, and its end is its start. So is one whose end was missing or before its start. |
| SyncRun · FinishedAt | never-ended | The same. |
| Character · Aliases | loader-aliases | Other names that the reference loader added (phase 23). |
| Location · Aliases | loader-aliases | The same. |
| Character · only in gen 2 | loader-row | Names of the master lists that gen 1 didn't have; the reference loader adds them. |
| Location · only in gen 2 | loader-row | The same. |
| ChapterMap · only in gen 2 | loader-row | Chapter maps of the research file that gen 1 didn't have. |
| ChapterEntry · only in gen 2 | loader-row | Their parts. |

## What isn't moved (gen 1's columns and tables)
| Where | Rule | Why |
| --- | --- | --- |
| * · Id | not-moved | Gen 1's numbers only join its own rows. |
| SourceType · SortOrder | not-moved | The order of the 13 source types is the same in every gen 2 database; it is held to gen 1's. |
| QueueItem · Position | not-moved | Gen 2 numbers with gaps; the order itself is held to gen 1's. |
| ReadingSession · CreatedAt | not-moved | When a session was typed. Gen 1's download may not have it; the order of a day's sessions is held to gen 1's. |
| AppSettings · *Folder* | not-moved | Gen 1's folders on the laptop. Gen 2 keeps its files in the private store (D6). |
| StoryFile · StoredName | not-moved | Gen 1's name for the file on the laptop. The file itself is held to gen 2's by its checksum. |
| StoryFile · SizeBytes | not-moved | Worked out from the file itself. |
| StoryFile · AddedAt | not-moved | Gen 2 has no place that shows it. |
| SyncRun · Report | not-moved | Gen 1's reports hold names, and gen 2's list of jobs isn't filtered (T6). They stay in gen 1's backup. |
| SheetLink | not-moved | Gen 2 is linked to a sheet of its own. |
| SheetPullMemory | not-moved | What gen 1's Pull had seen; it holds names. Gen 2's Pull has its own memory. |
| __EFMigrationsHistory | not-moved | Gen 1's own bookkeeping. |
