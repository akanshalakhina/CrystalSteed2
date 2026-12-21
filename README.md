# CrystalSteed

[Live website](https://crystalsteed2.vercel.app) · [Standalone homepage](./index.html) · [Original alternate demo](./bright.html)

![Automation in Blue Current and Marketing in its separate rose palette](.github/studio-preview.webp)

The website introduces CrystalSteed's marketing and automation practice. Its service descriptions, workflow example, four portfolio solutions and customer quotations draw on the CrystalSteed BNI feature presentation. The light/dark layout keeps the original [GitHub site's](https://github.com/akanshalakhina/crystalSteed) blue identity for Automation and gives Marketing its own plum, coral and rose colors. The [orbital reference layout](https://in.pinterest.com/pin/915004849317481919/) stays the same across tracks.

## Edit and build

- `src/studio.json` contains track copy, services, orbit brand sets, the strategy board and search commands. `src/studio.html.in` contains the business presentation, FAQ-style service lists, legal text and inline brand symbols.
- `src/studio.css` controls the layout and track palettes. `src/motion.js` and `src/motion.css` animate the orbit and scrolling. The six brand examples for each track cycle across four carriers on their own clock. Scrolling does not advance or reverse the logos, shift the ribbon, or speed up its light pulses. Reduced motion keeps the marks still; switching tracks still updates them.
- `src/studio.js` handles navigation, the appearance menu, calculators, dialogs, search and enquiries. Sharing a calculator estimate does not erase a visitor's personal note.
- Run `node build.mjs` with Node 20 or later. No install or network access is required. Commit the generated `index.html` with its sources. The build embeds the portfolio thumbnails in `art/work/`, DM Sans, the horse mark and the favicon. The public images omit private contact details; the source presentation and chat screenshots are not shipped.
- Open `index.html` directly for an offline preview. Use `?mode=machine`, `?mode=mind` or `?mode=hybrid` to open a track; `?theme=current` or `?theme=pearl` previews its dark or light appearance. The half-circle Appearance menu also lets visitors pause or resume motion. Ctrl/⌘ K searches the site; Escape dismisses dialogs.

## Hosting and enquiries

Vercel serves the homepage and rewrites `/about` and `/terms` to its shell. The retired publications URLs redirect to About. The contact form is the only serverless API. There is no extraction proxy, runtime console, worker generator or technical sandbox.

Set the server-only `ADVISORY_WEBHOOK_URL` to a trusted HTTPS receiver to deliver enquiries. `POST /api/advisory` accepts `name`, `contact`, `serviceScope`, `projectBrief`, `activeMode` and an empty `trapField`; a successful receiver must return `{ "success": true }`. If delivery is unavailable or unconfirmed, visitors can open a prefilled email draft instead. No credentials are embedded in the page.

## Checks

Run `node --test tests/api.test.js` for the enquiry handler. With Python Playwright installed, run `python tests/studio_smoke.py` for the browser suite (or `python tests/studio_smoke.py --channel msedge` for an installed browser). Tests exercise track-specific logos and colors, coverage of the presentation, portfolio image decoding, calculators, contact validation and handoff, accessibility preferences, navigation and responsive layouts. They do not submit real enquiries.

## Assets

The inline brand paths are from Simple Icons; versions and notices are in `vendor/NOTICES.txt`. The original `bright.html` demo and its original art and animation stack are retained separately from this website's navigation.
