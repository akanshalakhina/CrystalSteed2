---
name: crystalsteed-gsap-scrolltrigger
description: Edit and test reversible GSAP ScrollTrigger and MotionPathPlugin scenes for the two CrystalSteed homepages, including the florist story, stage selection and responsive refresh.
---

# Scroll scenes

Read `src/director.js` and `src/director.css` first. Keep character art, text and the original guide clips in the corresponding template. Work in source and rebuild with `node build.mjs`.

## Ownership and geometry

- Leave the browser in control of wheel, keys, history, links and touch. Use `linkTimeline` for scroll-synced playheads. Never add a second smoother, fake body height, global `preventDefault` or a second pin inside the sticky chapter.
- Derive the start and end functions from untransformed layout via `layoutTop`. Read measurements during `measure()` or refresh. Use `refreshSoon` when fonts, media or an expanding service can affect section heights. Do not measure a transformed card in a progress update.
- In `pageScenes`, animate normalized progress on a proxy, then apply `scalar()` to one CSS custom property on the nearest section. `revealPanel` keeps a separate depth channel for whole portraits. Avoid overwriting Three.js, clip or pointer transforms. Never split the face from the neck.
- For a new section, assign an entry type with `add` alongside the current section list. Choose responsive CSS endpoints and preserve the `:focus-within` override. Use the existing sine or power ease, not spring or elastic motion. Always leave copy readable at rest.

## Story contract

- `measure()` gives `storyScene()` its start and reading distance. If both columns cannot fit under the header, use the visual's entry instead of sticky positioning. Preserve native CSS sticky only where there is room.
- Share the four ordered phases between timeline labels, the interactive list, the phone and the progress indicator. `studio-scroll-step` selects the existing dark phone state, and `studio-scroll-story` updates the existing bright card. A manual action owns the stage until the visitor scrolls a meaningful distance.
- The paper plane uses normalized cubic paths cached by MotionPathPlugin. Adjust path endpoints and the bank angles together. Check the first and last positions at phone width and test reversing mid-leg.
- Register triggers inside the director's GSAP context. Dispose additional observers and listeners through `disposers`. Kill manually started tweens in `unmount()` as these can be created outside the context. Never kill every trigger on a host page.

## Verification

Test both directions at 4%, 32%, 60% and 95% of the bouquet trigger range. Confirm the post, enquiry, confirmation and pickup respectively. Check again after changing services or resizing the viewport. `StudioEngines.ScrollTrigger.getById('cs:bouquet')` should exist once while enabled. All project triggers should disappear on pause. See https://gsap.com/docs/v3/Plugins/ScrollTrigger/ and https://gsap.com/docs/v3/GSAP/gsap.context()/.
