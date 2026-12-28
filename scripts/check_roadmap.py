"""Check the six posts against the original roadmap without publishing the source."""
import re
import sys
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def compare(where, actual, expected):
    if actual != expected:
        raise ValueError(f"{where}\nFound {actual!r}\nExpected {expected!r}")


def label(text):
    return " ".join(text.replace("*", "").split("：")[0].strip().rstrip("。").split())


def verify(source):
    stages = re.split(r"^## \d+\. 第.阶段：", source, flags=re.M)[1:]
    # Use the same navigation order as the site. Front matter keys can be reordered.
    guide = (ROOT / "_data" / "collections_guide.yml").read_text(encoding="utf8")
    urls = re.findall(r"^\s+- (/agent-engineering/[^/]+/)[ \t]*$", guide, re.M)
    by_url = {}
    for path in (ROOT / "_posts").glob("*.md"):
        post = path.read_text(encoding="utf8")
        match = re.search(r"^permalink: (\S+)", post, re.M)
        if match and match[1] in urls:
            if match[1] in by_url:
                raise ValueError(f"Duplicate chapter URL: {match[1]}")
            by_url[match[1]] = post
    compare("chapter URLs", sorted(by_url), sorted(urls))
    posts = [by_url[url] for url in urls]
    compare("number of stages and posts", (len(stages), len(posts)), (6, 6))
    for chapter, post in zip(stages, posts):
        chapter = chapter.split("\n## ")[0]
        stage = chapter.splitlines()[0]
        compare(stage, re.search(r'^stage: "(.+)"', post, re.M)[1], stage)
        sections = re.split(r"^### \d+\.\d+ ", chapter, flags=re.M)[1:]
        parts = re.split(r'<h2 id="[^"]+">.、(.+?)</h2>', post)
        compare(stage, parts[1::2], [s.splitlines()[0] for s in sections])
        points = rows = 0
        for section, body in zip(sections, parts[2::2]):
            name = stage + " / " + section.splitlines()[0]
            if "技术方向" in section and "代表技术" in section:
                expected = [tuple(re.split(r"\s{2,}", line.strip())[:2])
                            for line in section.splitlines()[4:] if line.strip()]
                found = re.findall(r'<th scope="row">(.+?)</th><td>(.+?)</td><td>(.+?)</td>', body)
                compare(name, [(unescape(k), unescape(v)) for k, v, desc in found if desc.strip()], expected)
                rows += len(found)
            else:
                bullets = re.findall(r"^- +(.+(?:\n +.+)*)", section, re.M)
                found = re.findall(r'class="point-title" href="#[^"]+">(.+?)</a> <span>(.+?)</span>', body)
                compare(name, [unescape(k) for k, desc in found if desc.strip()], [label(b) for b in bullets])
                points += len(found)
        print(f"{stage}  {len(sections)} 节  {points} 条分点  {rows} 行选型")


if __name__ == "__main__":
    verify(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
