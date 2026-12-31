"""Print the presentation in docs/ to docs/margin-deck.pdf, one slide a page.

    pip install playwright pypdf && python scripts/build_deck_pdf.py
"""
import functools
import http.server
import io
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter

DOCS = Path(__file__).resolve().parents[1] / "docs"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(DOCS)))
threading.Thread(target=server.serve_forever, daemon=True).start()
out = PdfWriter()
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1600, "height": 900})
    page.emulate_media(media="screen")
    count = 1
    n = 0
    while n < count:
        n += 1
        page.goto(f"http://127.0.0.1:{server.server_port}/index.html?print=1&s={n}#{n}")
        page.wait_for_timeout(700)
        count = page.locator("main section").count()
        pdf = page.pdf(prefer_css_page_size=True, print_background=True, page_ranges="1")
        out.add_page(PdfReader(io.BytesIO(pdf)).pages[0])
    browser.close()
out.add_metadata({"/Title": "Margin: who gets left out of drug trials", "/Author": "Jayanth Dolai, team Zeroth Meridian"})
out.compress_identical_objects()
out.write(DOCS / "margin-deck.pdf")
print(count, "slides", round((DOCS / "margin-deck.pdf").stat().st_size / 1e6, 1), "MB")
