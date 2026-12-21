# CrystalSteed

[Open the studio](./index.html) · [Alternate Bright Blue demo](./bright.html)

![Blue Current on desktop and Pearl Light on a phone](.github/studio-preview.webp)

The default site combines [CrystalSteed’s public service content](https://crystalsteed.in/) with the [original GitHub site’s Blue Current and Pearl Light palettes](https://github.com/akanshalakhina/crystalSteed) and the [reference layout](https://in.pinterest.com/pin/915004849317481919/). The curved track, tokens and stacked cards use CSS and inline SVG, not a screenshot or a remote embed.

## Edit and preview

1. Edit `src/studio.html.in` for layout and reading pages, `src/studio.json` for service copy, and `src/studio.css` for the responsive design. `src/studio.js` handles navigation, the two value models, intake and dialogs. `src/workbench.js` contains the extraction demo, worker generator and local command inspector.
2. Run `node build.mjs` with Node 20+. No installation, CDN or network connection is needed to build. Commit the regenerated `index.html` along with the sources. The build reuses the horse logo, favicon and DM Sans from the original `src/dark.html.in` template.
3. Open `index.html` directly for an offline preview, or serve the project root with Vercel for the serverless routes. The alternate `bright.html` retains the original mascot experience and build inputs; it is not part of the new site's navigation.

The half-circle button in the header switches between **Blue Current** (default) and **Pearl Light**. The choice is saved locally and stays independent of Automation Services, Marketing Services and Hybrid. Use `?theme=current` or `?theme=pearl` to preview either palette. Use the arrow keys, Home or End within button groups. The overview card and benchmark figures open additional details. Press Ctrl/⌘ K for commands, Escape to dismiss dialogs, or open Aira via the star button or mobile menu. Sounds are opt-in. The homepage ribbon carries three orbiting symbols; scrolling advances them, adds depth to the hero, and reveals sections without taking over scrolling. The reading rail tracks the current page. The half-circle **Appearance** menu also lets you pause or resume motion. A saved choice overrides the system preference; otherwise reduced motion is honored automatically. The orbit stops updating offscreen and in a hidden tab. Motion styles and behavior live in `src/motion.css` and `src/motion.js`.

`vercel.json` maps `/about`, `/blog`, `/blog/:slug` and `/terms` to the studio shell. On disk these pages use `?page=…`. Section links such as `#workbench`, `#strategy-board`, `#roi-arbitrage`, `#authority-model` and `#contact` select a compatible track. At the time of the port, the public long-form index was empty and both article URLs were unavailable. The two topic links filter the existing studio dispatches rather than sending readers to a missing article.

## Hosting and data

- **Intake:** Set the server-only `ADVISORY_WEBHOOK_URL` to a trusted HTTPS receiver controlled by the practice. `POST /api/advisory` accepts JSON fields `name`, `contact`, `serviceScope`, `projectBrief`, `activeMode` and an empty `trapField`. The receiver must acknowledge delivery with a successful HTTP status and JSON `{ "success": true }`. No API keys or delivery credentials are in the page. When offline, unconfigured or unconfirmed, the form offers a prefilled email draft instead of claiming delivery. Opening a draft does not send it.
- **Extraction:** Presets start with clearly labeled examples. Run reads a maximum of three matching records. On Vercel, `GET /api/scrape` fetches only the three fixed preset destinations and caps the response at 1 MB. Other URLs are read directly in the browser without credentials, subject to the destination's CORS policy. For permitted sites that require a browser, the current target, type and keyword can be exported as a Python Playwright worker. The inspector supports `help`, `info stack`, `calc`, `mode hybrid`, `clear` and other local commands; it is not a shell.
- **Value models:** The labor calculator uses 52 weeks and 12 months per year. First-year net savings subtract build and recurring costs. Payback uses weekly savings after recurring charges. The authority estimator projects quarterly pipeline from network reach, content cadence and average deal value. Either model can attach a brief without erasing a visitor's own note.

## Checks

Run `node --test tests/api.test.js` for offline handler checks. For optional browser tests, install Python Playwright and its Chromium browser, then run `python tests/studio_smoke.py`. To use an installed browser instead, pass `--channel msedge` or `--channel chrome`. The tests use local fixtures and never deliver a project brief or run the generated workers against a live site.

## Alternate demo

`src/blue.html.in`, `src/duet.*`, `src/director.*`, `src/playback.js`, `art/` and `vendor/` belong to the Bright Blue demo. Its build still embeds the two original portrait layers, GSAP, ScrollTrigger, MotionPathPlugin and Motion. See the version manifest and notices in `vendor/`. The project-specific motion guides remain in `skills/`.
