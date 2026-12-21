"""Optional end-to-end checks for the built page. All HTTP responses are local."""

import argparse
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


INDEX = Path(__file__).resolve().parents[1] / "index.html"



def respond(route):
    # No test sends a real enquiry or needs an external image, script or font.
    if route.request.url == "https://studio.test/api/advisory":
        route.fulfill(json={"success": False})
    elif route.request.url.split("?")[0] in {
        "https://studio.test/", "https://studio.test/about", "https://studio.test/terms"
    }:
        route.fulfill(path=INDEX, content_type="text/html")
    else:
        route.fulfill(status=404, body="Not found")


def studio(page):
    page.goto(INDEX.as_uri(), wait_until="domcontentloaded")
    find = page.locator
    expect(find("#payback dd")).to_have_text(["5,100%", "1 week"])
    expect(find("#savings dd").last).to_have_text("+$1,275")
    find("#enterprise").click()
    expect(find("#savings dd").last).to_have_text("+$57,880")
    find("#labor button[type=submit]").click()
    assert "$63,180" in find("#brief").input_value()
    find("#brief").fill("Visitor's project note")
    find('.choose-track [data-mode="mind"]').click()
    expect(find("#brief")).to_have_value("Visitor's project note")
    expect(find("#roi-arbitrage")).to_be_hidden()
    find("#pillar-options button").first.press("ArrowRight")
    expect(find("#pillar")).to_contain_text("Make the value easy to explain.")
    expect(find("#yield")).to_contain_text("$1,295,000")
    find("#authority .cadence label").last.click()
    find("#authority button").click()
    assert "171,600" in find("#brief").input_value()
    assert "Visitor's project note" in find("#brief").input_value()
    find("#intake input[name=name]").fill("Test project")
    find("#intake input[name=contact]").fill("invalid contact")
    find("#intake button[type=submit]").click()
    assert not find("#intake input[name=contact]").evaluate("el => el.checkValidity()")
    find("#intake input[name=contact]").fill("visitor@example.com")
    find("#intake button[type=submit]").click()
    expect(find("#intake-feedback a")).to_be_visible()
    page.keyboard.press("Control+k")
    find("#command").fill("hybrid")
    page.keyboard.press("Enter")
    expect(find("#roi-arbitrage")).to_be_visible()
    expect(find("#authority-model")).to_be_visible()
    expect(find("#service-groups .service-list")).to_have_count(2)
    find("#open-core").click()
    expect(find("#detail")).to_be_visible()
    page.keyboard.press("Escape")


def presentation(page):
    page.goto("https://studio.test/", wait_until="domcontentloaded")
    find = page.locator
    expect(find("#hero-title")).to_contain_text("Automate the routine.")
    expect(find("#service-groups summary span:last-child")).to_have_text([
        "Workflow Automation", "CRM & Marketing Automation", "Robotic Process Automation (RPA)",
        "Microscripts", "Custom Software Development"
    ])
    expect(find("#how-it-works .steps li")).to_have_count(4)
    expect(find("#approach .approach li")).to_have_count(5)
    expect(find("#work h3")).to_have_text([
        "QuoteDesk", "Inventory & Production", "Enquiry Management", "TeamFlow"
    ])
    expect(find("#testimonials figcaption strong")).to_have_text([
        "Bhagwati Travels", "Dhiraj Agarwalla, Nirmatahub", "Electrical Solution"
    ])
    for image in find("#work img").all():
        image.scroll_into_view_if_needed()
        image.evaluate("el => el.decode()")
        assert image.evaluate("el => el.naturalWidth > 0 && el.naturalHeight > 0")
    for mode, names in {
        "machine": ["n8n", "claude", "zapier", "make"],
        "mind": ["linkedin", "instagram", "facebook", "youtube"],
        "hybrid": ["n8n", "linkedin", "claude", "instagram"],
    }.items():
        find(f'.choose-track [data-mode="{mode}"]').click()
        logo_ids = find(".node-logo").evaluate_all("nodes => nodes.map(el => el.getAttribute('href'))")
        assert logo_ids == [f"#logo-{name}" for name in names]
        assert all(find(ref).count() == 1 for ref in logo_ids)
        assert find(".orbit").get_attribute("aria-label").startswith("Examples of ")
        expect(find("#workbench, #sandbox, #inspector, #download-worker")).to_have_count(0)
    page.keyboard.press("Control+k")
    find("#command").fill("sandbox")
    expect(find("#suggestions")).to_have_text("No matching commands.")
    page.keyboard.press("Escape")
    find('.choose-track [data-mode="mind"]').click()
    find('#pages a[href="#work"]').click()
    expect(find("html")).to_have_attribute("data-track", "mind")
    expect(find("#work")).to_be_visible()


def appearance(page):
    page.goto("https://studio.test/?mode=machine", wait_until="domcontentloaded")
    find = page.locator

    def color(selector, prop):
        return find(selector).evaluate("(el, key) => getComputedStyle(el)[key]", prop)

    expect(find("html")).to_have_attribute("data-theme", "current")
    assert color("#hero", "backgroundColor") == "rgb(4, 8, 28)"
    find('.choose-track [data-mode="mind"]').click()
    assert color("#hero", "backgroundColor") == "rgb(35, 16, 28)"
    find("#appearance").click()
    expect(find('[data-palette="current"]')).to_have_text("Plum & Coral")
    find('[data-palette="pearl"]').click()
    page.reload(wait_until="domcontentloaded")
    expect(find("html")).to_have_attribute("data-theme", "pearl")
    for mode, ink in [("mind", "rgb(67, 30, 48)"), ("hybrid", "rgb(16, 27, 60)"), ("machine", "rgb(16, 27, 60)")]:
        find(f'.choose-track [data-mode="{mode}"]').click()
        expect(find("html")).to_have_attribute("data-theme", "pearl")
        assert color("#hero", "color") == ink
    find("#appearance").click()
    find('[data-palette="current"]').click()
    page.reload(wait_until="domcontentloaded")
    expect(find("html")).to_have_attribute("data-theme", "current")


def check_orbit_scroll(page):
    # Sample on animation frames so the expected travel is based on elapsed time,
    # not on how quickly a particular browser processes the scroll.
    sample = """async top => {
        const frame = () => new Promise(requestAnimationFrame);
        const orbit = document.querySelector('.orbit');
        const mark = orbit.querySelector('.orbit-node');
        const pulse = orbit.querySelector('.pulse');
        const read = () => ({
            mark: mark.transform.baseVal.getItem(0).angle,
            light: Math.atan2(728 - pulse.cy.baseVal.value, 772 - pulse.cx.baseVal.value) * 180 / Math.PI,
            wrapper: getComputedStyle(orbit).transform
        });
        const start = await frame();
        const before = read();
        window.scrollTo({top, behavior: 'instant'});
        await frame();
        const end = await frame();
        return {before, after: read(), seconds: (end - start) / 1000, y: scrollY};
    }"""
    for width, height in [(1440, 900), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        for top in [230, 0]:
            result = page.evaluate(sample, top)
            before, after = result["before"], result["after"]
            assert result["y"] == top
            assert before["wrapper"] == after["wrapper"], "Scrolling transformed the ribbon"
            for item, rate, period in [("mark", -3.2, 120), ("light", 9.5, 104)]:
                residual = after[item] - before[item] - rate * result["seconds"]
                error = (residual + period / 2) % period - period / 2
                assert abs(error) < 0.12, (width, top, item, error)
    page.set_viewport_size({"width": 1440, "height": 900})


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
    check_orbit_scroll(page)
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
    # A track switch scrolls home. Wait for that navigation before following the shortcut.
    page.wait_for_function("scrollY < 1")
    find('#shortcuts a[href="#strategy-board"]').click()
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
        for route in ["", "about", "terms"]:
            page.goto(f"https://studio.test/{route}", wait_until="domcontentloaded")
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
        page.set_default_navigation_timeout(60000)
        errors = []
        page.on("pageerror", lambda error: errors.append(error))
        page.route("https://**/*", respond)
        for check in (studio, presentation, appearance, motion, navigation):
            check(page)
            assert not errors, errors
            print(f"{check.__name__}: passed")
        browser.close()
