"""Leaves a moved database behind (phase 74.1): for CI's proof of the comparison, which
belongs to ``jobs/``. The made-up backup goes into a folder and through the real move, as
its own login, into the database ``MOVE_DATABASE_URL`` names. The Blob store is made up.

    uv run python -m tests.leave_moved FOLDER [--check] [--production]

A folder that is already filled is moved as it is, and what stands after it goes to the
move: the rehearsal of the switch (``jobs/tests/test_switch.py``) runs the same folder
again as the evening does. ``LEAVE_FILES`` names a folder for what the store was given.
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

from rezero_move import blob, cli, fake
from tests import fakeblob


def main(folder: str, *more: str) -> int:
    if not (Path(folder).is_dir() and any(Path(folder).iterdir())):
        world, _ = fake.make_world()
        for volume in world["Volume"]:
            del volume["Unused"]  # gen 1 has no such column, and the comparison names every one
        fake.write_backup(Path(folder), world)
    with fakeblob.serving() as store, tempfile.TemporaryDirectory() as reports:
        os.environ[blob.TOKEN_VARIABLE] = store.token
        blob.BASE_URL = store.url
        code = cli.main(["run", folder, "--report-dir", reports, *more])
        if files := os.environ.get("LEAVE_FILES"):
            for name, data in store.blobs.items():
                (Path(files) / name.replace("/", "+")).write_bytes(data)
        return code


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
