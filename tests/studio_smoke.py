"""Optional end-to-end checks for the built page. All HTTP responses are local."""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


INDEX = Path(__file__).resolve().parents[1] / "index.html"
FIXTURE = """<!doctype html><title>Example</title>
<h1>Plans</h1><h2>Standard</h2><h2>Enterprise</h2>
<p>$15.99 · 30% off</p><a href="/help">Help</a>
<a href="mailto:hello@example.com">Contact</a>
<script>window.untrustedCodeRan = true</script>"""


def respond(route):
    url = route.request.url
    if url.startswith("https://studio.test/api/scrape?"):
        route.fulfill(json={"html": FIXTURE})
    elif url == "https://studio.test/api/advisory":
        route.fulfill(json={"success": False})
    elif url.startswith("https://studio.test/"):
        route.fulfill(path=INDEX, content_type="text/html")
    else:
        route.abort()


def studio(page):
    page.goto(INDEX.as_uri())
    find = page.locator
    expect(find("#payback dd")).to_have_text(["5,100%", "1 week"])
    expect(find("#savings dd").last).to_have_text("+$1,275")
    find("#enterprise").click()
    expect(find("#savings dd").last).to_have_text("+$57,880")
    find("#labor button[type=submit]").click()
    assert "$63,180" in find("#brief").input_value()
    find("#brief").fill("Visitor's project note")
    find(".choose-track [data-mode=mind]").click()
    expect(find("#workbench")).to_be_hidden()
    expect(find("#brief")).to_have_value("Visitor's project note")
    find("#pillar-options button").first.press("ArrowRight")
    expect(find("#pillar")).to_contain_text("Quantified Cost of Inaction")
    expect(find("#yield")).to_contain_text("$1,295,000")
    find("#authority .cadence label").last.click()
    find("#authority button").click()
    assert "171,600" in find("#brief").input_value()
    assert "Visitor's project note" in find("#brief").input_value()
    find("#intake input[name=name]").fill("Test project")
    find("#intake input[name=contact]").fill("visitor@example.com")
    find("#intake button[type=submit]").click()
    expect(find("#intake-feedback a")).to_be_visible()
    page.keyboard.press("Control+k")
    find("#command").fill("hybrid")
    page.keyboard.press("Enter")
    expect(find("#workbench")).to_be_visible()
    expect(find("#authority-model")).to_be_visible()
    expect(find("#standards article")).to_have_count(6)
    find("#open-core").click()
    expect(find("#detail")).to_be_visible()
    page.keyboard.press("Escape")
    find("#tools button").last.click()
    find("#query").fill("info stack")
    find("#query").press("Enter")
    expect(find("#transcript")).to_contain_text("Strict Pydantic")


def extraction(page):
    page.goto("https://studio.test/#workbench")
    find = page.locator
    expected = {
        "contacts": ["hello@example.com"],
        "text": ["Example", "Plans", "Standard"],
        "links": ["https://news.ycombinator.com/help"],
        "pricing": ["$15.99", "30%"],
    }
    for index, (kind, rows) in enumerate(expected.items()):
        find("#extractor .targets label").nth(index).click()
        find("#extractor button[type=submit]").click()
        expect(find("#run-status")).to_have_text("Live DOM")
        expect(find("#records .record p")).to_have_text(rows)
        find("#filter").fill('filter with "quotes"')
        with page.expect_download() as download:
            find("#download-worker").click()
        source = download.value.path().read_text(encoding="utf-8")
        compile(source, "generated worker", "exec")
        assert f"extract_{kind}()" in source
        find("#filter").fill("")
    assert not page.evaluate("window.untrustedCodeRan")


def appearance(page):
    page.goto("https://studio.test/")
    find = page.locator
    expect(find("html")).to_have_attribute("data-theme", "current")
    assert find("#hero").evaluate("el => getComputedStyle(el).backgroundColor") == "rgb(4, 8, 28)"
    assert find("#services").evaluate("el => getComputedStyle(el).backgroundColor") == "rgb(248, 249, 252)"
    find("#appearance").click()
    find('[data-palette="pearl"]').click()
    page.reload()
    expect(find("html")).to_have_attribute("data-theme", "pearl")
    for mode in ("mind", "hybrid", "machine"):
        find(f'.choose-track [data-mode="{mode}"]').click()
        expect(find("html")).to_have_attribute("data-theme", "pearl")
        assert find("#hero").evaluate("el => getComputedStyle(el).color") == "rgb(16, 27, 60)"
    page.goto("https://studio.test/?theme=current")
    expect(find("html")).to_have_attribute("data-theme", "current")
    find("#appearance").click()
    page.keyboard.press("Escape")
    expect(find("#themes")).to_be_hidden()
    find("#appearance").click()
    find('[data-palette="current"]').click()
    page.reload()
    expect(find("html")).to_have_attribute("data-theme", "current")


def motion(page):
    page.set_viewport_size({"width": 1440, "height": 900})
    page.emulate_media(reduced_motion="no-preference")
    page.goto("https://studio.test/")
    find = page.locator
    root = find("html")
    expect(root).to_have_attribute("data-motion", "on")
    expect(find("#hero")).to_have_attribute("data-in-view", "")
    first_mark = find(".orbit-node").first
    moved = "old => document.querySelector('.orbit-node').getAttribute('transform') !== old"
    page.wait_for_function(moved, arg=first_mark.get_attribute("transform"))
    page.evaluate("scrollTo({top: 230, behavior: 'instant'})")
    page.wait_for_function("Number(document.querySelector('#hero').style.getPropertyValue('--hero-progress')) > 0.1")
    find("#contact").evaluate("el => el.scrollIntoView({behavior: 'instant'})")
    page.wait_for_function("!document.querySelector('#hero').hasAttribute('data-in-view')")
    angle = first_mark.get_attribute("transform")
    page.wait_for_timeout(180)
    assert first_mark.get_attribute("transform") == angle, "Offscreen orbit should be idle"
    page.wait_for_function("document.querySelector('#contact .section-heading').classList.contains('is-visible')")

    # The appearance menu uses focus-only arrow keys, then Enter to apply.
    find("#appearance").click()
    find('[data-palette="current"]').press("End")
    expect(find("#motion-toggle")).to_be_focused()
    expect(root).to_have_attribute("data-motion", "on")
    find("#motion-toggle").press("Enter")
    expect(root).to_have_attribute("data-motion", "off")
    page.reload()
    expect(root).to_have_attribute("data-motion", "off")
    page.set_viewport_size({"width": 390, "height": 844})
    find("#appearance").click()
    find("#motion-toggle").click()
    expect(root).to_have_attribute("data-motion", "on")
    find('.choose-track [data-mode="mind"]').click()
    find("#strategy-board").evaluate("el => el.scrollIntoView({behavior: 'instant'})")
    page.wait_for_function("document.querySelector('#strategy-board .section-heading').classList.contains('is-visible')")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

    # Without a saved override the site follows changes in the OS preference.
    page.evaluate("localStorage.removeItem('cs.motion')")
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    expect(root).to_have_attribute("data-motion", "off")
    page.emulate_media(reduced_motion="no-preference")
    expect(root).to_have_attribute("data-motion", "on")
    page.emulate_media(reduced_motion="reduce")
    expect(root).to_have_attribute("data-motion", "off")


def navigation(page):
    for width, height in [(1440, 900), (1366, 768), (820, 920), (390, 844), (320, 680)]:
        page.set_viewport_size({"width": width, "height": height})
        for route in ["", "about", "blog", "terms"]:
            page.goto(f"https://studio.test/{route}")
            expect(page.locator(f"#{route or 'home'}")).to_be_visible()
            page.evaluate("document.fonts.ready")
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            assert page.locator(".bar").evaluate("el => el.scrollWidth === el.clientWidth")
    page.locator("#menu-toggle").click()
    page.locator("#mobile-aira").click()
    expect(page.locator("#aira")).to_be_visible()
    page.keyboard.press("Escape")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--channel", help="Use an installed Chromium channel, e.g. msedge")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)
        page = browser.new_page(reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.route("https://**/*", respond)
        for check in (studio, extraction, appearance, motion, navigation):
            check(page)
            assert not errors, errors
            print(f"{check.__name__}: passed")
        browser.close()
