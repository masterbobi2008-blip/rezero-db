"""``backup fetch`` (phase 73, D9 W3): the laptop's own copies of the backups.

It asks the app which backups there are, with a key of its own, and takes the ones the
folder doesn't have, and once each every file they name::

    <folder>/production/20261230T230512Z-daily.zip
    <folder>/files/<sha256>.jpg

A file is called what it is only once its checksum is right; until then it ends with
``.part``. Nothing of Bobi's is ever deleted or overwritten, and it can run any number of
times. **The folder is a full copy of the app's data**: names later volumes hold are in
it, so this prints counts, times and codes and never opens anything but a backup's own
list of files.
"""

from __future__ import annotations

import hashlib
import json
import re
import urllib.parse
import zipfile
from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Any

import requests

from rezero_jobs.api import ApiError, Asker
from rezero_jobs.backup import NAME

_TIMEOUT = (10, 120)
_CHUNK = 256 * 1024
_SHA = re.compile(r"[0-9a-f]{64}")
_EXTENSION = re.compile(r"\.[a-z0-9]{1,5}")
_LIST_AT_MOST = 50 * 1000 * 1000


class FetchError(Exception):
    """A short code only."""


def folder_from(text: str) -> Path:
    """The folder to fill. Inside a repository only ``data/`` will do: git never sees it."""
    folder = Path(text)
    if not text or not folder.is_absolute():
        raise FetchError("fetch.no_folder")
    folder = folder.resolve()
    for above in (folder, *folder.parents):
        if (above / ".git").exists():
            inside = folder.relative_to(above).parts
            if not inside or inside[0] != "data":
                raise FetchError("fetch.folder_in_repository")
            break
    return folder


@dataclass
class Got:
    """What one run did."""

    backups: int = 0
    new: int = 0
    files: int = 0
    new_files: int = 0
    size: int = 0
    newest: str = ""
    trouble: tuple[str, ...] = ()


class Source:
    """The app: its list with ``Asker``, the bytes from the jobs service beside it."""

    def __init__(self, asker: Asker, files_at: str, key: str, session: requests.Session) -> None:
        self.asker = asker
        self._at = files_at
        self._key = key
        self._session = session

    def __repr__(self) -> str:  # the key never shows
        return "Source(...)"

    def pieces(self, path: str) -> Iterator[bytes]:
        """The bytes of one download; the app says no with a code."""
        try:
            with self._session.get(
                self._at + path,
                headers={"x-backup-key": self._key, "user-agent": "rezero-backup"},
                timeout=_TIMEOUT,
                stream=True,
                allow_redirects=False,
            ) as answer:
                if answer.status_code != 200:
                    raise FetchError(f"fetch.http_{answer.status_code}")
                yield from answer.iter_content(_CHUNK)
        except requests.RequestException:
            raise FetchError("fetch.unreachable") from None


def source_from(env: Mapping[str, str], session: requests.Session | None = None) -> Source:
    """The app's address and key. On the laptop's own app the two services have two
    ports."""
    base = env.get("BACKUP_API_URL", "http://127.0.0.1:8080").rstrip("/")
    key = env.get("BACKUP_FETCH_KEY", "")
    if len(key) < 32:
        raise FetchError("fetch.no_key")
    session = session or requests.Session()
    asker = Asker(base, {"x-backup-key": key}, session=session)
    local = urllib.parse.urlsplit(base).hostname in {"127.0.0.1", "localhost"}
    files_at = "http://127.0.0.1:8082" if local else base
    return Source(asker, files_at + "/api/v1/jobs", key, session)


def _checksum(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _take(pieces: Iterator[bytes], to: Path, size: int, sha256: str) -> None:
    """Writes a download beside its place and gives it its name once it is right."""
    to.parent.mkdir(parents=True, exist_ok=True)
    part = to.with_name(to.name + ".part")
    digest, length = hashlib.sha256(), 0
    with part.open("wb") as file:
        for piece in pieces:
            length += len(piece)
            if length > size:
                break
            digest.update(piece)
            file.write(piece)
    if length != size or digest.hexdigest() != sha256:
        raise FetchError("fetch.bad_checksum")
    if to.exists():  # never overwritten
        raise FetchError("fetch.already_there")
    part.rename(to)


def _named(path: Path) -> list[Mapping[str, Any]]:
    """The files a backup lists; nothing else of it is read."""
    try:
        with zipfile.ZipFile(path) as zipped:
            if zipped.getinfo("backup.json").file_size > _LIST_AT_MOST:
                raise FetchError("fetch.bad_backup")
            files = json.loads(zipped.read("backup.json"))["files"]
            return [
                {"size": int(one["size"]), "sha256": one["sha256"], "end": _ending(one["key"])}
                for one in files
                if _SHA.fullmatch(one["sha256"])
            ]
    except KeyError, TypeError, ValueError, zipfile.BadZipFile:
        raise FetchError("fetch.bad_backup") from None


def _ending(key: str) -> str:
    end = PurePosixPath(key).suffix.lower()
    return end if _EXTENSION.fullmatch(end) else ""


def fetch(source: Source, folder: Path, say: Callable[[str], None]) -> Got:
    """Takes what the folder doesn't have, the newest backup first. Trouble with one
    backup doesn't stop the next."""
    got = Got()
    try:
        there = source.asker.stored()
    except ApiError as exc:
        raise FetchError(str(exc)) from None
    trouble: list[str] = []
    for row in there:
        found = NAME.fullmatch(str(row["name"]))
        if found is None or not _SHA.fullmatch(str(row["sha256"])):
            trouble.append("fetch.bad_answer")
            continue
        to = folder / found[1] / str(row["name"]).rpartition("/")[2]
        try:
            _backup(source, row, to, got)
            _files(source, folder, to, got)
            if not row["onLaptop"]:
                source.asker.arrived(str(row["id"]))
        except FetchError as exc:
            trouble.append(f"{found[2]}: {exc}")
        except ApiError as exc:
            trouble.append(f"{found[2]}: {exc}")
        except OSError as exc:  # a full disk, a folder that went away
            trouble.append(f"{found[2]}: fetch.disk_{exc.errno}")
        else:
            got.backups += 1
            got.newest = max(got.newest, found[2])
    got.trouble = tuple(trouble)
    for line in trouble:
        say(line)
    return got


def _backup(source: Source, row: Mapping[str, Any], to: Path, got: Got) -> None:
    size, sha256 = int(row["size"]), str(row["sha256"])
    if to.exists():
        if to.stat().st_size != size or _checksum(to) != sha256:
            raise FetchError("fetch.changed_on_the_laptop")
        return
    _take(source.pieces(f"/backups/{row['id']}"), to, size, sha256)
    got.new += 1
    got.size += size


def _files(source: Source, folder: Path, backup: Path, got: Got) -> None:
    listed = _named(backup)
    for one in listed:
        to = folder / "files" / f"{one['sha256']}{one['end']}"
        if to.exists() and to.stat().st_size == one["size"]:
            continue
        _take(source.pieces(f"/files/{one['sha256']}"), to, one["size"], one["sha256"])
        got.new_files += 1
        got.size += one["size"]
    got.files = max(got.files, len(listed))
