# CrystalSteed

[Live website](https://crystalsteed2.vercel.app) · [Standalone homepage](./index.html) · [Original alternate demo](./bright.html)

![Full inventory dashboard on desktop and the client story selector on mobile](.github/studio-preview.webp)

The website introduces CrystalSteed's marketing and automation practice. Its service descriptions, four portfolio solutions and customer quotations draw on the CrystalSteed BNI feature presentation. The homepage goes straight from services to a hands-on estimate, selected work and client stories. The site keeps the original [GitHub site's](https://github.com/akanshalakhina/crystalSteed) blue identity for Automation and gives Marketing its own plum, coral and rose colors. The [orbital reference layout](https://in.pinterest.com/pin/915004849317481919/) stays the same across tracks.

## Edit and build

- `src/studio.json` contains track copy, services, orbit brand sets, the strategy board and search commands. `src/studio.html.in` contains the website copy, question-led fit check, portfolio tabs, client interviews, legal text and inline brand symbols.
- `src/studio.css` controls the layout and track colors. Six logo layers and three light pulses in `src/motion.css` animate with linear transforms on the document timeline. The ribbon is stationary and the orbit does not pause, seek or restart when it crosses the edge of the viewport. `src/motion.js` changes logo art only when the selected service changes; scrolling and pointer movement update separate artwork.
- `src/studio.js` handles navigation, the single six-slider automation estimator, the marketing estimator, project previews, client interviews and enquiries. Project and testimonial tabs support arrow keys and Home/End. Original testimonial text is available on demand. A calculator estimate or fit-check selection can be added to an enquiry without erasing the visitor’s note.
- Run `node build.mjs` with Node 20 or later. No install or network access is required. Commit the generated `index.html` with its sources. The build embeds the portfolio images in `art/work/`, DM Sans, the horse mark and the favicon. Inventory & Production and Enquiry Management use the complete, uncropped development/mock dashboards from the presentation. The viewer initially fits the entire image; Actual size allows scrolling through it at its native resolution. The source presentation and chat screenshots are not shipped.
- Open `index.html` directly for an offline preview. `?mode=machine`, `?mode=mind` and `?mode=hybrid` select a track. The site uses the service's own colors, with no selectable light theme or interface sounds. The header's **Pause motion** button is keyboard accessible and remembers an explicit choice. Without a saved choice, the system's reduced-motion preference is honored. Ctrl/⌘ K searches the site; Escape dismisses dialogs.

## Hosting and enquiries

Vercel serves the homepage and rewrites `/about` and `/terms` to its shell. The retired publications URLs redirect to About. The contact form is the only serverless API. There is no extraction proxy, runtime console, worker generator or technical sandbox.

Set the server-only `ADVISORY_WEBHOOK_URL` to a trusted HTTPS receiver to deliver enquiries. `POST /api/advisory` accepts `name`, `contact`, `serviceScope`, `projectBrief`, `activeMode` and an empty `trapField`; a successful receiver must return `{ "success": true }`. If delivery is unavailable or unconfirmed, visitors can open a prefilled email draft instead. No credentials are embedded in the page.

## Checks

Run `node --test tests/api.test.js` for the enquiry handler. With Python Playwright installed, run `python tests/studio_smoke.py` for the browser suite (or `python tests/studio_smoke.py --channel msedge` for an installed browser). Tests exercise track-specific logos and colors, dashboard dimensions and zoom, keyboard-operated project and client selectors, slider cost calculations, question-to-enquiry handoff, contact validation, motion preferences, navigation and responsive layouts. They do not submit real enquiries.

## Assets

The inline brand paths are from Simple Icons; versions and notices are in `vendor/NOTICES.txt`. The original `bright.html` demo and its original art and animation stack are retained separately from this website's navigation.
