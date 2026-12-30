#!/usr/bin/env python3
"""
Fetches free, non-paywalled Art & Financial RSS/Atom feeds using only the
Python standard library, then writes normalized output to:
  - data/feeds.json (for HTTP hosting / API consumption)
  - data/feeds.js   (for direct file:// opening in browsers without a server)
"""

from __future__ import annotations

import email.utils
import html
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
JSON_PATH = DATA_DIR / "feeds.json"
JS_PATH = DATA_DIR / "feeds.js"

TIMEOUT_SECONDS = 15
MAX_ITEMS_PER_FEED = 6
USER_AGENT = (
    "Mozilla/5.0 (compatible; MyFeedRSS/1.0; "
    "+https://github.com/conwayjw97/My-Feed)"
)

FEEDS: list[dict[str, str]] = [
    # Finance (free / non-paywalled)
    {
        "source": "BBC Business",
        "category": "finance",
        "url": "https://feeds.bbci.co.uk/news/business/rss.xml",
    },
    {
        "source": "The Guardian Business",
        "category": "finance",
        "url": "https://www.theguardian.com/uk/business/rss",
    },
    {
        "source": "CNBC",
        "category": "finance",
        "url": "https://www.cnbc.com/id/100003114/device/rss/rss.html",
    },
    {
        "source": "NPR Business",
        "category": "finance",
        "url": "https://feeds.npr.org/1006/rss.xml",
    },
    # Art (free / non-paywalled)
    {
        "source": "Hyperallergic",
        "category": "art",
        "url": "https://hyperallergic.com/latest/rss/",
    },
    {
        "source": "Colossal",
        "category": "art",
        "url": "https://www.thisiscolossal.com/feed/",
    },
    {
        "source": "Artnet News",
        "category": "art",
        "url": "https://news.artnet.com/feed",
    },
    {
        "source": "The Art Newspaper",
        "category": "art",
        "url": "https://www.theartnewspaper.com/rss.xml",
    },
    {
        "source": "Smithsonian Arts",
        "category": "art",
        "url": "https://www.smithsonianmag.com/rss/arts-culture/",
    },
    # Music (electronic, IDM, techno, ambient, jazz, downtempo, new albums & tours)
    {
        "source": "Igloo Magazine",
        "category": "music",
        "url": "https://igloomag.com/feed",
    },
    {
        "source": "XLR8R",
        "category": "music",
        "url": "https://xlr8r.com/feed/",
    },
    {
        "source": "FACT Mag",
        "category": "music",
        "url": "https://www.factmag.com/feed/",
    },
    {
        "source": "Ambientblog",
        "category": "music",
        "url": "https://www.ambientblog.net/blog/feed/",
    },
    {
        "source": "Bandcamp Daily",
        "category": "music",
        "url": "https://daily.bandcamp.com/feed",
    },
    {
        "source": "The Quietus",
        "category": "music",
        "url": "https://thequietus.com/feed",
    },
    {
        "source": "London Jazz News",
        "category": "music",
        "url": "https://londonjazznews.com/feed/",
    },
    {
        "source": "JazzTimes",
        "category": "music",
        "url": "https://jazztimes.com/feed/",
    },
    {
        "source": "BrooklynVegan",
        "category": "music",
        "url": "https://www.brooklynvegan.com/feed/",
    },
    {
        "source": "Stereogum",
        "category": "music",
        "url": "https://www.stereogum.com/feed/",
    },
    # History & Archaeology
    {
        "source": "Smithsonian History",
        "category": "history",
        "url": "https://www.smithsonianmag.com/rss/history/",
    },
    {
        "source": "Archaeology Magazine",
        "category": "history",
        "url": "https://archaeology.org/feed/",
    },
    {
        "source": "World History Encyclopedia",
        "category": "history",
        "url": "https://www.worldhistory.org/rss/articles/",
    },
    # Anthropology
    {
        "source": "Sapiens",
        "category": "anthropology",
        "url": "https://www.sapiens.org/feed/",
    },
    {
        "source": "ScienceDaily Anthropology",
        "category": "anthropology",
        "url": "https://www.sciencedaily.com/rss/fossils_ruins/anthropology.xml",
    },
    # Philosophy
    {
        "source": "Aeon",
        "category": "philosophy",
        "url": "https://aeon.co/feed.rss",
    },
    {
        "source": "Daily Nous",
        "category": "philosophy",
        "url": "https://dailynous.com/feed/",
    },
    {
        "source": "Blog of the APA",
        "category": "philosophy",
        "url": "https://blog.apaonline.org/feed/",
    },
    # Sociology
    {
        "source": "The Society Pages",
        "category": "sociology",
        "url": "https://thesocietypages.org/feed/",
    },
    # Computer Science
    {
        "source": "Quanta CS",
        "category": "cs",
        "url": "https://www.quantamagazine.org/tag/computer-science/feed/",
    },
    {
        "source": "MIT News CS",
        "category": "cs",
        "url": "https://news.mit.edu/topic/mitcomputers-rss.xml",
    },
    {
        "source": "ScienceDaily CS",
        "category": "cs",
        "url": "https://www.sciencedaily.com/rss/computers_math/computer_science.xml",
    },
    {
        "source": "Hacker News",
        "category": "cs",
        "url": "https://hnrss.org/frontpage?points=100",
    },
    {
        "source": "IEEE Spectrum",
        "category": "cs",
        "url": "https://spectrum.ieee.org/feeds/feed.rss",
    },
    {
        "source": "Ars Technica Tech",
        "category": "cs",
        "url": "https://arstechnica.com/information-technology/feed/",
    },
    {
        "source": "Lobsters",
        "category": "cs",
        "url": "https://lobste.rs/rss",
    },
    {
        "source": "MIT Tech Review",
        "category": "cs",
        "url": "https://www.technologyreview.com/feed/",
    },
    # Cybersecurity
    {
        "source": "Krebs on Security",
        "category": "cybersecurity",
        "url": "https://krebsonsecurity.com/feed/",
    },
    {
        "source": "BleepingComputer",
        "category": "cybersecurity",
        "url": "https://www.bleepingcomputer.com/feed/",
    },
    {
        "source": "The Hacker News",
        "category": "cybersecurity",
        "url": "https://feeds.feedburner.com/TheHackersNews",
    },
    {
        "source": "Ars Technica Security",
        "category": "cybersecurity",
        "url": "https://arstechnica.com/security/feed/",
    },
    {
        "source": "Dark Reading",
        "category": "cybersecurity",
        "url": "https://www.darkreading.com/rss.xml",
    },
    # AI
    {
        "source": "MIT News AI",
        "category": "ai",
        "url": "https://news.mit.edu/rss/topic/artificial-intelligence2",
    },
    {
        "source": "Ars Technica AI",
        "category": "ai",
        "url": "https://arstechnica.com/ai/feed/",
    },
    {
        "source": "The Verge AI",
        "category": "ai",
        "url": "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    },
    {
        "source": "TechCrunch AI",
        "category": "ai",
        "url": "https://techcrunch.com/category/artificial-intelligence/feed/",
    },
    {
        "source": "Google Research",
        "category": "ai",
        "url": "https://research.google/blog/rss/",
    },
    {
        "source": "OpenAI News",
        "category": "ai",
        "url": "https://openai.com/news/rss.xml",
    },
    {
        "source": "Hugging Face",
        "category": "ai",
        "url": "https://huggingface.co/blog/feed.xml",
    },
    {
        "source": "Simon Willison",
        "category": "ai",
        "url": "https://simonwillison.net/atom/everything/",
    },
    {
        "source": "MarkTechPost",
        "category": "ai",
        "url": "https://www.marktechpost.com/feed/",
    },
    # Classics
    {
        "source": "Classical Wisdom",
        "category": "classics",
        "url": "https://classicalwisdom.com/feed/",
    },
    {
        "source": "Kiwi Hellenist",
        "category": "classics",
        "url": "https://kiwihellenist.blogspot.com/feeds/posts/default",
    },
    # Edinburgh
    {
        "source": "BBC Edinburgh",
        "category": "edinburgh",
        "url": "https://feeds.bbci.co.uk/news/scotland/edinburgh_east_and_fife/rss.xml",
    },
    {
        "source": "Edinburgh Live",
        "category": "edinburgh",
        "url": "https://www.edinburghlive.co.uk/news/?service=rss",
    },
    # Glasgow
    {
        "source": "BBC Glasgow",
        "category": "glasgow",
        "url": "https://feeds.bbci.co.uk/news/scotland/glasgow_and_west/rss.xml",
    },
    {
        "source": "Glasgow Live",
        "category": "glasgow",
        "url": "https://www.glasgowlive.co.uk/news/?service=rss",
    },
    # Scotland
    {
        "source": "BBC Scotland",
        "category": "scotland",
        "url": "https://feeds.bbci.co.uk/news/scotland/rss.xml",
    },
    {
        "source": "The Guardian Scotland",
        "category": "scotland",
        "url": "https://www.theguardian.com/uk/scotland/rss",
    },
    # England
    {
        "source": "BBC England",
        "category": "england",
        "url": "https://feeds.bbci.co.uk/news/england/rss.xml",
    },
    # UK
    {
        "source": "BBC UK",
        "category": "uk",
        "url": "https://feeds.bbci.co.uk/news/uk/rss.xml",
    },
    {
        "source": "The Guardian UK",
        "category": "uk",
        "url": "https://www.theguardian.com/uk-news/rss",
    },
    # Europe
    {
        "source": "BBC Europe",
        "category": "europe",
        "url": "https://feeds.bbci.co.uk/news/world/europe/rss.xml",
    },
    {
        "source": "The Guardian Europe",
        "category": "europe",
        "url": "https://www.theguardian.com/world/europe-news/rss",
    },
    {
        "source": "Euronews",
        "category": "europe",
        "url": "https://www.euronews.com/rss?format=mrss&level=theme&name=news",
    },
    {
        "source": "DW Europe",
        "category": "europe",
        "url": "https://rss.dw.com/rdf/rss-en-eu",
    },
    {
        "source": "France 24 Europe",
        "category": "europe",
        "url": "https://www.france24.com/en/europe/rss",
    },
    # US
    {
        "source": "BBC US & Canada",
        "category": "us",
        "url": "https://feeds.bbci.co.uk/news/world/us_and_canada/rss.xml",
    },
    {
        "source": "The Guardian US",
        "category": "us",
        "url": "https://www.theguardian.com/us-news/rss",
    },
    {
        "source": "NPR News",
        "category": "us",
        "url": "https://feeds.npr.org/1001/rss.xml",
    },
    {
        "source": "PBS NewsHour",
        "category": "us",
        "url": "https://www.pbs.org/newshour/feeds/rss/nation",
    },
    # East Asia
    {
        "source": "SCMP Asia",
        "category": "east-asia",
        "url": "https://www.scmp.com/rss/3/feed",
    },
    {
        "source": "SCMP China",
        "category": "east-asia",
        "url": "https://www.scmp.com/rss/4/feed",
    },
    {
        "source": "BBC Asia",
        "category": "east-asia",
        "url": "https://feeds.bbci.co.uk/news/world/asia/rss.xml",
    },
    {
        "source": "The Guardian Asia",
        "category": "east-asia",
        "url": "https://www.theguardian.com/world/asia/rss",
    },
    {
        "source": "CNA Asia",
        "category": "east-asia",
        "url": "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6511",
    },
    {
        "source": "Japan Times",
        "category": "east-asia",
        "url": "https://www.japantimes.co.jp/feed/",
    },
    # Italy
    {
        "source": "ANSA Italy",
        "category": "italy",
        "url": "https://www.ansa.it/sito/ansait_rss.xml",
    },
    {
        "source": "Wanted in Rome",
        "category": "italy",
        "url": "https://www.wantedinrome.com/?format=rss",
    },
    {
        "source": "The Local Italy",
        "category": "italy",
        "url": "https://feeds.thelocal.com/rss/builder/it",
    },
    # South Marche, Italy
    {
        "source": "Cronache Picene",
        "category": "south-marche",
        "url": "https://www.cronachepicene.it/feed/",
    },
    {
        "source": "Cronache Fermane",
        "category": "south-marche",
        "url": "https://www.cronachefermane.it/feed/",
    },
    {
        "source": "ANSA Marche",
        "category": "south-marche",
        "url": "https://www.ansa.it/marche/notizie/marche_rss.xml",
    },
    # Events — Edinburgh (cinema, theatre, gigs & arts)
    {
        "source": "Edinburgh Guide",
        "category": "events-edinburgh",
        "url": "https://www.edinburghguide.com/rss.xml",
    },
    {
        "source": "SNACK Mag",
        "category": "events-edinburgh",
        "url": "https://snackmag.co.uk/feed",
    },
    {
        "source": "The Wee Review",
        "category": "events-edinburgh",
        "url": "https://theweereview.com/feed/",
    },
    # Events — Glasgow
    {
        "source": "Secret Glasgow",
        "category": "events-glasgow",
        "url": "https://secretglasgow.com/feed/",
    },
    {
        "source": "Glasgow Live What's On",
        "category": "events-glasgow",
        "url": "https://www.glasgowlive.co.uk/whats-on/?service=rss",
    },
    # Events — Manchester
    {
        "source": "Manchester Wire",
        "category": "events-manchester",
        "url": "https://manchesterwire.co.uk/feed/",
    },
    {
        "source": "Secret Manchester",
        "category": "events-manchester",
        "url": "https://secretmanchester.com/feed/",
    },
    {
        "source": "MEN What's On",
        "category": "events-manchester",
        "url": "https://www.manchestereveningnews.co.uk/whats-on/?service=rss",
    },
    # Events — London
    {
        "source": "IanVisits",
        "category": "events-london",
        "url": "https://www.ianvisits.co.uk/articles/feed/",
    },
    {
        "source": "Londonist",
        "category": "events-london",
        "url": "https://londonist.com/feed",
    },
    {
        "source": "Secret London",
        "category": "events-london",
        "url": "https://secretldn.com/feed/",
    },
]

TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")
IMG_SRC_RE = re.compile(r"""<img[^>]+src=["']([^"']+)["']""", re.IGNORECASE)


def local_name(tag: str) -> str:
    return tag.split("}", 1)[-1].lower() if "}" in tag else tag.lower()


def clean_text(raw: str | None, max_len: int = 240) -> str:
    if not raw:
        return ""
    text = html.unescape(raw)
    text = TAG_RE.sub(" ", text)
    text = html.unescape(text)
    text = WS_RE.sub(" ", text).strip()
    if len(text) > max_len:
        cut = text[:max_len].rsplit(" ", 1)[0]
        text = (cut if len(cut) > max_len // 2 else text[:max_len]).rstrip(".,;:") + "…"
    return text


def parse_date(raw: str | None) -> datetime:
    if not raw:
        return datetime.fromtimestamp(0, tz=timezone.utc)
    raw = raw.strip()
    # RFC 2822 (RSS)
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    # ISO 8601 (Atom / dc:date)
    try:
        iso = raw.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return datetime.fromtimestamp(0, tz=timezone.utc)


def extract_image(elem: ET.Element, raw_html: str) -> str | None:
    best_url: str | None = None
    best_width = -1

    for child in elem.iter():
        name = local_name(child.tag)
        if name in ("content", "thumbnail"):
            url = child.attrib.get("url")
            mime = child.attrib.get("type", "")
            medium = child.attrib.get("medium", "")
            if url and (
                url.startswith("http")
                and (not mime or mime.startswith("image/"))
                and (not medium or medium == "image")
            ):
                try:
                    width = int(child.attrib.get("width", "0"))
                except ValueError:
                    width = 0
                if width > best_width or best_url is None:
                    best_width = width
                    best_url = url
        elif name == "enclosure":
            url = child.attrib.get("url")
            mime = child.attrib.get("type", "")
            if url and url.startswith("http") and mime.startswith("image/"):
                if best_url is None:
                    best_url = url
                    best_width = 0

    if best_url:
        return best_url

    match = IMG_SRC_RE.search(raw_html or "")
    if match:
        candidate = match.group(1)
        if candidate.startswith("http"):
            return candidate
    return None


def child_text(elem: ET.Element, names: tuple[str, ...]) -> str:
    for child in elem:
        if local_name(child.tag) in names and child.text:
            return child.text
    return ""


def parse_feed(xml_bytes: bytes, feed_meta: dict[str, str]) -> list[dict[str, Any]]:
    root = ET.fromstring(xml_bytes)
    items: list[dict[str, Any]] = []

    root_name = local_name(root.tag)
    if root_name == "feed":
        # Atom feed
        entries = [el for el in root if local_name(el.tag) == "entry"]
        for entry in entries[:MAX_ITEMS_PER_FEED]:
            title = clean_text(child_text(entry, ("title",)), max_len=180)
            link = ""
            for child in entry:
                if local_name(child.tag) == "link":
                    href = child.attrib.get("href", "")
                    rel = child.attrib.get("rel", "alternate")
                    if href and rel in ("alternate", ""):
                        link = href.strip()
                        break
            raw_summary = child_text(entry, ("summary", "content"))
            summary = clean_text(raw_summary, max_len=240)
            published_raw = child_text(entry, ("published", "updated"))
            dt = parse_date(published_raw)
            image = extract_image(entry, raw_summary)

            if title and link:
                items.append(
                    {
                        "title": title,
                        "link": link,
                        "source": feed_meta["source"],
                        "category": feed_meta["category"],
                        "summary": summary,
                        "published": dt.isoformat() if dt.timestamp() > 0 else "",
                        "image": image,
                    }
                )
    else:
        # RSS 2.0 / RDF
        entries = [el for el in root.iter() if local_name(el.tag) == "item"]
        for entry in entries[:MAX_ITEMS_PER_FEED]:
            title = clean_text(child_text(entry, ("title",)), max_len=180)
            link = child_text(entry, ("link",)).strip()
            raw_desc = child_text(entry, ("description", "encoded", "summary"))
            summary = clean_text(raw_desc, max_len=240)
            published_raw = child_text(entry, ("pubdate", "date", "published"))
            dt = parse_date(published_raw)
            image = extract_image(entry, raw_desc)

            if title and link:
                items.append(
                    {
                        "title": title,
                        "link": link,
                        "source": feed_meta["source"],
                        "category": feed_meta["category"],
                        "summary": summary,
                        "published": dt.isoformat() if dt.timestamp() > 0 else "",
                        "image": image,
                    }
                )

    return items


def fetch_url(url: str) -> bytes:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
        },
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS, context=ctx) as resp:
        return resp.read()


def fetch_wikipedia_on_this_day() -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    url = f"https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/{now.month:02d}/{now.day:02d}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "MyFeedRSS/1.0 (https://github.com/conwayjw97/My-Feed)",
            "Accept": "application/json",
        },
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS, context=ctx) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    date_iso = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    items: list[dict[str, Any]] = []
    for ev in data.get("selected", []):
        text = clean_text(ev.get("text", ""), max_len=240)
        year = ev.get("year")
        pages = ev.get("pages") or []
        if not pages or not text:
            continue

        page = pages[0]
        link = page.get("content_urls", {}).get("desktop", {}).get("page", "")
        if not link:
            continue

        page_title = page.get("titles", {}).get("normalized") or page.get("title", "").replace("_", " ")
        title = f"{year} — {page_title}" if year and page_title else (page_title or text[:80])

        image = None
        thumb = page.get("thumbnail", {})
        if isinstance(thumb, dict) and thumb.get("source"):
            image = thumb["source"]
        elif isinstance(page.get("originalimage"), dict) and page["originalimage"].get("source"):
            image = page["originalimage"]["source"]

        items.append(
            {
                "title": title,
                "link": link,
                "source": "Wikipedia",
                "category": "on-this-day",
                "summary": text,
                "published": date_iso,
                "image": image,
            }
        )
    return items


def fetch_wikipedia_featured() -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    url = f"https://en.wikipedia.org/api/rest_v1/feed/featured/{now.year}/{now.month:02d}/{now.day:02d}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "MyFeedRSS/1.0 (https://github.com/conwayjw97/My-Feed)",
            "Accept": "application/json",
        },
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS, context=ctx) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    date_iso = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    items: list[dict[str, Any]] = []

    # Did You Know? (daily trivia)
    dyk_link_re = re.compile(
        r"""<a[^>]+href=["'](https://en\.wikipedia\.org/wiki/[^"']+)["'][^>]*title=["']([^"']+)["']""",
        re.IGNORECASE,
    )
    for dyk in data.get("dyk", []):
        raw_text = dyk.get("text", "")
        raw_html = dyk.get("html", "")
        text = clean_text(raw_text, max_len=240).lstrip(". ")
        match = dyk_link_re.search(raw_html)
        if not text or not match:
            continue
        link = html.unescape(match.group(1))
        page_title = html.unescape(match.group(2))
        items.append(
            {
                "title": f"Did you know? — {page_title}" if page_title else "Did you know?",
                "link": link,
                "source": "Wikipedia DYK",
                "category": "dyk",
                "summary": text[:1].upper() + text[1:] if text else text,
                "published": date_iso,
                "image": None,
            }
        )

    # Today's Featured Article
    tfa = data.get("tfa")
    if isinstance(tfa, dict):
        link = tfa.get("content_urls", {}).get("desktop", {}).get("page", "")
        title = tfa.get("titles", {}).get("normalized") or tfa.get("title", "").replace("_", " ")
        extract = clean_text(tfa.get("extract", ""), max_len=240)
        image = None
        thumb = tfa.get("thumbnail", {})
        if isinstance(thumb, dict) and thumb.get("source"):
            image = thumb["source"]
        if link and title:
            items.append(
                {
                    "title": title,
                    "link": link,
                    "source": "Wikipedia Featured",
                    "category": "tfa",
                    "summary": extract,
                    "published": date_iso,
                    "image": image,
                }
            )

    # Picture of the Day
    potd = data.get("image")
    if isinstance(potd, dict):
        desc = clean_text((potd.get("description") or {}).get("text", ""), max_len=240)
        file_page = potd.get("file_page", "")
        title = (potd.get("title") or "Picture of the Day").replace("File:", "").replace("_", " ")
        if title.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".svg")):
            title = title.rsplit(".", 1)[0]
        image = (potd.get("thumbnail") or {}).get("source") or (potd.get("image") or {}).get("source")
        if file_page and image:
            items.append(
                {
                    "title": title,
                    "link": file_page,
                    "source": "Wikimedia Commons",
                    "category": "potd",
                    "summary": desc,
                    "published": date_iso,
                    "image": image,
                }
            )

    # Most Read (top 8)
    mostread = (data.get("mostread") or {}).get("articles") or []
    for art in mostread[:8]:
        title = art.get("titles", {}).get("normalized") or art.get("title", "").replace("_", " ")
        if not title or title.lower() in ("main page", "special:search"):
            continue
        link = art.get("content_urls", {}).get("desktop", {}).get("page", "")
        if not link:
            continue
        views = art.get("views")
        desc = clean_text(art.get("description") or art.get("extract") or "", max_len=200)
        summary = f"{views:,} views today — {desc}" if views and desc else (f"{views:,} views today" if views else desc)
        image = (art.get("thumbnail") or {}).get("source")
        items.append(
            {
                "title": title,
                "link": link,
                "source": "Wikipedia Most Read",
                "category": "mostread",
                "summary": summary,
                "published": date_iso,
                "image": image,
            }
        )

    return items


def main() -> int:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    all_items: list[dict[str, Any]] = []
    seen_links: set[str] = set()
    sources_status: list[dict[str, Any]] = []

    for feed in FEEDS:
        name = feed["source"]
        url = feed["url"]
        try:
            xml_bytes = fetch_url(url)
            parsed = parse_feed(xml_bytes, feed)
            added = 0
            for item in parsed:
                norm_link = item["link"].split("?", 1)[0].rstrip("/").lower()
                if norm_link in seen_links:
                    continue
                seen_links.add(norm_link)
                all_items.append(item)
                added += 1
            sources_status.append(
                {
                    "source": name,
                    "category": feed["category"],
                    "url": url,
                    "ok": True,
                    "count": added,
                }
            )
            print(f"[OK]   {name}: {added} items")
        except (urllib.error.URLError, ET.ParseError, TimeoutError, Exception) as exc:
            sources_status.append(
                {
                    "source": name,
                    "category": feed["category"],
                    "url": url,
                    "ok": False,
                    "error": str(exc),
                    "count": 0,
                }
            )
            print(f"[FAIL] {name}: {exc}", file=sys.stderr)

    # Wikipedia "On This Day"
    try:
        otd_items = fetch_wikipedia_on_this_day()
        added = 0
        for item in otd_items:
            norm_link = item["link"].split("?", 1)[0].rstrip("/").lower()
            if norm_link in seen_links:
                continue
            seen_links.add(norm_link)
            all_items.append(item)
            added += 1
        sources_status.append(
            {
                "source": "Wikipedia On This Day",
                "category": "on-this-day",
                "url": "https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/",
                "ok": True,
                "count": added,
            }
        )
        print(f"[OK]   Wikipedia On This Day: {added} items")
    except Exception as exc:
        sources_status.append(
            {
                "source": "Wikipedia On This Day",
                "category": "on-this-day",
                "url": "https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/",
                "ok": False,
                "error": str(exc),
                "count": 0,
            }
        )
        print(f"[FAIL] Wikipedia On This Day: {exc}", file=sys.stderr)

    # Wikipedia Featured Content (DYK, TFA, POTD, Most Read)
    try:
        feat_items = fetch_wikipedia_featured()
        added = 0
        for item in feat_items:
            norm_link = item["link"].split("?", 1)[0].rstrip("/").lower()
            if norm_link in seen_links:
                continue
            seen_links.add(norm_link)
            all_items.append(item)
            added += 1
        sources_status.append(
            {
                "source": "Wikipedia Featured & Trivia",
                "category": "dyk",
                "url": "https://en.wikipedia.org/api/rest_v1/feed/featured/",
                "ok": True,
                "count": added,
            }
        )
        print(f"[OK]   Wikipedia Featured & Trivia: {added} items")
    except Exception as exc:
        sources_status.append(
            {
                "source": "Wikipedia Featured & Trivia",
                "category": "dyk",
                "url": "https://en.wikipedia.org/api/rest_v1/feed/featured/",
                "ok": False,
                "error": str(exc),
                "count": 0,
            }
        )
        print(f"[FAIL] Wikipedia Featured & Trivia: {exc}", file=sys.stderr)

    # Sort newest first; undated items at the end
    all_items.sort(key=lambda x: x.get("published") or "", reverse=True)

    payload: dict[str, Any] = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "totalItems": len(all_items),
        "sources": sources_status,
        "items": all_items,
    }

    if len(all_items) == 0 and JSON_PATH.exists():
        print("No items fetched; keeping existing feeds.json", file=sys.stderr)
        return 1

    json_text = json.dumps(payload, indent=2, ensure_ascii=False)
    JSON_PATH.write_text(json_text + "\n", encoding="utf-8")
    JS_PATH.write_text(
        f"window.DAILY_DIGEST_DATA = {json_text};\n",
        encoding="utf-8",
    )

    print(
        f"\nSaved {len(all_items)} articles from "
        f"{sum(1 for s in sources_status if s['ok'])}/{len(sources_status)} sources."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
