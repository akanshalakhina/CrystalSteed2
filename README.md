# CrystalSteed

[Automation](https://crystalsteed2.vercel.app/) · [Marketing](https://crystalsteed2.vercel.app/marketing) · [About](https://crystalsteed2.vercel.app/about) · [Terms](https://crystalsteed2.vercel.app/terms) · [Sitemap](https://crystalsteed2.vercel.app/sitemap.xml)

CrystalSteed has two practices. Automation uses Blue Current and the software portfolio. Marketing uses the separate plum/coral identity, social platform marks, a strategy board, a reach estimator and a marketing FAQ. Software dashboards and automation testimonials are never presented as marketing work. The two tracks have separate shareable URLs and retain their context on the About page.

![Time spent on a repeated task, and the CrystalSteed mascot guides](.github/studio-preview.webp)

## Edit, build and publish

1. Edit `src/studio.json` for the 45–60-word service descriptions, company details, founder bios, service-specific approaches, brand marks and command search. `src/studio.html.in` is the shared layout. The estimator and enquiry handoff are in `src/studio.js`; the styling and motion are in `src/studio.css`, `src/motion.css` and `src/motion.js`.
2. Run `node build.mjs` with Node 20+. No installation or network connection is needed. Commit the rebuilt `index.html`, `sitemap.xml` and `robots.txt`. The root homepage remains a standalone offline preview. For local previews, `?mode=machine` and `?mode=mind` select a practice.
3. Vercel runs the build and serves only `dist/` plus the enquiry function. The build prerenders `/`, `/marketing`, `/about` and `/terms` with their own title, canonical URL, metadata and initial content. The sitemap and robots file use the production origin configured in `src/publishing.json`. This is the main practice website; independent products and web apps belong on subdomains, not in its sitemap.

The native browser orbit is independent of scroll speed. Motion follows the system's reduced-motion preference, including live changes to it. There is no motion switch, motion URL override, light theme, sound control or combined service track on the public website.

## Team time estimate

Two native range controls collect the number of people and the time per person per day. The calculation uses an eight-hour workday and 22 working days per month. The starting example is five people spending two hours each: ten team hours each day, 220 hours or 27.5 workdays per month, and 1.25 full-time equivalents. “Ghost employees” means time already consumed, not job cuts or guaranteed savings. The result and assumptions can be added to an enquiry without erasing a visitor’s note.

## Content handoff and hidden pages

- The existing founder information is used until the team supplies its new bios and approved images. Each founder has a nullable `photo` (a local `art/` path) and editable `bio`. The builder embeds supplied photos; absent photos do not create empty image frames. Crystal and Doctor Steed are displayed separately as mascots, using the original artwork.
- Each practice has an editable `approach` in `src/studio.json`. Replace its steps when the final copy arrives. Office records distinguish CrystalSteed's Asansol company headquarters and Surat sales office from DigiSalts' Kolkata sales office. Street fields are intentionally empty until verified addresses are available.
- `marketingShowcase` is empty until approved marketing work and customer quotes arrive. Add samples with `title`, `description`, optional HTTPS `url` and `published: true`; testimonials require `quote`, `attribution` and `published: true`. The build emits marketing sections, related links and commands **only for approved material**. The current automation client stories are labelled as samples.
- The Blog, Newsletter and Case Studies page templates are prepared but **not published**. Their records in `src/publishing.json` reserve `/blog`, `/newsletter` and `/case-studies`. When disabled, no page, menu link or sitemap entry is built. Blog/case entries require a title, a list of paragraphs and `published: true`; the parent must also be published. Newsletter publication requires an approved HTTPS subscription provider URL. The site does not collect newsletter addresses or claim subscriptions before a provider is configured. Rebuild after changing a flag. Do not put confidential drafts in this public repository.
- The DigiSalts reference informed the page inventory, not the CrystalSteed identity. Its green palette, client quotes, campaign claims and contact details were not copied. The source requirements/chat images are not shipped.

## Enquiries and checks

Set the server-only `ADVISORY_WEBHOOK_URL` to a trusted HTTPS receiver to deliver enquiries. `POST /api/advisory` accepts `name`, `contact`, `serviceScope`, `projectBrief`, `activeMode` (machine or mind) and an empty `trapField`. Delivery is confirmed only when the receiver responds successfully with `{ "success": true }`. Otherwise, the site offers a prefilled email draft.

After building, run `node --test tests/api.test.js tests/publishing.test.mjs`. Optional local browser checks use Python Playwright: `python tests/studio_smoke.py --channel msedge` (or omit `--channel` for installed Playwright Chromium). Tests use fixtures; they do not send real enquiries or subscribe anyone.

## Assets

Brand SVG paths are from Simple Icons; versions and notices are in `vendor/NOTICES.txt`. Portfolio images are the presentation's development/demo dashboards. The archived Bright Blue mascot demo and its build sources remain in Git, separate from the deployed site.
