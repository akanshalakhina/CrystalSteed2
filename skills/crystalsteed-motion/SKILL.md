---
name: crystalsteed-motion
description: Design and implement short Motion for JavaScript responses for CrystalSteed mascot nameplates, guide expressions, keyboard controls, messages and Lab feedback, without interfering with scroll or supplied video.
---

# Local interaction choreography

Use the prebundled Motion Mini `animate` with `stagger` and `hover`. This is vanilla JavaScript; there is no React runtime. Keep the shared director as the only integration point. Reserve GSAP for scroll playheads and paths.

## Implementation

1. Identify the property owner. Use a nested glint for pointer feedback, a thumbnail image for a mood change and the new message for a story response. Do not animate a GSAP-owned variable with Motion, and do not animate the same property on the same node from two libraries.
2. Pass full CSS keyframes to `cue()` in `src/director.js`. Mini accepts CSS properties, not a synthetic x/y shorthand. Use seconds, a single settle and a short distance. An example is `cue(icon, { translate: ['-5px 0px', '0px 0px'], opacity: [.55, 1] }, .38)`. Reuse `sequence()` for rows of related items. Stagger secondary details only — never make a user wait for the heading or the call to action.
3. Place response bindings inside `interactions()` or a scoped story listener. Register the disposer from `hover()`; also support real click, keyboard focus or tap. Never depend on hover for information. Avoid moving the hit target out from under the pointer.
4. `cue` cancels any previous animation on that element and restores the original inline styles on completion. Start only while active, cancel on hidden tabs and remove listeners on pause. Cancel stale messages on reverse scrolling so a future order cannot appear on an earlier slide.
5. Keep Crystal's eyes open and use her existing speech and Doctor Steed's wave clips. No head rotation, neck displacement, bobbing, bounce or body warping. Move the complete portrait as a single surface. Use shadow or light on nameplates, not a second copy of a face.

## Verification

After `node build.mjs`, hover and click both guides, change moods quickly, drag and release the Lab sliders, then use keyboard navigation. On touch, check that the corner guide is quiet by default and expands on tap. Check that a rapid reverse scroll leaves only current replies visible. Pause while a response runs; the original inline styles must return. Confirm a fresh reduced-motion visit stays usable offline, including the opt-in control.

References: https://motion.dev/docs/animate , https://motion.dev/docs/hover , https://motion.dev/docs/stagger .

## Original portrait

`src/duet.js` owns the opening portraits; do not attach earlier video overlays to this different pose. `duet-greet` and `duet-scroll` are its two event inputs. Only use the original clips on their matching secondary poses. Test both drag directions, a vertical touch-scroll, Escape, pause/resume, and inspect the earring and far ear at maximum focus. Keep the original pixel origin if re-cropping.
