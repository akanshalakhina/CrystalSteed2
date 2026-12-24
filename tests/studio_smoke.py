"""Optional end-to-end checks for the built page. All HTTP responses are local."""

import argparse
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


INDEX = Path(__file__).resolve().parents[1] / "index.html"



def respond(route):
    # Serve exactly the generated pages; disabled resources must produce real 404s.
    url = urlsplit(route.request.url)
    if url.netloc != "studio.test":
        route.abort()
        return
    if url.path == "/api/advisory":
        route.fulfill(json={"success": False})
        return
    pages = {"/": "index.html", "/marketing": "marketing.html", "/about": "about.html", "/terms": "terms.html"}
    if url.path in pages:
        route.fulfill(path=INDEX.parent / "dist" / pages[url.path], content_type="text/html")
    else:
        route.fulfill(status=404, body="Not found")


def studio(page):
    page.goto(INDEX.as_uri(), wait_until="domcontentloaded")
    find = page.locator
    expect(find('#labor input[type="range"]')).to_have_count(2)
    expect(find('#labor input:not([type="range"])')).to_have_count(0)
    expect(find('#daily-hours')).to_have_text('10')
    expect(find('#monthly-hours')).to_have_text('220')
    expect(find('#monthly-days')).to_have_text('27.5')
    expect(find('#day-share')).to_have_text('25%')
    expect(find('#capacity-story')).to_contain_text('1.25 “ghost employees”')
    find('#hours').press('Home')
    expect(find('#monthly-hours')).to_have_text('0')
    expect(find('#capacity-story')).to_have_text('No time is allocated to this task.')
    find('#operators').press('End')
    find('#hours').press('End')
    expect(find('#daily-hours')).to_have_text('240')
    expect(find('#monthly-hours')).to_have_text('5,280')
    expect(find('#monthly-days')).to_have_text('660')
    expect(find('#capacity-story')).to_contain_text('30 “ghost employees”')
    # Quarter-hour increments still reflect a full eight-hour working day in the result.
    find('#operators').press('Home')
    find('#hours').press('Home')
    find('#hours').press('ArrowRight')
    expect(find('#monthly-hours')).to_have_text('5.5')
    expect(find('#monthly-days')).to_have_text('0.6875')
    find('#labor button[type=submit]').click()
    assert '5.5 hours/month' in find('#brief').input_value()
    find("#brief").fill("Visitor's project note")
    find('.choose-track [data-mode="mind"]').click()
    expect(find("#brief")).to_have_value("Visitor's project note")
    expect(find("#time-estimator")).to_be_hidden()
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
    expect(find("#suggestions")).to_have_text("No matching commands.")
    page.keyboard.press("Escape")
    find('.choose-track [data-mode="machine"]').click()
    expect(find("#time-estimator")).to_be_visible()
    expect(find("#authority-model")).to_be_hidden()
    expect(find("#service-groups .service-list")).to_have_count(1)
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
    expect(find("#automation-basics, #how-it-works, #approach")).to_have_count(0)
    expect(find("#primary")).to_have_attribute("href", "#services")
    expect(find('#who-we-help .need summary')).to_have_count(4)
    assert all(summary.endswith("?") for summary in find('#who-we-help .need summary').all_inner_texts())
    expect(find("#work h3")).to_have_text([
        "Inventory & Production", "QuoteDesk", "Enquiry Management", "TeamFlow"
    ])
    expect(find("#testimonials figcaption strong")).to_have_text([
        "Bhagwati Travels", "Dhiraj Agarwalla, Nirmatahub", "Electrical Solution"
    ])
    for mode, names in {
        "machine": ["n8n", "claude", "zapier", "make", "hubspot", "googlesheets"],
        "mind": ["linkedin", "instagram", "facebook", "youtube", "x", "whatsapp"],
    }.items():
        find(f'.choose-track [data-mode="{mode}"]').click()
        logo_ids = find(".node-logo").evaluate_all("nodes => nodes.map(el => el.getAttribute('href'))")
        assert logo_ids == [f"#logo-{name}" for name in names]
        assert all(find(ref).count() == 1 for ref in logo_ids)
        for description in find('#service-groups .answer p').all_text_contents():
            assert 45 <= len(description.split()) <= 60, (mode, description)
        assert find(".orbit").get_attribute("aria-label").startswith("Examples of ")
        expect(find("#workbench, #sandbox, #inspector, #download-worker")).to_have_count(0)
    page.keyboard.press("Control+k")
    find("#command").fill("sandbox")
    expect(find("#suggestions")).to_have_text("No matching commands.")
    page.keyboard.press("Escape")
    find('.choose-track [data-mode="mind"]').click()
    expect(find("html")).to_have_attribute("data-track", "mind")
    expect(find("#work")).to_be_hidden()
    expect(find("#testimonials")).to_be_hidden()
    expect(find('a[href="#work"]:visible, a[href="#testimonials"]:visible')).to_have_count(0)
    page.keyboard.press('Control+k')
    find('#command').fill('our work')
    expect(find('#suggestions')).to_have_text('No matching commands.')
    page.keyboard.press('Escape')
    find('.choose-track [data-mode="machine"]').click()
    expect(find('#work')).to_be_visible()
    descriptions = find('#service-groups .answer p').all_text_contents()
    assert all(word in descriptions[-1] for word in ['software', 'websites', 'mobile apps', 'web applications'])


def showcases(page):
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(INDEX.as_uri() + "#work", wait_until="domcontentloaded")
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

    find('#brief').fill('Please keep my note.')
    find('#who-we-help .need summary').nth(1).click()
    find('#who-we-help .need-answer button').nth(1).click()
    expect(find('#scope')).to_have_value('CRM & Marketing Automation')
    assert find('#brief').input_value().startswith('Please keep my note.')
    assert 'follow-ups' in find('#brief').input_value()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

    page.goto('https://studio.test/terms', wait_until='domcontentloaded')
    find('.clause-nav a[href="#terms-privacy"]').click()
    expect(find('#terms')).to_be_visible()
    expect(find('#terms-privacy')).to_be_focused()
    for old_anchor in ['#how-it-works', '#automation-basics']:
        page.goto('https://studio.test/' + old_anchor, wait_until='domcontentloaded')
        expect(find('#services')).to_be_visible()
        assert abs(find('#services').bounding_box()['y']) < 130
    page.set_viewport_size({"width": 1440, "height": 900})


def controls(page):
    # Existing visitors may still have the retired theme and sound settings.
    page.goto("https://studio.test/", wait_until="domcontentloaded")
    page.evaluate("localStorage.setItem('cs.theme', 'pearl')")
    page.evaluate("localStorage.setItem('cs.sounds', 'true')")
    page.goto("https://studio.test/?mode=machine&theme=pearl", wait_until="domcontentloaded")
    find = page.locator
    expect(find('#sound, #appearance, #themes, #motion-toggle, [data-palette], [data-mode="hybrid"]')).to_have_count(0)
    assert "theme=" not in page.url
    for mode, background in [("machine", "rgb(4, 8, 28)"), ("mind", "rgb(35, 16, 28)")]:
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

    expect(find('#motion-toggle')).to_have_count(0)
    page.emulate_media(reduced_motion="reduce")
    expect(root).to_have_attribute("data-motion", "off")
    mark = find(".orbit-node").first
    matrix = "el => getComputedStyle(el).transform"
    page.wait_for_function("document.querySelector('.orbit-node').getAnimations()[0].playState === 'paused'")
    stopped = mark.evaluate(matrix)
    page.wait_for_timeout(200)
    assert stopped == mark.evaluate(matrix), "Reduced motion should hold the badge in place"
    page.reload(wait_until="domcontentloaded")
    expect(root).to_have_attribute("data-motion", "off")
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="no-preference")
    expect(root).to_have_attribute("data-motion", "on")
    find('.choose-track [data-mode="mind"]').click()
    find('#shortcuts a[href="#strategy-board"]').click()
    page.wait_for_function("document.querySelector('#strategy-board .section-heading').classList.contains('is-visible')")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.emulate_media(reduced_motion="reduce")
    page.reload(wait_until="domcontentloaded")
    expect(root).to_have_attribute("data-motion", "off")
    page.emulate_media(reduced_motion="no-preference")
    expect(root).to_have_attribute("data-motion", "on")
    page.emulate_media(reduced_motion="reduce")
    expect(root).to_have_attribute("data-motion", "off")


def tracks_and_pages(page):
    page.set_viewport_size({"width": 1440, "height": 900})
    find = page.locator
    page.goto('https://studio.test/marketing', wait_until='domcontentloaded')
    expect(find('html')).to_have_attribute('data-track', 'mind')
    expect(find('#hero-title')).to_contain_text('Get seen. Get trusted.')
    expect(find('#pages')).not_to_contain_text('Our Work', use_inner_text=True)
    expect(find('link[rel="canonical"]')).to_have_attribute('href', 'https://crystalsteed2.vercel.app/marketing')
    expect(find('#marketing-questions')).to_be_visible()
    expect(find('#concierge')).to_be_visible()
    find('#concierge').click()
    expect(find('#conversation button[data-guide]')).to_have_count(2)
    page.keyboard.press('Escape')
    find('#pages a[href="#about"]').click()
    expect(find('#promise-title')).to_have_text('Start with your voice and your buyers.')
    expect(find('#practice-steps h3').first).to_have_text('Listen first')
    expect(find('#mascots h3')).to_have_text(['Crystal', 'Doctor Steed'])
    for img in find('#mascots img').all():
        img.scroll_into_view_if_needed()
        img.evaluate('el => el.decode()')
        assert img.evaluate('el => el.naturalHeight') > 0
    find('.choose-track [data-mode="machine"]').click()
    expect(find('#about')).to_be_visible()
    expect(find('#promise-title')).to_have_text('Start with the work, not the software.')
    expect(find('#practice-steps h3').first).to_have_text('Trace one task')
    find('.mascot-card.crystal a').click()
    expect(find('#services')).to_be_visible()
    expect(find('html')).to_have_attribute('data-track', 'mind')
    page.goto('https://studio.test/marketing#work', wait_until='domcontentloaded')
    expect(find('#work')).to_be_hidden()
    assert abs(find('#services').bounding_box()['y']) < 140
    page.goto('https://studio.test/', wait_until='domcontentloaded')
    find('.choose-track [data-mode="mind"]').click()
    assert page.url == 'https://studio.test/marketing'
    expect(find('#contact .office-addresses')).to_contain_text('Surat, Gujarat, India')
    expect(find('#contact .office-addresses')).to_contain_text('DigiSalts · Sales office')
    expect(find('#contact .office-addresses')).to_contain_text('Kolkata, West Bengal, India')
    page.go_back()
    expect(find('html')).to_have_attribute('data-track', 'machine')
    page.go_forward()
    expect(find('html')).to_have_attribute('data-track', 'mind')
    for slug in ['blog', 'newsletter', 'case-studies']:
        expect(find(f'[data-page][id="{slug}"], a[href="#{slug}"]')).to_have_count(0)


def navigation(page):
    for width, height in [(1440, 900), (1366, 768), (820, 920), (390, 844), (320, 680)]:
        page.set_viewport_size({"width": width, "height": height})
        for route in ["", "marketing", "about", "terms"]:
            page.goto(f"https://studio.test/{route}", wait_until="domcontentloaded")
            expected = route if route in ("about", "terms") else "home"
            expect(page.locator(f"#{expected}")).to_be_visible()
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
        for check in (studio, presentation, showcases, controls, motion, tracks_and_pages, navigation):
            check(page)
            assert not errors, errors
            print(f"{check.__name__}: passed")
        browser.close()
