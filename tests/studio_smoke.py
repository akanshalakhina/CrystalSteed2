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
        "machine": ["n8n", "claude", "zapier", "make", "hubspot", "googlesheets"],
        "mind": ["linkedin", "instagram", "facebook", "youtube", "x", "whatsapp"],
        "hybrid": ["n8n", "linkedin", "claude", "instagram", "zapier", "youtube"],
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


def controls(page):
    # Existing visitors may still have the retired theme and sound settings.
    page.goto("https://studio.test/", wait_until="domcontentloaded")
    page.evaluate("localStorage.setItem('cs.theme', 'pearl')")
    page.evaluate("localStorage.setItem('cs.sounds', 'true')")
    page.goto("https://studio.test/?mode=machine&theme=pearl", wait_until="domcontentloaded")
    find = page.locator
    expect(find("#sound, #appearance, #themes, [data-palette]")).to_have_count(0)
    assert "theme=" not in page.url
    for mode, background in [("machine", "rgb(4, 8, 28)"), ("mind", "rgb(35, 16, 28)"), ("hybrid", "rgb(4, 8, 28)")]:
        find(f'.choose-track [data-mode="{mode}"]').click()
        assert find("#hero").evaluate("el => getComputedStyle(el).backgroundColor") == background
    page.keyboard.press("Control+k")
    find("#command").fill("sound")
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
    page.set_viewport_size({"width": 1440, "height": 900})
    page.emulate_media(reduced_motion="no-preference")
    page.goto("https://studio.test/", wait_until="domcontentloaded")
    find = page.locator
    root = find("html")
    expect(root).to_have_attribute("data-motion", "on")
    expect(find("#hero")).to_have_attribute("data-in-view", "")
    check_orbit_scroll(page)

    button = find("#motion-toggle")
    expect(button).to_have_text("Pause motion")
    button.focus()
    button.press("Enter")
    expect(root).to_have_attribute("data-motion", "off")
    mark = find(".orbit-node").first
    matrix = "el => getComputedStyle(el).transform"
    page.wait_for_function("document.querySelector('.orbit-node').getAnimations()[0].playState === 'paused'")
    stopped = mark.evaluate(matrix)
    page.wait_for_timeout(200)
    assert stopped == mark.evaluate(matrix), "Pause should hold the badge in place"
    page.reload(wait_until="domcontentloaded")
    expect(button).to_have_text("Play motion")
    expect(root).to_have_attribute("data-motion", "off")
    page.set_viewport_size({"width": 390, "height": 844})
    button.click()
    expect(root).to_have_attribute("data-motion", "on")
    find('.choose-track [data-mode="mind"]').click()
    find('#shortcuts a[href="#strategy-board"]').click()
    page.wait_for_function("document.querySelector('#strategy-board .section-heading').classList.contains('is-visible')")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.evaluate("localStorage.removeItem('cs.motion')")
    page.emulate_media(reduced_motion="reduce")
    page.reload(wait_until="domcontentloaded")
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
        for check in (studio, presentation, controls, motion, navigation):
            check(page)
            assert not errors, errors
            print(f"{check.__name__}: passed")
        browser.close()
