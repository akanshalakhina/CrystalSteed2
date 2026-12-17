# CrystalSteed

- [Dark Blue](./index.html) — default interactive homepage
- [Bright Blue](./bright.html) — alternative homepage

Two local versions of the same project. No hosting or account is needed to view either finished HTML. Each contains its own fonts, images, videos, art and browser engines. The contact action prepares an email draft; it does not submit to a server.

## Edit and rebuild

The HTML templates in `src/` contain the two previous designs and their original embedded assets. The shared CSS and JavaScript director are separate for editing. The two SKILL.md documents in `skills/` are project-specific guides for maintainers or a compatible coding agent, not a global install.

1. Keep this directory together. Change the source, not a generated page.
2. From this directory run `node build.mjs` with Node 20 or later. The offline build regenerates `index.html` and `bright.html` in the repository root. No npm install required.
3. Double-click either rebuilt page and test without a network connection. Use **Play full animation** in the opening section to start the mascots and the full scroll scenes together. The opening playback button is the only pause control. In the main design, the colour menu offers Blue Current and Pearl Light. The guide cursor is always on for mouse and pen users and hidden on touch screens. On a hosted site, `?motion=full` previews full playback even after a previous pause. Pressing pause removes the preview flag and remembers the new setting.

## Runtime

GSAP 3.15.1 (ScrollTrigger, MotionPathPlugin) controls scroll and the dark story flight. Motion 12.43.0 (mini animate, stagger, hover) handles brief responses. The original media and Three.js rendering, when present, remain separate. The routing code has no server calls, tracking or CDN dependencies.

The bundled engines in `vendor/engines.js` are included with notices. `vendor/entry.js` records the imports. Bundled versions are in `vendor/versions.json`. The browser bundle was built with esbuild 0.25.10, using an IIFE named StudioEngines, ES2019 target, inline legal comments and minification. Rebuilding the website does not require rebuilding that bundle.

## Acceptance checks

- Test offline at a wide desktop size, in a short laptop window and at phone width. Resize while scrolled down; menus, focus and anchors must still work.
- Move over each mascot, select a mood, and use the Lab sliders. Keep the character silhouettes intact.
- Slowly scroll the four flower-shop stages in each direction. Check the dark manual demo and the bright keyboard-activated list. No scroll lock on mobile.
- Pause and resume twice near the form. No duplicated triggers, blocked form controls or invisible text. With reduced motion enabled, check the inline play button, restrained section fades and unpinned story before opting in.

## Service and contact interactions on the main page

- Together is shown by default. Drag the paper plane to Doctor Steed’s raised hand, or use the button or Enter to send it. A missed throw returns to the start. Tap the confirmation to reset. The enquiry and reply are an illustration only.
- Marketing and Automation keep their individual examples. A guide link selects its matching service; switching tabs updates the contact selection without erasing typed fields. The tabs support Left, Right, Home and End.
- Scroll into Contact to reveal the two guides above Let’s talk. Scroll up to reverse it. The button focuses the first empty contact field. It does not submit the form or open an email client.
- Both new interactions draw the original portrait parts on demand. The arm follows the target with fixed-length shoulder and elbow links. When the scene rests or leaves the viewport, it stops requesting animation frames. Reduced motion shows a static greeting and immediate handoff results.
- To check the two interactions with motion explicitly enabled, open `?motion=full&guide=both#services` and `?motion=full#contact`. No remote images, fonts or scripts are required.

## Living portrait update

Both opening scenes use separate masked layers from the supplied back-to-back portrait. Keep the two transparent WebP layers in `art/` alongside the templates. `src/duet.html.in`, `src/duet.css` and `src/duet.js` control that interaction. The build embeds both layers and the rig. There are no image fetches at runtime. No external AI, camera or microphone is needed.

- Hover or tap either guide, drag right for Crystal or left for Doctor Steed. Return to the pair via Both guides or Escape. Left and right keys work when the guide controls have focus.
- The original coordinate space is 1600 by 900. Crystal's crop starts at (256, -32) and Steed's at (720, -32); the top padding lets ear tips stay in frame. Keep canvas and SVG coordinates registered when replacing a layer.
- Local deformation fields sample the supplied art, not a succession of deformed frames. Hair and eyes move independently; the camera transforms the intact figure. Keep both eyelids open. The original greeting clips still appear outside the opening scene. This is layered 2D animation, not a full 3D character or generated video.
- Full playback opens with alternating greetings, then idles between turns. A direct hover, tap, keyboard selection or drag takes priority over the loop. Character updates stop outside the opening section.
- A reduced-motion visit without a saved choice uses gentle mode: no automatic camera motion, only gaze and light responses, scroll-linked fades and discrete story steps. An explicit pause returns to the original poses and disables scroll effects. The initial preference is resolved in `src/playback.js` before paint.
