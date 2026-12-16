"""The Blob client against a made-up store on the loopback address (phase 22).

No real store, no real token, no network beyond 127.0.0.1. The token carries a
canary in the tests that check it never shows.
"""

from __future__ import annotations

import json
import socket
from collections.abc import Callable
from pathlib import Path

import pytest

from rezero_move import blob, cli, files, pipeline, safe
from rezero_move.files import FileInfo
from rezero_move.plan import Plan
from rezero_move.safe import MoveError

from . import fakeblob
from .fakeblob import FakeBlob


def info(key_seed: str, size: int = 10) -> FileInfo:
    return FileInfo(
        entry=f"covers/{key_seed}.webp",
        purpose="cover",
        sha256=(key_seed * 64)[:64],
        size=size,
        content_type="image/webp",
        extension="webp",
        width=1,
        height=1,
    )


def reads(data: dict[str, bytes]) -> Callable[[FileInfo], bytes]:
    return lambda i: data[i.sha256[0]]


def client(store: FakeBlob) -> blob.Blob:
    return blob.Blob(store.token, store.url, sleep=lambda _seconds: None)


def test_a_file_is_put_privately_under_exactly_its_name(store: FakeBlob) -> None:
    client(store).put("gen1/cover/abc.webp", b"made-up bytes", "image/webp")
    assert store.blobs == {"gen1/cover/abc.webp": b"made-up bytes"}
    assert store.types == {"gen1/cover/abc.webp": "image/webp"}
    method, path, headers = store.calls[0]
    assert (method, path.split("?")[0]) == ("PUT", "/api/blob/")
    assert "pathname=gen1%2Fcover%2Fabc.webp" in path
    assert headers["authorization"] == f"Bearer {store.token}"
    assert headers["x-api-version"] == "13"
    assert headers["x-vercel-blob-access"] == "private"
    assert headers["x-add-random-suffix"] == "0"
    assert headers["x-allow-overwrite"] == "0"
    assert headers["x-vercel-blob-store-id"] == "teststore"


def test_listing_follows_the_cursor_through_every_page(store: FakeBlob) -> None:
    store.page_size = 2
    for n in range(5):
        store.blobs[f"gen1/cover/{n}"] = b"x" * (n + 1)
    assert client(store).sizes() == {f"gen1/cover/{n}": n + 1 for n in range(5)}
    assert sum(1 for method, _, _ in store.calls if method == "GET") == 3


def test_only_the_files_the_store_lacks_are_uploaded(store: FakeBlob) -> None:
    a, b, c = info("a"), info("b"), info("c")
    data = {"a": b"aaaaaaaaaa", "b": b"bbbbbbbbbb", "c": b"cccccccccc"}
    store.blobs[a.key] = data["a"]
    uploads = {a.key: a, b.key: b, c.key: c}
    done = blob.sync(client(store), uploads, reads(data), rehearsal=False)
    assert (done.already, done.sent, done.bytes_sent) == (1, 2, 20)
    assert set(store.blobs) == set(uploads)
    assert store.puts == 2
    again = blob.sync(client(store), uploads, reads(data), rehearsal=False)
    assert (again.already, again.sent) == (3, 0)
    assert store.puts == 2  # a re-run uploads nothing


def test_a_rehearsal_lists_and_counts_but_uploads_nothing(store: FakeBlob) -> None:
    a = info("a")
    done = blob.sync(client(store), {a.key: a}, reads({"a": b"x" * 10}), rehearsal=True)
    assert (done.already, done.sent) == (0, 1)
    assert store.puts == 0
    assert store.blobs == {}
    assert [m for m, _, _ in store.calls] == ["GET"]


def test_a_blob_of_the_same_name_and_another_size_is_never_overwritten(store: FakeBlob) -> None:
    a = info("a", size=10)
    store.blobs[a.key] = b"short"  # the name holds the checksum, so this one is damaged
    with pytest.raises(MoveError) as caught:
        blob.sync(client(store), {a.key: a}, reads({"a": b"x" * 10}), rehearsal=False)
    assert caught.value.code == "blob.size_mismatch"
    assert store.puts == 0


def test_the_free_allowance_stops_the_run_before_anything_is_uploaded(
    store: FakeBlob, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(blob, "ALLOWANCE_BYTES", 25)
    store.blobs["gen1/cover/older"] = b"x" * 10
    a, b = info("a"), info("b")
    with pytest.raises(MoveError) as caught:
        blob.sync(client(store), {a.key: a, b.key: b}, reads({"a": b"x" * 10, "b": b"y" * 10}),
                  rehearsal=False)  # fmt: skip
    assert caught.value.code == "blob.allowance"
    assert store.puts == 0


def test_an_error_is_the_status_and_vercels_code_never_its_message(store: FakeBlob) -> None:
    body = json.dumps({"error": {"code": "store_suspended", "message": "CANARY#5 names"}})
    store.failures.append((403, body, {}))
    with pytest.raises(MoveError) as caught:
        client(store).sizes()
    assert str(caught.value) == "blob.http_403.store_suspended"
    store.failures.append((500, "<html>CANARY#6</html>", {}))
    with pytest.raises(MoveError) as caught:
        client(store).sizes()
    assert str(caught.value) == "blob.http_500.unknown"
    odd = json.dumps({"error": {"code": "Not A Code CANARY#7"}})
    store.failures.append((400, odd, {}))
    with pytest.raises(MoveError) as caught:
        client(store).sizes()
    assert str(caught.value) == "blob.http_400.unknown"


def test_a_rate_limited_call_waits_once_and_tries_again(store: FakeBlob) -> None:
    slept: list[float] = []
    store.failures.append((429, "{}", {"retry-after": "7"}))
    found = blob.Blob(store.token, store.url, sleep=slept.append).sizes()
    assert found == {}
    assert slept == [7.0]
    store.failures.extend([(429, "{}", {}), (429, "{}", {})])
    with pytest.raises(MoveError) as caught:
        blob.Blob(store.token, store.url, sleep=slept.append).sizes()
    assert caught.value.code == "blob.http_429.unknown"  # only one retry


def test_a_wrong_token_is_a_403_code(store: FakeBlob) -> None:
    wrong = blob.Blob("vercel_blob_rw_teststore_otherSecret", store.url)
    with pytest.raises(MoveError) as caught:
        wrong.sizes()
    assert caught.value.code == "blob.http_403.forbidden"


def test_a_redirect_is_not_followed_so_the_token_stays_put(store: FakeBlob) -> None:
    store.failures.append((302, "", {"location": "http://127.0.0.1:1/elsewhere"}))
    with pytest.raises(MoveError) as caught:
        client(store).sizes()
    assert caught.value.code == "blob.http_302.unknown"
    assert len(store.calls) == 1


def test_a_store_that_cannot_be_reached_names_only_the_kind_of_failure() -> None:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    nobody = blob.Blob(fakeblob.TOKEN, f"http://127.0.0.1:{port}/api/blob")
    with pytest.raises(MoveError) as caught:
        nobody.sizes()
    assert caught.value.code == "blob.unreachable.URLError.ConnectionRefusedError"


def test_an_answer_that_is_not_what_was_asked_for_is_one_code(store: FakeBlob) -> None:
    store.failures.append((200, "not json CANARY#8", {}))
    with pytest.raises(MoveError) as caught:
        client(store).sizes()
    assert caught.value.code == "blob.bad_answer"
    store.failures.append((200, json.dumps({"pathname": "somewhere/else"}), {}))
    with pytest.raises(MoveError) as caught:
        client(store).put("gen1/cover/x.webp", b"x", "image/webp")
    assert caught.value.code == "blob.bad_answer"


@pytest.mark.parametrize(
    "address",
    ["http://example.invalid/api/blob", "ftp://127.0.0.1/api/blob", "file:///etc/passwd"],
)
def test_only_https_is_used_except_on_the_laptops_own_address(address: str) -> None:
    with pytest.raises(MoveError) as caught:
        blob.Blob(fakeblob.TOKEN, address)
    assert caught.value.code == "blob.bad_address"


def test_a_token_that_is_not_a_blob_token_is_refused_and_never_shown() -> None:
    for bad in ("", "not a token CANARY#9", "vercel_blob_rw__x", "vercel_blob_ro_store_x"):
        with pytest.raises(MoveError) as caught:
            blob.Blob(bad)
        assert caught.value.code == "blob.bad_token"
        assert safe.CANARY not in str(caught.value)


def test_the_token_never_shows_in_a_repr_or_an_error(store: FakeBlob) -> None:
    secret = f"vercel_blob_rw_teststore_{safe.CANARY}1"
    store.token = secret
    here = blob.Blob(secret, store.url)
    assert secret not in repr(here)
    assert safe.CANARY not in repr(here)
    store.failures.append((403, json.dumps({"error": {"code": "forbidden"}}), {}))
    with pytest.raises(MoveError) as caught:
        here.sizes()
    assert safe.CANARY not in str(caught.value)


def test_the_token_comes_from_the_environment_only(
    store: FakeBlob, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert blob.from_environment({blob.TOKEN_VARIABLE: store.token}).sizes() == {}
    monkeypatch.delenv(blob.TOKEN_VARIABLE)
    with pytest.raises(MoveError) as caught:
        blob.from_environment({})
    assert caught.value.code == "blob.no_token"
    with pytest.raises(MoveError) as caught:
        blob.from_environment({blob.TOKEN_VARIABLE: "  "})
    assert caught.value.code == "blob.no_token"


def test_quote_marks_around_the_token_are_ignored(store: FakeBlob) -> None:
    for wrapped in (f'"{store.token}"', f"'{store.token}'", f' "{store.token}" '):
        assert blob.from_environment({blob.TOKEN_VARIABLE: wrapped}).sizes() == {}
    with pytest.raises(MoveError) as caught:
        blob.from_environment({blob.TOKEN_VARIABLE: '""'})
    assert caught.value.code == "blob.no_token"


# ---- the command line's own step ----------------------------------------------------------


def plan_for(backup: Path) -> tuple[Plan, pipeline.Inputs]:
    from rezero_move import seeds

    from .conftest import counter_ids

    inputs = pipeline.read_inputs(backup)
    plan, _ = pipeline.plan_and_report(inputs, seeds.standard(counter_ids()), counter_ids())
    assert plan is not None
    return plan, inputs


def test_the_runs_file_step_uploads_what_the_plan_names(backup: Path, store: FakeBlob) -> None:
    plan, inputs = plan_for(backup)
    counts = cli._store_files(plan, inputs, rehearsal=False)
    assert counts == {
        "already in Blob": 0,
        "uploaded now": 4,
        "bytes added": sum(i.size for i in plan.uploads.values()),
        "bytes in the store before": 0,
    }
    assert set(store.blobs) == set(plan.uploads)
    for key, info_ in plan.uploads.items():
        assert store.blobs[key] == files.read_entry(inputs.zip_path, info_)
    assert all(key.startswith("gen1/") for key in store.blobs)
    again = cli._store_files(plan, inputs, rehearsal=False)
    assert (again["already in Blob"], again["uploaded now"]) == (4, 0)
    assert store.puts == 4


def test_a_rehearsals_file_step_uploads_nothing(backup: Path, store: FakeBlob) -> None:
    plan, inputs = plan_for(backup)
    counts = cli._store_files(plan, inputs, rehearsal=True)
    assert counts["would upload"] == 4
    assert counts["bytes it would add"] > 0
    assert store.puts == 0


def test_with_nothing_to_upload_no_token_is_needed(
    backup: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    plan, inputs = plan_for(backup)
    plan.uploads.clear()
    monkeypatch.delenv(blob.TOKEN_VARIABLE, raising=False)
    assert cli._store_files(plan, inputs, rehearsal=False) == {}


def test_with_files_to_upload_a_missing_token_stops_the_run(
    backup: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    plan, inputs = plan_for(backup)
    monkeypatch.delenv(blob.TOKEN_VARIABLE, raising=False)
    with pytest.raises(MoveError) as caught:
        cli._store_files(plan, inputs, rehearsal=True)
    assert caught.value.code == "blob.no_token"
