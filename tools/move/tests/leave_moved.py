"""Leaves a moved database behind (phase 74.1): for CI's proof of the comparison, which
belongs to ``jobs/``. The made-up backup goes into a folder and through the real move, as
its own login, into the database ``MOVE_DATABASE_URL`` names. The Blob store is made up.

    uv run python -m tests.leave_moved FOLDER
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

from rezero_move import blob, cli, fake
from tests import fakeblob


def main(folder: str) -> int:
    world, _ = fake.make_world()
    for volume in world["Volume"]:
        del volume["Unused"]  # gen 1 has no such column, and the comparison names every one
    fake.write_backup(Path(folder), world)
    with fakeblob.serving() as store, tempfile.TemporaryDirectory() as reports:
        os.environ[blob.TOKEN_VARIABLE] = store.token
        blob.BASE_URL = store.url
        return cli.main(["run", folder, "--report-dir", reports])


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
