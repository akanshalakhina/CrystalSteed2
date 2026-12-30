"""Optional end-to-end checks for the built site. All HTTP responses are local."""

import argparse
import json
import mimetypes
import re
import time
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


INDEX = Path(__file__).resolve().parents[1] / "index.html"
DIST = INDEX.parent / "dist"
SITE = "https://studio.test"
RULES = json.loads((INDEX.parent / "vercel.json").read_text(encoding="utf-8"))["headers"]
PAGES = [
    "", "marketing", "services", "services/robotic-process-automation", "services/linkedin-personal-branding",
    "work", "calculator", "strategy", "clients", "about", "faqs", "contact", "privacy-policy", "terms",
    "perspectives", "blog", "newsletter", "case-studies",
]
sent = []
reply = {"success": False}


def live_headers(path):
    # The headers the host adds, so the pages are tested under the real security policy.
    return {item["key"]: item["value"] for rule in RULES if re.fullmatch(rule["source"], path) for item in rule["headers"]}


def respond(route):
    # Serve exactly the generated files, the way the host's clean URLs do.
    url = urlsplit(route.request.url)
    if url.netloc != "studio.test":
        route.abort()
        return
    if url.path == "/api/advisory":
        sent.append(route.request.post_data_json)
        route.fulfill(json=reply)
        return
    relative = url.path.strip("/") or "index"
    for candidate in (DIST / relative, DIST / f"{relative}.html"):
        if candidate.is_file():
            content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            route.fulfill(body=candidate.read_bytes(), headers={**live_headers(url.path), "Content-Type": content_type})
            return
    route.fulfill(status=404, body="Not found")


def visit(page, address):
    page.goto(f"{SITE}/{address}", wait_until="domcontentloaded")


def until(page, expression, arg=None, seconds=30):
    # Playwright's own wait_for_function uses eval, which the site's policy forbids.
    deadline = time.monotonic() + seconds
    while not page.evaluate(expression, arg):
        assert time.monotonic() < deadline, f"Timed out waiting for {expression}"
        page.wait_for_timeout(50)


def at_top(locator, limit=140):
    return abs(locator.bounding_box()["y"]) < limit


def search(page, words):
    page.keyboard.press("Control+k")
    page.locator("#command").fill(words)


def homepages(page):
    find = page.locator
    expected = {
        "": ("machine", "Automate the routine.", 5, ["n8n", "claude", "zapier", "make", "hubspot", "googlesheets"]),
        "marketing": ("mind", "Get seen. Get trusted.", 7, ["linkedin", "instagram", "facebook", "youtube", "x", "whatsapp"]),
    }
    for address, (mode, headline, services, logos) in expected.items():
        visit(page, address)
        expect(find("html")).to_have_attribute("data-track", mode)
        expect(find("#hero-title")).to_contain_text(headline)
        expect(find("#home > section")).to_have_count(4)
        expect(find("#work, #testimonials, #time-estimator, #contact, #marketing-questions, #workbench, #sandbox")).to_have_count(0)
        expect(find(".service-list details")).to_have_count(services)
        descriptions = find(".service-list .answer p").all_text_contents()
        assert len(descriptions) == services
        assert all(45 <= len(description.split()) <= 60 for description in descriptions), descriptions
        expect(find(".service-list .answer .bw-photo")).to_have_count(services)
        shown = find(".node-logo").evaluate_all("nodes => nodes.map(el => el.getAttribute('href'))")
        assert shown == [f"#logo-{name}" for name in logos]
        assert all(find(reference).count() == 1 for reference in shown)
        assert find(".orbit").get_attribute("aria-label").startswith("Examples of ")
        find("#open-core").click()
        expect(find("#detail")).to_be_visible()
        page.keyboard.press("Escape")
        find(".metric").first.click()
        expect(find("#detail-title")).to_contain_text(str(services))
        page.keyboard.press("Escape")
        find(".metric").first.press("ArrowRight")
        expect(find("#detail")).to_be_hidden()
    visit(page, "")
    find(".service-list summary").last.click()
    descriptions = find(".service-list .answer p").all_text_contents()
    assert all(word in descriptions[-1] for word in ["software", "websites", "mobile apps", "web applications"])
    # Each doorway opens the page it names.
    for index, target in enumerate(["work", "calculator", "clients"]):
        visit(page, "")
        find(".doorway").nth(index).click()
        page.wait_for_url(f"{SITE}/{target}")

    # Marketing never leads to the software builds.
    visit(page, "marketing")
    expect(find("#pages")).not_to_contain_text("Our Work", use_inner_text=True)
    expect(find('a[href="/work"]:visible, a[href="/calculator"]:visible')).to_have_count(0)
    for words in ("our work", "hybrid", "sandbox"):
        search(page, words)
        expect(find("#suggestions")).to_have_text("No matching commands.")
        page.keyboard.press("Escape")


def card_stack(page):
    order = "[...document.querySelectorAll('.stack-card')].sort((a, b) => a.dataset.place - b.dataset.place).map(card => card.querySelector('.stack-title').textContent.trim())"
    find = page.locator
    # The cards must also swap, and stay readable, for visitors who turn animations off.
    for address, setting, (opening, second, third) in [
        ("", "no-preference", (None, "Faster", "Simpler")), ("marketing", "reduce", (None, "Content", "LinkedIn")),
    ]:
        page.emulate_media(reduced_motion=setting)
        visit(page, address)
        opening = opening or find("#core-title").inner_text()
        titles = [title.lower() for title in (opening, second, third)]
        shown = lambda: [title.lower() for title in page.evaluate(order)]
        assert shown() == titles
        # A click swaps the waiting card with the front one; only the front card's links can be used.
        find('.stack-card[data-place="2"] .stack-lift').dispatch_event("click")
        assert shown() == [titles[2], titles[1], titles[0]]
        expect(find(".stack-face:not([inert])")).to_have_count(1)
        clicked = time.monotonic()
        # The front card ends up on top with its text showing.
        until(page, """() => {
            const card = document.querySelector('.stack-card[data-place="0"]');
            const box = card.getBoundingClientRect();
            const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            return card.contains(top) && getComputedStyle(card.querySelector('.stack-links')).opacity === '1';
        }""", seconds=4.5)
        # Then the next card comes forward by itself after five seconds.
        page.evaluate("document.activeElement.blur()")
        page.mouse.move(5, 5)
        while shown()[0] == titles[2]:
            assert time.monotonic() - clicked < 12, "The cards did not swap by themselves"
            page.wait_for_timeout(50)
        assert time.monotonic() - clicked > 4.5, "The cards swapped too early"
        assert shown() == [titles[1], titles[0], titles[2]]
    page.emulate_media(reduced_motion="reduce")


def calculator(page):
    find = page.locator
    visit(page, "calculator")
    expect(find('#labor input[type="range"]')).to_have_count(2)
    # The team's example: 5 people x 2 hours = 10 hours a day, 220 a month.
    expect(find("#ghost-employees")).to_have_text("1.25")
    expect(find("#daily-hours")).to_have_text("10")
    expect(find("#monthly-hours")).to_have_text("220")
    expect(find("#monthly-days")).to_have_text("27.5")
    expect(find("#time-story")).to_have_text(
        "That’s 10 hours every single day and approximately 220 working hours a month: "
        "over 27 working days of employee time. You’re paying for an entire month’s worth of working time."
    )
    find("#operators").press("End")
    find("#hours").press("End")
    expect(find('output[for="operators"]')).to_have_text("30 people")
    expect(find('output[for="hours"]')).to_have_text("8 hours")
    expect(find("#ghost-employees")).to_have_text("30")
    expect(find("#monthly-hours")).to_have_text("5,280")
    expect(find("#monthly-days")).to_have_text("660")
    expect(find("#time-story")).to_contain_text("paying for 30 entire months’ worth of working time, every month.")
    find("#operators").press("Home")
    find("#hours").press("Home")
    expect(find("#ghost-employees")).to_have_text("0.06")
    expect(find("#time-story")).to_contain_text("over 1 working day of employee time. You’re paying for 6% of a month’s worth")
    find("#hours").press("ArrowRight")
    expect(find("#time-story")).to_contain_text("That’s 1 hour every single day and approximately 22 working hours a month: almost 3 working days")

    # The estimate travels to the Contact page and joins the visitor's own note.
    find("#labor button[type=submit]").click()
    page.wait_for_url(f"{SITE}/contact")
    expect(find("#attached")).to_be_visible()
    assert "Ghost employees paid: 0.13" in find("#brief").input_value()
    find("#brief").fill("Visitor's project note\n\n" + find("#brief").input_value())
    visit(page, "calculator")
    find("#labor button[type=submit]").click()
    page.wait_for_url(f"{SITE}/contact")
    note = find("#brief").input_value()
    assert note.startswith("Visitor's project note") and "Ghost employees paid: 1.25" in note and "0.13" not in note
    visit(page, "calculator")
    find("#who-we-help summary").nth(1).click()
    find("#who-we-help .need-answer button").nth(1).click()
    page.wait_for_url(f"{SITE}/contact")
    expect(find("#scope")).to_have_value("CRM & Marketing Automation")
    note = find("#brief").input_value()
    assert note.startswith("Visitor's project note") and "1.25" in note and "follow-ups" in note


def strategy(page):
    find = page.locator
    visit(page, "strategy")
    expect(find("html")).to_have_attribute("data-track", "mind")
    find("#pillar-options button").first.press("ArrowRight")
    expect(find("#pillar")).to_contain_text("Make the value easy to explain.")
    expect(find("#yield")).to_contain_text("$1,295,000")
    find("#authority .cadence label").last.click()
    find("#authority button").click()
    page.wait_for_url(f"{SITE}/contact")
    assert "171,600" in find("#brief").input_value()
    expect(find("#scope")).to_have_value("Marketing Services")


def work(page):
    page.set_viewport_size({"width": 390, "height": 844})
    visit(page, "work")
    find = page.locator
    # Choose by project name; open the full image. Large/actual size must pan
    # inside the viewer, not widen the document. Escape restores the trigger.
    projects = [
        ("inventory-production", 1672, 941), ("quotedesk", 1200, 676),
        ("enquiry-management", 1672, 941), ("teamflow", 1200, 675),
    ]
    for slug, width, height in projects:
        tab = find(f"#case-tab-{slug}")
        tab.click()
        expect(tab).to_have_attribute("aria-selected", "true")
        expect(find("#work [role=tabpanel]:visible")).to_have_count(1)
        panel = find(f"#case-{slug}")
        image = panel.locator('img')
        image.evaluate("el => el.decode()")
        assert image.evaluate("el => [el.naturalWidth, el.naturalHeight]") == [width, height]
        panel.locator('.open-preview').click()
        expect(find("#project-viewer")).to_be_visible()
        expect(find("#viewer-title")).to_have_text(panel.locator('h3').inner_text())
        find("#viewer-image").evaluate("el => el.decode()")
        assert find("#viewer-canvas").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        find("#viewer-zoom").click()
        expect(find("#viewer-zoom")).to_have_attribute("aria-pressed", "true")
        assert find("#viewer-canvas").evaluate("el => el.scrollWidth > el.clientWidth")
        assert find("#viewer-image").evaluate("el => el.clientWidth") == width
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        find("#viewer-zoom").click()
        expect(find("#viewer-zoom")).to_have_text("Actual size")
        page.keyboard.press("Escape")
        expect(find("#project-viewer")).to_be_hidden()
        expect(panel.locator('.open-preview')).to_be_focused()
    find('#case-tab-teamflow').press('Home')
    expect(find('#case-tab-inventory-production')).to_be_focused()
    find('#case-tab-inventory-production').press('ArrowRight')
    expect(find('#case-quotedesk')).to_be_visible()
    page.set_viewport_size({"width": 1440, "height": 900})


def clients(page):
    page.set_viewport_size({"width": 390, "height": 844})
    visit(page, "clients")
    find = page.locator
    expect(find("figcaption strong")).to_have_text([
        "Bhagwati Travels", "Dhiraj Agarwalla, Nirmatahub", "Electrical Solution"
    ])
    # An excerpt can be expanded verbatim. The next/previous and keyboard
    # controls wrap without automatically advancing while the visitor reads.
    expect(find('#voice-0')).to_be_visible()
    expect(find('#voice-0 blockquote')).to_contain_text('manual tracking')
    find('#voice-0 summary').click()
    expect(find('#voice-0 .quote-more p')).to_contain_text('Their understanding of our requirements')
    find('[aria-label="Next testimonial"]').click()
    expect(find('#voice-1')).to_be_visible()
    find('#voice-tab-1').press('End')
    expect(find('#voice-2')).to_be_visible()
    find('[aria-label="Next testimonial"]').click()
    expect(find('#voice-0')).to_be_visible()
    find('[aria-label="Previous testimonial"]').click()
    expect(find('#voice-2')).to_be_visible()
    page.set_viewport_size({"width": 1440, "height": 900})
    visit(page, "marketing")
    find('#pages a[href="/clients"]').click()
    page.wait_for_url(f"{SITE}/clients")
    expect(find("html")).to_have_attribute("data-track", "mind")
    expect(find(".voice-feature")).to_be_visible()
    expect(find('a[href="/work"]:visible')).to_have_count(0)


def services(page):
    find = page.locator
    visit(page, "services")
    expect(find("#automation .service-card")).to_have_count(5)
    expect(find("#marketing .service-card")).to_have_count(7)
    descriptions = find(".service-copy > p").all_text_contents()
    assert len(descriptions) == 12
    assert all(45 <= len(description.split()) <= 60 for description in descriptions), descriptions
    for address in find(".service-card h3 a").evaluate_all("links => links.map(link => link.getAttribute('href'))"):
        visit(page, address.lstrip("/"))
        expect(find("#service-page h1")).to_be_visible()
        expect(find(".included article")).to_have_count(4)
        expect(find('#pages a[href="/services"]')).to_have_attribute("aria-current", "true")
    expect(find("html")).to_have_attribute("data-track", "mind")

    # From the homepage list to a service, then to a form that already knows it.
    visit(page, "")
    find(".service-list summary").nth(4).click()
    find('.service-list a[href="/services/custom-software-development"]').click()
    page.wait_for_url(f"{SITE}/services/custom-software-development")
    expect(find(".included h3")).to_have_text(["Software", "Websites", "Mobile apps", "Web applications"])
    find(".page-lead .btn").click()
    page.wait_for_url(f"{SITE}/contact")
    expect(find("#scope")).to_have_value("Custom Software Development")
    visit(page, "marketing")
    find("#primary").click()
    page.wait_for_url(f"{SITE}/services")
    assert at_top(find("#marketing"))


def contact(page):
    find = page.locator
    # The form starts with the practice the visitor was reading.
    for address, scope in [("marketing", "Marketing Services"), ("", "Automation Services")]:
        page.evaluate("sessionStorage.clear()")
        visit(page, address)
        find(".advisory").click()
        page.wait_for_url(f"{SITE}/contact")
        expect(find("#scope")).to_have_value(scope)
    expect(find("#scope optgroup")).to_have_count(2)
    expect(find("#brief")).to_have_value("")
    expect(find("#contact address")).to_have_text(["Asansol, West Bengal, India", "Surat, Gujarat, India"])
    find("#intake input[name=name]").fill("Test project")
    find("#intake input[name=contact]").fill("invalid contact")
    find("#scope").select_option("Newsletters")
    find("#brief").fill("We would like a monthly newsletter.")
    find("#intake button[type=submit]").click()
    assert not find("#intake input[name=contact]").evaluate("el => el.checkValidity()")
    find("#intake input[name=contact]").fill("visitor@example.com")

    # A half-written enquiry survives a look at another page.
    visit(page, "privacy-policy")
    visit(page, "contact")
    expect(find("#intake input[name=name]")).to_have_value("Test project")
    expect(find("#scope")).to_have_value("Newsletters")
    find("#intake button[type=submit]").click()
    expect(find("#intake-feedback a")).to_be_visible()
    assert (sent[-1]["activeMode"], sent[-1]["serviceScope"]) == ("mind", "Newsletters")

    # Once it is received, the stored draft goes.
    reply["success"] = True
    find("#intake button[type=submit]").click()
    expect(find("#intake-feedback")).to_have_text("Enquiry received. Thank you for contacting CrystalSteed.")
    reply["success"] = False
    visit(page, "contact")
    expect(find("#brief")).to_have_value("")


def practices(page):
    find = page.locator
    # A shared page keeps the practice the visitor came from, and "Our approach"
    # changes between Automation and Marketing on the spot.
    visit(page, "marketing")
    find('#pages a[href="/about"]').click()
    page.wait_for_url(f"{SITE}/about")
    expect(find("html")).to_have_attribute("data-track", "mind")
    expect(find('.brand[data-home]').first).to_have_attribute("href", "/marketing")
    expect(find(".approach:visible > h3")).to_have_text("Start with your voice and your buyers.")
    find('[data-practice="machine"]').click()
    expect(find(".approach:visible > h3")).to_have_text("Automation that starts with the right problem.")
    expect(find(".approach:visible li")).to_have_count(5)
    expect(find("html")).to_have_attribute("data-track", "machine")
    sections = find("#about > section").evaluate_all("nodes => nodes.map(el => el.getAttribute('aria-labelledby'))")
    assert sections == ["founders-title", "mascot-title", "promise-title"], "The mascots belong right under the founders"
    expect(find("#mascots h3")).to_have_text(["Crystal", "Doctor Steed"])
    for image in find("#mascots img").all():
        image.scroll_into_view_if_needed()
        image.evaluate("el => el.decode()")
        assert image.evaluate("el => el.naturalHeight") > 0
    find(".mascot-card.crystal a").click()
    page.wait_for_url(f"{SITE}/marketing")
    page.go_back()
    page.wait_for_url(f"{SITE}/about")
    find('.choose-track [data-mode="machine"]').click()
    page.wait_for_url(f"{SITE}/")

    # Links from the time when the homepage held every section.
    for old, new in {
        "#work": "work", "#testimonials": "clients", "#contact": "contact", "#about": "about",
        "#roi-arbitrage": "calculator", "#automation-basics": "services", "marketing#strategy-board": "strategy",
        "marketing#authority-model": "strategy", "?mode=mind": "marketing", "marketing?mode=machine": "",
    }.items():
        page.goto("about:blank")
        visit(page, old)
        page.wait_for_url(f"{SITE}/{new}")
    visit(page, "")
    page.evaluate("location.hash = 'work'")
    page.wait_for_url(f"{SITE}/work")
    visit(page, "strategy#authority-model")
    assert at_top(find("#authority-model"))
    assert page.url == f"{SITE}/strategy"


def faqs(page):
    find = page.locator
    visit(page, "faqs")
    expect(find(".faq")).to_have_count(13)
    find('.clause-nav a[href="#faq-marketing"]').click()
    expect(find("#faq-marketing")).to_be_focused()
    assert at_top(find("#faq-marketing"))
    find("#faq-automation summary", has_text="Who owns what you build?").click()
    expect(find("#faq-automation details[open] p")).to_contain_text("You do.")
    visit(page, "terms")
    find('.clause-nav a[href="#terms-privacy"]').click()
    expect(find("#terms-privacy")).to_be_focused()
    assert page.url == f"{SITE}/terms"


def hidden_pages(page):
    find = page.locator
    for address, heading in {
        "perspectives": "Perspectives.", "blog": "Blog.", "newsletter": "Newsletter.", "case-studies": "Case studies.",
    }.items():
        visit(page, address)
        expect(find("h1")).to_have_text(heading)
        expect(find('meta[name="robots"]')).to_have_attribute("content", "noindex")
        expect(find(f'a[href="/{address}"]')).to_have_count(0)
        search(page, heading)
        expect(find("#suggestions")).to_have_text("No matching commands.")
        page.keyboard.press("Escape")
    visit(page, "newsletter")
    find("#subscriber").fill("reader@example.com")
    find("#subscribe button").click()
    expect(find("#subscribe-feedback a")).to_be_visible()
    assert (sent[-1]["contact"], sent[-1]["serviceScope"]) == ("reader@example.com", "Newsletter")


def controls(page):
    # Existing visitors may still have the retired theme, sound and motion settings.
    find = page.locator
    visit(page, "")
    page.evaluate("localStorage.setItem('cs.theme', 'pearl')")
    page.evaluate("localStorage.setItem('cs.sounds', 'true')")
    page.evaluate("localStorage.setItem('cs.motion', 'off')")
    for address, background in [("", "rgb(4, 8, 28)"), ("marketing", "rgb(35, 16, 28)")]:
        visit(page, f"{address}?theme=pearl&utm_source=test")
        assert page.url == f"{SITE}/{address}?utm_source=test"
        expect(find('#sound, #appearance, #themes, #motion-toggle, [data-palette], [data-mode="hybrid"]')).to_have_count(0)
        assert find("#hero").evaluate("el => getComputedStyle(el).backgroundColor") == background
    search(page, "sound")
    expect(find("#suggestions")).to_have_text("No matching commands.")
    page.keyboard.press("Escape")


def check_orbit_scroll(page):
    # Measure actual badge centres relative to the ribbon, not SVG attributes or
    # just the existence of a keyframe. Follow the same badges back into view.
    sample = """async () => {
        const frame = () => new Promise(requestAnimationFrame);
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        const plane = document.querySelector('.orbit-plane');
        const badge = plane.querySelector('.orbit-node');
        const light = plane.querySelector('.orbit-light');
        const animation = badge.getAnimations()[0];
        const anchor = () => plane.getBoundingClientRect().top + scrollY;
        function angle(element) {
            const track = plane.getBoundingClientRect();
            const box = element.getBoundingClientRect();
            const x = (box.left + box.width / 2 - track.left) * 760 / track.width;
            const y = (box.top + box.height / 2 - track.top) * 824 / track.height;
            return Math.atan2(728 - y, 772 - x) * 180 / Math.PI;
        }
        const pose = () => ({time: document.timeline.currentTime, badge: angle(badge), light: angle(light), anchor: anchor()});
        let writes = 0;
        const observer = new MutationObserver(records => { writes += records.length; });
        observer.observe(plane, {attributes: true, childList: true, subtree: true});
        await frame();
        const poses = [pose()];
        for (const [top, dwell] of [[0, 260], [230, 100], [70, 100], [document.body.scrollHeight, 650], [0, 80]]) {
            window.scrollTo({top, behavior: 'instant'});
            await frame();
            await wait(dwell);
            await frame();
            poses.push(pose());
        }
        writes += observer.takeRecords().length;
        observer.disconnect();
        return {poses, writes, sameAnimation: badge.getAnimations()[0] === animation};
    }"""
    for width, height in [(1440, 900), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        page.evaluate("document.fonts.ready")
        samples = page.evaluate(sample)
        assert samples["writes"] == 0, "The orbit should animate without per-frame DOM updates"
        assert samples["sameAnimation"], "Scrolling must not restart the orbit"
        first = samples["poses"][0]
        for pose in samples["poses"][1:]:
            assert abs(pose["anchor"] - first["anchor"]) < 1, "The ribbon moved within the document"
            seconds = (pose["time"] - first["time"]) / 1000
            for name, speed, span in [("badge", -3.2, 180), ("light", 104 / 11, 104)]:
                residual = pose[name] - first[name] - speed * seconds
                error = (residual + span / 2) % span - span / 2
                assert abs(error) < 0.4, (width, name, seconds, error)
    page.set_viewport_size({"width": 1440, "height": 900})


def motion(page):
    find = page.locator
    root = find("html")
    page.set_viewport_size({"width": 1440, "height": 900})
    page.emulate_media(reduced_motion="no-preference")
    visit(page, "")
    expect(root).to_have_attribute("data-motion", "on")
    expect(find("#hero")).to_have_attribute("data-in-view", "")
    until(page, "document.querySelector('#main').getAnimations().every(item => item.playState === 'finished')")
    check_orbit_scroll(page)

    page.emulate_media(reduced_motion="reduce")
    expect(root).to_have_attribute("data-motion", "off")
    mark = find(".orbit-node").first
    matrix = "el => getComputedStyle(el).transform"
    until(page, "document.querySelector('.orbit-node').getAnimations()[0].playState === 'paused'")
    stopped = mark.evaluate(matrix)
    page.wait_for_timeout(200)
    assert stopped == mark.evaluate(matrix), "Reduced motion should hold the badge in place"

    # Pages without the opening scene still reveal their content while scrolling.
    page.emulate_media(reduced_motion="no-preference")
    page.set_viewport_size({"width": 390, "height": 844})
    for address, last in [("services", "#marketing .service-card:last-child"), ("", ".doorway:last-child"), ("faqs", ".aside-row")]:
        visit(page, address)
        find(last).last.scroll_into_view_if_needed()
        until(page, "selector => document.querySelector(selector).classList.contains('is-visible')", arg=last)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.emulate_media(reduced_motion="reduce")
    page.set_viewport_size({"width": 1440, "height": 900})


def page_changes(page):
    """The change between pages follows the DigiSalts site: same distances, timing and curve."""
    find = page.locator
    page.set_viewport_size({"width": 1440, "height": 900})
    page.emulate_media(reduced_motion="no-preference")
    visit(page, "about")
    page.evaluate("""() => {
        const original = Element.prototype.animate;
        window.kept = document.querySelector('.site-header');
        window.steps = [];
        Element.prototype.animate = function (frames, options) {
            if (this.id === 'main') window.steps.push({frames, options});
            return original.apply(this, arguments);
        };
    }""")
    page.evaluate("window.scrollTo({top: 700, behavior: 'instant'})")
    page.wait_for_timeout(300)

    def line_is_under(link):
        until(page, """selector => {
            const line = document.querySelector('.tab-line').getBoundingClientRect();
            const tab = document.querySelector(selector).getBoundingClientRect();
            return Math.abs(line.left - tab.left) < 1 && Math.abs(line.width - tab.width) < 1;
        }""", arg=link)

    line_is_under('#pages a[href="/about"]')
    find('#pages a[href="/services"]').click()
    page.wait_for_url(f"{SITE}/services")
    expect(find("#main h1")).to_have_text("Services.")
    assert page.title() == "Automation & Marketing Services | CrystalSteed"
    expect(find('link[rel="canonical"]')).to_have_attribute("href", "https://crystalsteed2.vercel.app/services")
    assert page.evaluate("window.kept === document.querySelector('.site-header')"), "The header must stay in place"
    leave, enter = page.evaluate("window.steps")
    curve = {"duration": 360, "easing": "cubic-bezier(0.16, 1, 0.3, 1)", "fill": "both"}
    assert leave == {"frames": [{"opacity": 1, "transform": "none"}, {"opacity": 0, "transform": "translateY(-8px)"}], "options": curve}
    assert enter == {"frames": [{"opacity": 0.001, "transform": "translateY(12px)"}, {"opacity": 1, "transform": "none"}], "options": curve}
    line_is_under('#pages a[href="/services"]')
    until(page, "document.querySelector('#main').getAnimations().length === 0")
    assert find("#main").evaluate("el => getComputedStyle(el).opacity + getComputedStyle(el).transform") == "1none"

    # Back returns to the place on the page the visitor left.
    page.go_back()
    page.wait_for_url(f"{SITE}/about")
    expect(find("#main h1")).to_have_text("Two partners, one practice.")
    until(page, "Math.abs(scrollY - 700) < 3")
    page.go_forward()
    expect(find("#main h1")).to_have_text("Services.")

    # Several quick clicks end on the last choice, once.
    find('#pages a[href="/work"]').click()
    find('#pages a[href="/clients"]').click()
    find('#pages a[href="/faqs"]').click()
    page.wait_for_url(f"{SITE}/faqs")
    expect(find("#main h1")).to_have_text("FAQs.")
    line_is_under('#pages a[href="/faqs"]')
    page.wait_for_timeout(500)
    expect(find("#main h1")).to_have_text("FAQs.")
    find('.choose-track [data-mode="mind"]').click()
    page.wait_for_url(f"{SITE}/marketing")
    expect(find("html")).to_have_attribute("data-track", "mind")
    line_is_under('.choose-track [data-mode="mind"]')
    assert find("#hero").get_attribute("data-in-view") == ""
    find(".advisory").click()
    page.wait_for_url(f"{SITE}/contact")
    expect(find(".tab-line")).not_to_have_class("tab-line is-shown")
    assert page.evaluate("window.kept === document.querySelector('.site-header')")

    # A slow answer shows on the line at the top until the page is there.
    held = []
    page.route(f"{SITE}/privacy-policy", lambda route: held.append(route))
    find('.site-footer a[href="/privacy-policy"]').last.click()
    until(page, "document.documentElement.hasAttribute('data-loading')")
    for route in held:
        respond(route)
    page.wait_for_url(f"{SITE}/privacy-policy")
    expect(find("#main h1")).to_have_text("Privacy policy.")
    assert not page.evaluate("document.documentElement.hasAttribute('data-loading')")
    page.unroute(f"{SITE}/privacy-policy")

    # A page that cannot be fetched, or a newer release, simply opens normally.
    page.route(f"{SITE}/terms", lambda route: route.fulfill(
        body=(DIST / "terms.html").read_text(encoding="utf-8").replace("/assets/studio.", "/assets/newer.", 1), content_type="text/html"
    ) if route.request.resource_type == "fetch" else respond(route))
    find('.site-footer a[href="/terms"]').last.click()
    page.wait_for_url(f"{SITE}/terms")
    expect(find("#main h1")).to_have_text("Terms of engagement.")
    assert page.evaluate("window.kept === undefined"), "A newer release needs a fresh page"
    page.unroute(f"{SITE}/terms")
    page.emulate_media(reduced_motion="reduce")


def dropdowns(page):
    """Answers slide open and fold away, on every page that has dropdowns."""
    find = page.locator
    page.emulate_media(reduced_motion="no-preference")
    # Click, then hold the movement part-way: the result does not depend on this machine's speed.
    press = """(item, time) => {
        item.querySelector('summary').click();
        const moving = item.getAnimations({subtree: true}).filter(part => part.effect.getKeyframes()[0].height || part.effect.target === item.lastElementChild);
        moving.forEach(part => { part.pause(); part.currentTime = time; });
        return moving.map(part => part.effect.getTiming()).map(({duration, easing}) => [duration, easing]);
    }"""
    look = """item => ({
        open: item.open, moving: item.dataset.folding ?? null, height: parseFloat(getComputedStyle(item).height),
        opacity: Number(getComputedStyle(item.lastElementChild).opacity),
        upright: parseFloat(getComputedStyle(item.querySelector('summary'), '::after').backgroundSize.split(' ').at(-1)),
    })"""
    finish = "item => item.getAnimations({subtree: true}).forEach(part => part.finish())"
    movement = [[500, "cubic-bezier(0.16, 1, 0.3, 1)"]] * 2

    for address, selector in [
        ("faqs", "#faq-automation .faq:first-of-type"), ("", ".service-list details:nth-of-type(2)"),
        ("marketing", ".service-list details:last-of-type"), ("clients", "#voice-0 details"),
    ]:
        visit(page, address)
        item = find(selector)
        shut = item.evaluate(look)
        assert item.evaluate(press, 60) == movement, address
        part = item.evaluate(look)
        assert part["moving"] == "open" and 0 < part["opacity"] < 1, (address, part)
        item.evaluate(finish)
        full = item.evaluate(look)
        assert full["open"] and full["moving"] is None and full["opacity"] == 1 and full["upright"] == 0, (address, full)
        assert shut["height"] < part["height"] < full["height"], (address, shut, part, full)
        # The answer is still there while it folds away.
        assert item.evaluate(press, 60) == movement, address
        part = item.evaluate(look)
        assert part["open"] and part["moving"] == "shut" and shut["height"] < part["height"] < full["height"], (address, part)
        # A second click turns round from that point.
        item.evaluate(press, 0)
        turned = item.evaluate(look)
        assert turned["moving"] == "open" and abs(turned["height"] - part["height"]) < .1, (address, part, turned)
        assert abs(turned["opacity"] - part["opacity"]) < .01, (address, part, turned)
        item.evaluate(press, 0)
        item.evaluate(finish)
        assert item.evaluate(look) == shut, address

    # Only one of these questions stays open, and the other answer moves too.
    visit(page, "calculator")
    first, third = find(".need").nth(0), find(".need").nth(2)
    first.locator("summary").press("Enter")
    until(page, "document.querySelector('.need').open && !document.querySelector('[data-folding]')")
    third.evaluate(press, 60)
    assert [first.evaluate(look)["moving"], third.evaluate(look)["moving"]] == ["shut", "open"]
    for item in (first, third):
        item.evaluate(finish)
    expect(find(".need[open]")).to_have_count(1)
    expect(find(".need[open] summary")).to_contain_text("in stock")

    page.emulate_media(reduced_motion="reduce")
    assert first.evaluate(press, 0) == []
    expect(find(".need[open]")).to_have_count(1)
    expect(find(".need[open] summary")).to_contain_text("retype")


def photographs(browser):
    """Black and white when idle, in colour when pointed at or, on touch screens, in view."""
    filters = "el => getComputedStyle(el).filter"
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="no-preference")
    page = context.new_page()
    page.route("https://**/*", respond)
    for address, surface, photo in [
        ("services", ".service-card", ".service-card .bw-photo"), ("about", ".mascot-card", ".mascot-card .bw-photo"),
        ("services/blogging", ".with-media > .photo", ".with-media .bw-photo"), ("work", ".screen-open", ".screen-open .bw-photo"),
    ]:
        visit(page, address)
        image = page.locator(photo).first
        image.scroll_into_view_if_needed()
        page.mouse.move(2, 2)
        page.wait_for_timeout(600)
        assert image.evaluate(filters).startswith("grayscale(1)"), address
        assert image.evaluate("el => getComputedStyle(el).transitionDuration") == "0.45s, 0.6s"
        page.locator(surface).first.hover()
        until(page, "selector => getComputedStyle(document.querySelector(selector)).filter.startsWith('grayscale(0)')", arg=photo)
        page.locator(photo).first.evaluate("el => el.decode()")
    context.close()

    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    page = context.new_page()
    page.route("https://**/*", respond)
    visit(page, "services")
    image = page.locator(".service-card .bw-photo").nth(2)
    assert image.evaluate(filters).startswith("grayscale(1)")
    image.evaluate("el => el.scrollIntoView({block: 'center', behavior: 'instant'})")
    until(page, "getComputedStyle(document.querySelectorAll('.service-card .bw-photo')[2]).filter.startsWith('grayscale(0)')")
    context.close()


def navigation(page):
    find = page.locator
    for width, height in [(1440, 900), (1366, 768), (1271, 720), (1171, 760), (820, 920), (390, 844), (320, 680)]:
        page.set_viewport_size({"width": width, "height": height})
        for address in PAGES:
            visit(page, address)
            expect(find("h1")).to_be_visible()
            page.evaluate("document.fonts.ready")
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), (address, width)
            assert find(".bar").evaluate("""bar => {
                const edge = bar.getBoundingClientRect().right + 1;
                return [...bar.querySelectorAll('a, button')].every(item => item.getBoundingClientRect().right <= edge);
            }"""), (address, width)
    # The smallest header has no room for "Let's talk", so the menu offers Contact.
    find("#menu-toggle").click()
    find('#pages a[href="/contact"]').click()
    page.wait_for_url(f"{SITE}/contact")
    find("#menu-toggle").click()
    find("#mobile-aira").click()
    expect(find("#aira")).to_be_visible()
    find('#conversation [data-guide="mind"]').click()
    find("#conversation a", has_text="Strategy board").click()
    page.wait_for_url(f"{SITE}/strategy")
    search(page, "privacy")
    page.keyboard.press("Enter")
    page.wait_for_url(f"{SITE}/privacy-policy")
    page.set_viewport_size({"width": 1440, "height": 900})


def from_disk(page):
    # The homepage also opens as a single file; its links lead to the live site.
    page.goto(INDEX.as_uri(), wait_until="domcontentloaded")
    expect(page.locator("#hero-title")).to_be_visible()
    addresses = page.locator("a[href]").evaluate_all("links => links.map(link => link.getAttribute('href'))")
    assert all(address.startswith(("https://", "mailto:", "#")) for address in addresses), addresses


def without_script(browser):
    context = browser.new_context(java_script_enabled=False)
    page = context.new_page()
    page.route("https://**/*", respond)
    for address in PAGES:
        visit(page, address)
        expect(page.locator("h1")).to_be_visible()
    visit(page, "")
    page.locator('#pages a[href="/services"]').click()
    page.locator('.service-card a[href="/services/microscripts"]').first.click()
    expect(page.locator("h1")).to_have_text("Microscripts")
    visit(page, "faqs")
    page.locator(".faq summary").first.click()
    expect(page.locator(".faq p").first).to_be_visible()
    context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--channel", help="Use an installed Chromium channel, e.g. msedge")
    parser.add_argument("--only", nargs="+", help="Run only these checks, so that groups can run side by side")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel)
        page = browser.new_page(reduced_motion="reduce")
        page.set_default_navigation_timeout(60000)
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.on("console", lambda message: errors.append(message.text) if "Content Security Policy" in message.text else None)
        page.route("https://**/*", respond)
        checks = (
            homepages, card_stack, calculator, strategy, work, clients, services, contact, practices, faqs,
            hidden_pages, controls, motion, page_changes, dropdowns, navigation, from_disk,
        )
        chosen = lambda check: not args.only or check.__name__ in args.only
        visit(page, "")
        for check in filter(chosen, checks):
            check(page)
            assert not errors, errors
            print(f"{check.__name__}: passed", flush=True)
        for check in filter(chosen, (photographs, without_script)):
            check(browser)
            print(f"{check.__name__}: passed", flush=True)
        browser.close()
