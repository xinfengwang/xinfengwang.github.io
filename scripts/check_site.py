"""Validate a built Jekyll site (Python 3.11+, no network or extra packages)."""
import argparse
import json
from collections import Counter
from datetime import datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree


class Page(HTMLParser):
    def __init__(self, data):
        super().__init__()
        self.ids = Counter()
        self.links = []
        self.index_targets = set()
        self.headings = []
        self.canonical = self.description = ""
        self.noindex = self.redirect = self.collect_json = False
        self.article = []
        self.missing_alt = 0
        self.feed(data)
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids[a["id"]] += 1
        classes = a.get("class", "").split()
        if "point-title" in classes:
            self.index_targets.add(a["href"])
        if "interview-question" in classes or (tag == "tr" and a.get("id", "").startswith("stack-")):
            self.index_targets.add("#" + a["id"])
        if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            self.headings.append(int(tag[1]))
        if tag == "meta":
            if a.get("name") == "description":
                self.description = a.get("content", "")
            if a.get("name") == "robots":
                self.noindex = "noindex" in a.get("content", "")
            if a.get("http-equiv", "").lower() == "refresh":
                self.redirect = True
        if tag == "link" and a.get("rel") == "canonical":
            self.canonical = a.get("href", "")
        if tag == "img" and "alt" not in a:
            self.missing_alt += 1
        if tag == "script" and a.get("type") == "application/ld+json":
            self.collect_json = True
        for name in ("href", "src", "poster", "data-index"):
            if a.get(name):
                self.links.append(a[name])

    def handle_data(self, data):
        if self.collect_json:
            self.article.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == "script":
            self.collect_json = False


def verify(root):
    pages = {}
    problems = []
    # GitHub Pages can render historical Markdown files that local Jekyll copies as-is.
    if any((root / "docs").glob("content-*")):
        problems.append("Historical course records found in the build. Exclude docs in _config.yml.")
    for file in root.rglob("*.html"):
        path = file.relative_to(root).as_posix()
        if file.name == "index.html":
            path = path.removesuffix("index.html")
        pages["/" + path] = Page(file.read_text(encoding="utf-8"))
    if "/" not in pages:
        raise SystemExit(f"No built homepage in {root}")
    origin = pages["/"].canonical.rstrip("/")

    def check(link, source, *, local=False):
        url = urlsplit(urljoin(source, link))
        if url.scheme or url.netloc:
            if not local:
                return
            if url.scheme + "://" + url.netloc != origin:
                problems.append(f"{source}: expected a local URL, got {link}")
                return
        target = unquote(url.path)
        if target not in pages:
            asset = root / target.lstrip("/")
            if not asset.is_file() or local:
                problems.append(f"{source}: missing destination {link}")
        elif url.fragment and unquote(url.fragment) not in pages[target].ids:
            problems.append(f"{source}: unknown fragment {link}")

    for path, page in pages.items():
        for name, count in page.ids.items():
            if count > 1:
                problems.append(f"{path}: duplicate id {name}")
        if page.headings.count(1) != 1 or any(b > a + 1 for a, b in zip(page.headings, page.headings[1:])):
            problems.append(f"{path}: check heading levels")
        if page.missing_alt:
            problems.append(f"{path}: image missing alt")
        if not page.canonical or not (page.description or page.redirect):
            problems.append(f"{path}: missing metadata")
        check(page.canonical, path, local=True)
        if not page.redirect and path != "/tech/" and page.canonical != origin + path:
            problems.append(f"{path}: inconsistent canonical URL {page.canonical}")
        for link in page.links:
            check(link, path)
        for item in page.article:
            if item.get("@type") == "BlogPosting":
                if item["mainEntityOfPage"] != page.canonical or not item["headline"]:
                    problems.append(f"{path}: invalid post metadata")
                if datetime.fromisoformat(item["dateModified"]) < datetime.fromisoformat(item["datePublished"]):
                    problems.append(f"{path}: invalid update date")

    rows = json.loads((root / "assets" / "search-index.json").read_text(encoding="utf-8"))
    seen = set()
    for row in rows:
        if len(row) != 6 or not all(isinstance(value, str) for value in row) or not row[1].strip():
            problems.append(f"Malformed search entry {str(row)[:100]}")
            continue
        url = row[2]
        if url in seen:
            problems.append(f"Duplicate search result {url}")
        seen.add(url)
        check(url, "/assets/search-index.json", local=True)
    for path, page in pages.items():
        for fragment in page.index_targets:
            if path + fragment not in seen:
                problems.append(f"Not in search: {path}{fragment}")

    sitemap = ElementTree.parse(root / "sitemap.xml")
    urls = [element.text for element in sitemap.findall(".//{*}loc")]
    expected = {p.canonical for p in pages.values() if not p.noindex and not p.redirect}
    if len(urls) != len(set(urls)) or set(urls) != expected:
        problems.append(f"Sitemap mismatch: {set(urls) ^ expected} (also check duplicates)")
    feed = ElementTree.parse(root / "feed.xml").findall("./channel/item")
    for item in feed:
        link = item.findtext("link")
        check(link, "/feed.xml", local=True)
        if link != item.findtext("guid") or not item.findtext("description"):
            problems.append(f"Check RSS entry {link}")
    if not rows or not feed:
        problems.append("Feed or search index is empty")
    if problems:
        raise SystemExit("\n".join(problems))
    print(f"Verified {len(pages)} pages, {sum(len(p.links) for p in pages.values())} references, "
          f"{len(rows)} search entries, {len(urls)} sitemap URLs and {len(feed)} RSS entries.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site", nargs="?", type=Path, default=Path("_site"))
    verify(parser.parse_args().site)
