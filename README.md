# CrystalSteed

[Automation](https://crystalsteed2.vercel.app/) · [Marketing](https://crystalsteed2.vercel.app/marketing) · [Services](https://crystalsteed2.vercel.app/services) · [Sitemap](https://crystalsteed2.vercel.app/sitemap.xml)

The CrystalSteed website is a multi-page site with two practices. Automation uses the blue identity and the software portfolio. Marketing uses its own plum and coral identity and never leads to the software builds.

![The CrystalSteed homepage, the services page with one photo in colour, and the About page](.github/studio-preview.webp)

## Pages

| Address | Page |
| --- | --- |
| `/`, `/marketing` | A short homepage for each practice |
| `/services`, `/services/<name>` | All services, and one page for each of the twelve |
| `/work` | Inside our builds (Automation only) |
| `/calculator` | Wasted hours calculator and the "does this slow your team down?" questions (Automation only) |
| `/strategy` | Strategy board and reach estimator (Marketing only) |
| `/clients` | Client stories |
| `/about` | Founders, mascots and an approach for each practice |
| `/faqs`, `/contact`, `/privacy-policy`, `/terms` | FAQs, enquiry form and policies |
| `/perspectives`, `/blog`, `/newsletter`, `/case-studies` | Built but **hidden** until there is content |

Independent products and web apps belong on subdomains, not here.

## Edit, build and publish

1. Edit the content in `src/studio.json` (services, approach, calculator doorways, FAQs, founders, offices, client stories) and `src/publishing.json` (site address and hidden sections). Longer page text is in `src/studio.html.in`.
2. Run `node build.mjs` with Node 20 or later. Nothing needs installing. It writes every page to `dist/`, and refreshes `sitemap.xml`, `robots.txt` and the single-file homepage `index.html` in this folder.
3. Commit and push to `main`. Vercel runs the same build and publishes `dist/` plus the enquiry function in `api/`.

To look at the whole site locally, build it and run `npx serve dist`. `index.html` opens on its own from disk; its links lead to the live site. When the site moves to its own domain, change `origin` in `src/publishing.json` and rebuild, so the sitemap and page addresses follow.

`src/publishing.mjs` decides which pages exist, `src/pages.mjs` writes the pages made from content, `src/studio.js` and `src/motion.js` run in the browser, and `src/studio.css` and `src/motion.css` style it. The logo orbit is a CSS animation that is independent of scrolling, and motion follows the visitor's system preference.

## Page changes and photographs

Every page has its own address and works on its own. When a visitor follows a link, the header stays in place and the next page is fetched and swapped in with the same movement as the DigiSalts site: the old page fades out while rising 8px, the new one fades in from 12px below, each over 360ms on `cubic-bezier(0.16, 1, 0.3, 1)`, and the line under the menu springs to the new item. `travel` in `src/studio.js` does this. Back and Forward return to the same place on the page. If a page cannot be fetched, or a new release is out, the link simply opens normally.

Dropdowns (the FAQs, the service lists, the questions on the calculator page and the full testimonials) slide open and fold away on the same curve over 500ms; `fold` in `src/studio.js` does this for any `details` element with one element after its `summary`.

Photographs are black and white when idle and turn to colour on hover (on touch screens, as they pass the middle of the screen). Give any image the class `bw-photo` for this. The photos in `art/photos/` are placeholders, free to use under CC0 and credited in `art/photos/CREDITS.md`. To swap one for a team photo, save a 960 x 640 WebP under the same name and update its `alt` in `src/studio.json`.

## Material still to come from the team

- **Founders:** put approved photos in `art/` and set each founder's `photo` to the file path. Initials hold the place until then. The bios are the founders' own words from the company's official site; each entry in `bio` is a paragraph.
- **Approach:** replace the steps under `approach` for `machine` (Automation) or `mind` (Marketing). Any number of steps works. The Automation steps come from the team's presentation; the Marketing steps are a draft.
- **Marketing testimonials:** add them to `testimonials.mind`. Until then Marketing shows the same stories as Automation. Entries with `"sample": true` are labelled as samples on the page.
- **Marketing work samples:** add `title`, `description` and an optional HTTPS `url` and `photo` to `marketingWork`. A Marketing work page and its menu link then appear.
- **Offices:** `street` is empty because the official site names only the cities. Once filled in, it shows on Contact and in the footer of every page.

## Showing a hidden section

Perspectives, Blog, Newsletter and Case studies already open at their addresses, but nothing links to them, the sitemap leaves them out and search engines are told to skip them. To show one, set its `published` to `true` in `src/publishing.json` and rebuild.

Perspectives, Blog and Case studies also need at least one entry with `"published": true`:

```json
{
  "published": true,
  "slug": "first-post",
  "date": "2027-01-15",
  "title": "Title of the post",
  "summary": "One or two sentences for the list.",
  "topics": ["Automation"],
  "photo": "art/photos/workflow-automation.webp",
  "paragraphs": ["First paragraph.", "## A subheading", "Next paragraph."]
}
```

Each entry gets its own page. `topics` and `photo` are optional; topics become filters once there is more than one. This repository is public, so keep confidential drafts out of it. The newsletter form sends sign-ups to the same receiver as enquiries; set `subscribeUrl` to link to a newsletter provider instead.

## Wasted hours calculator

Hours per day are people multiplied by hours each. Ghost employees are that total divided by an 8-hour day, and a month has 22 working days. The starting example is the team's own: 5 people losing 2 hours a day is 10 hours a day, 220 hours or 27.5 working days a month, and 1.25 ghost employees.

## Enquiries and checks

Set `RESEND_API_KEY` on the server (a Resend key with sending access only) to email enquiries to `contact@crystalsteed.in`. Resend must first verify the `crystalsteed.in` domain, because the email comes from `enquiries@crystalsteed.in`. `ENQUIRY_TO` and `ENQUIRY_FROM` change those addresses. Never put the key in the code or in Git.

Without that key, enquiries go to `ADVISORY_WEBHOOK_URL`, a trusted HTTPS receiver. With neither, the form offers an email draft. `POST /api/advisory` accepts `name`, `contact`, `serviceScope`, `projectBrief`, `activeMode` (`machine` or `mind`) and an empty `trapField`. An enquiry counts as sent only when Resend returns an email ID, or the webhook answers `{ "success": true }`; otherwise the visitor is offered an email draft. An unfinished enquiry stays in the visitor's browser tab, so an estimate from another page can join it.

After building, run `node --test tests/api.test.js tests/publishing.test.mjs`. With Python Playwright installed, `python tests/studio_smoke.py --channel msedge` checks every page in a browser. The tests never send a real enquiry.

## Security

- `vercel.json` sends the security headers. The Content-Security-Policy allows only the site's own script and the one inline script, named by its hash; the build stops with the new hash if that script changes. Vercel runs the tests as part of the build, so a failing test stops the release.
- `api/advisory.js` accepts posts from this site only, up to 16 KB, 10 every 10 minutes from one address and 5 an hour for one contact. It delivers a repeated enquiry once, rests for 30 seconds after five receiver failures in a row, and writes JSON logs without personal details.
- `server/guard.js` keeps those counts in Redis when `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_` names) are set on the server. **Without them each running copy of the function counts alone**, so set them for production.
- `node tests/attack.mjs` attacks a local copy and lists what is stopped. `node tests/local-server.mjs . 4173` serves the built site with its real headers and a pretend receiver.

## Assets

Brand marks are from Simple Icons; versions and notices are in `vendor/NOTICES.txt`. Portfolio images are the team's development and demo dashboards. The archived mascot demo, `bright.html`, stays in Git but is not part of the site.
