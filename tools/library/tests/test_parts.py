"""Reading markup, cutting notes and resolving links."""

from __future__ import annotations

import pytest

from rezero_library import markup
from rezero_library.epub import resolve
from rezero_library.notes import Notes


def test_only_the_named_attribute_changes() -> None:
    source = """<p>a<a title="x href='y'" href = 'old.xhtml' class=k>b</a></p>"""
    (anchor,) = markup.find(markup.parse(source), "a")
    assert markup.rewrite(source, [(anchor, {"href": "new.xhtml"})]) == (
        """<p>a<a title="x href='y'" href="new.xhtml" class=k>b</a></p>"""
    )
    assert markup.rewrite(source, [(anchor, {"href": None})]) == (
        """<p>a<a title="x href='y'" class=k>b</a></p>"""
    )


def test_places_hold_over_several_lines_and_self_closed_elements() -> None:
    source = '<html>\r\n<body>\r\n<a id="x"/>\r\n<img src="a.png"/><p>t</p>\r\n</body></html>'
    root = markup.parse(source)
    (image,) = markup.find(root, "img")
    assert source[image.start : image.end] == '<img src="a.png"/>'
    (paragraph,) = markup.find(root, "p")
    assert source[paragraph.start : paragraph.end] == "<p>t</p>"


def test_words_split_at_blocks_but_not_at_inline_elements() -> None:
    root = markup.parse(
        "<head><title>no</title></head><body><p><span>T</span>he end</p><p>Now&nbsp;go</p>"
        "<style>no</style></body>"
    )
    assert markup.text_of(root) == "The end Now go"


@pytest.mark.parametrize(
    ("link", "path"),
    [
        ("02.xhtml#a", "OEBPS/Text/02.xhtml"),
        ("../Images/a%23b.png", "OEBPS/Images/a#b.png"),
        ("#a", "OEBPS/Text/01.xhtml"),
        ("../../../x", None),
        ("../../..", None),
        ("/etc/x", None),
        ("..\\..\\x", None),
        ("%2e%2e/%2e%2e/%2e%2e/x", None),
    ],
)
def test_a_link_never_leaves_the_book(link: str, path: str | None) -> None:
    assert resolve("OEBPS/Text/01.xhtml", link)[0] == path


NOTES = """<html><body>
<h2>First story</h2>
<aside id="note-1"><p>whole</p></aside>
<p>not part of it</p>
<p id="note-2">starts</p>
<p>goes on</p>
<p><a id="note-3"></a>marked</p>
<p>and more</p>
<h2>Second story</h2>
<h3 id="note-4">Four</h3>
<p>under its heading</p>
<ul><li id="note-5">listed</li><li id="note-6">next</li></ul>
<div><p id="note-7">inside</p></div>
</body></html>"""


@pytest.mark.parametrize(
    ("name", "words"),
    [
        ("note-1", "whole"),
        ("note-2", "starts goes on"),
        ("note-3", "marked and more"),
        ("note-4", "Four under its heading"),
        ("note-5", "listed"),
        ("note-6", "next"),
        ("note-7", "inside"),
    ],
)
def test_one_note_is_cut_out(name: str, words: str) -> None:
    notes = Notes([("notes.xhtml", NOTES)])
    assert markup.text_of(markup.parse(notes.cut("notes.xhtml", name))) == words
