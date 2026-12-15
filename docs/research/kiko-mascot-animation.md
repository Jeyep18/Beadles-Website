# Animating Kiko on the landing page

Research checked December 15, 2026. This is a planning deliverable. It does not approve new dependencies, paid plans, CSP changes, external AI services, or sending the mascot art to a third party. Prices are USD; recheck them before buying.

## Why the current version can't get there

Kiko exists only as flat PNGs, one pose each: `kiko-hero.png` (480Ã—476), `kiko-empty.png` and `kiko-error.png` (320 px wide) and the 180 px app icon. The repository has no layered source. Browser code (motion, CSS, SVG) can only move, rotate and scale those pixels as rigid pieces. Both attempts so far hit that limit: the SVG redraw was off-model, and the cut-out puppet stayed stiff.

Real movement needs two things the project doesn't have yet:

1. **Kiko split into parts:** body, head, each flipper, feet, scarf, tuft, eyes (open and closed) and beak (open and closed), with the areas hidden behind other parts painted in.
2. **A tool that animates those parts properly:** a 2D rig that bends and squashes them (bones and meshes), a 3D skeleton, or new frames drawn or rendered one by one.

## Options

| Option | How it gets real movement | What ships to the browser | Who makes it, and cost | Fit for the landing peek |
| --- | --- | --- | --- | --- |
| **Rive** (2D bones, meshes, state machine) | Meshes deform raster images by moving vertices, which can be keyed on a timeline or driven by bones ([meshes](https://rive.app/docs/editor/manipulating-shapes/meshes)). SVG imports as editable vectors; PNG and WebP import as images ([importing assets](https://rive.app/docs/editor/fundamentals/importing-assets)). | `canvas-lite` runtime: 222 KB brotli, 707 KB raw, mostly WASM ([runtime sizes](https://rive.app/docs/runtimes/runtime-sizes), January 2026). The lite build drops the text, layout, audio and scripting engines ([npm](https://www.npmjs.com/package/@rive-app/canvas-lite)). | Usually rigged and animated in the Rive editor, a visual tool. Free exports play a Rive splash screen; Cadet ($9 per seat per month) exports without it ([pricing](https://rive.app/pricing), [exporting](https://rive.app/docs/editor/exporting)). The runtime and its file format are open source (MIT), so a script can also write a `.riv` directly, as was done for Kiko (see below). A generated file can't be opened in the editor. | **Best fit.** Keeps the flat sticker look and adds bending flippers, blinking and squash and stretch. A state machine runs peek, press and hide. Duolingo uses Rive for its interactive characters ([Rive case study](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life), [Duolingo blog](https://blog.duolingo.com/world-character-visemes)). |
| **Lottie / dotLottie** | Vector animation played back. Authored in After Effects or Lottie Creator. | dotLottie's WASM engine is about 500 KB compressed and is fetched when the first player is created ([README](https://unpkg.com/@lottiefiles/dotlottie-web/README.md)). | Lottie Creator is free for 5 exports, then $19.99 per month (Individual, billed yearly) ([help centre](https://help.lottiefiles.com/hc/en-us/articles/15418024472345-Is-Lottie-Creator-free), [pricing](https://lottiefiles.com/pricing)). The sources checked don't document bone or mesh rigging in Lottie Creator. | Fine for playback, but a heavier runtime than Rive and weaker for rigging a character. |
| **Spine** (2D skeletal) | Bones, meshes and IK. Meshes need the Professional licence. | Web runtimes exist; their size was not checked. | One-time licence: Essential $69, Professional about $369 to $439 depending on region and promotion, for revenue under $500k ([purchase page](https://esotericsoftware.com/spine-purchase)). | Strong tooling built for games. More than this page needs. |
| **Frame-by-frame video** (drawn by an animator, or AI image-to-video) | Every frame is a new drawing, so the whole body moves freely. | A video file. Safari doesn't play VP9 transparency, so HEVC with alpha must be listed first. Alternatively, the "stacked alpha" method stores colour and alpha in one AV1 or HEVC video and combines them with a small WebGL shader. In the article's demo, the stacked AV1 file was 460 kB, against 1.1 MB for VP9 and 3.4 MB for HEVC ([Jake Archibald](https://jakearchibald.com/2024/video-with-transparency/), August 2024). | An animator's fee, or AI credits. The sources checked don't confirm native alpha output from Veo, Kling or Runway. Adobe Firefly Video has a transparent-background option ([Adobe](https://helpx.adobe.com/firefly/web/work-with-audio-and-video/work-with-video/generate-videos-with-transparent-backgrounds.html)). Most generators need background removal afterwards ([img.ly benchmark](https://img.ly/ai-benchmarks/findings/transparency.md)). | The most fluid result, but playback is fixed, so the Late press has to be timed to a frame. AI output can drift off-model (scarf, face, proportions) and needs checking frame by frame. |
| **3D** (image-to-3D, then rig and animate) | A real 3D skeleton. | Real time: three.js alone is about 140 to 150 KB gzipped, before models and textures ([three.js forum](https://discourse.threejs.org/t/8kb-gzipped-size-increase-in-0-181-0-recommendation-on-tooling-to-analyze-package-size/87880)). Or pre-render to an alpha video (see the previous row). | Meshy can build a model from `kiko-hero.png`. Its auto-rig and animation library cover humanoid and four-legged models; its creature "Smart Rig (Beta)" can't use the animation library and exports GLB only ([Meshy rigging](https://docs.meshy.ai/en/webapp/guides/3d-model/rigging)). A penguin will likely need rigging and animating by hand in Blender. | The heaviest pipeline. It turns Kiko from a flat sticker into a 3D character unless toon-shaded. Worth it only if Kiko should go 3D across the whole brand. |

## Site constraints

- **WebAssembly and the CSP.** Rive and dotLottie both run on WASM. Because the current header sets `script-src 'self'`, browsers won't compile WebAssembly until `'wasm-unsafe-eval'` is added to `script-src` ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)). That is a change to `frontend/public/_headers` and needs coordination under `AGENTS.md`.
- **Self-host the WASM.** Rive's React runtime fetches `rive.wasm` from unpkg by default ([preloading WASM](https://rive.app/docs/runtimes/react/preloading-wasm)). The current `connect-src` would block that, so the site should serve the file itself. dotLottie also needs `worker-src blob:` unless its worker file is self-hosted ([README](https://unpkg.com/@lottiefiles/dotlottie-web/README.md)).
- **Sync with the page.** Rive is replacing Events with Data Binding, where the app watches view-model properties, including triggers ([migration guide](https://rive.app/docs/editor/data-binding/migration-guide), [web parameters](https://rive.app/docs/runtimes/web/rive-parameters)). The exact web listener API needs confirming in a small test. A timed fallback, which changes the mark at the known press frame, also works.
- **Load it only where it shows.** Whatever ships should load after the hero, on desktop only, and fall back to the still image under reduced motion.

## Recommendation

**Rive, in 2D.** It keeps Kiko's exact look and adds real deformation: flippers that bend, squash and stretch, blinking and an opening beak. A state machine drives the peek, press and hide sequence. It adds about 222 KB, loaded only on desktop.

What it takes:

1. **Layered art.** Best: the original layered file Kiko was drawn in (PSD, Figma or Illustrator), if one exists. Otherwise, a faithful layered redraw by a designer, or a parts kit cut from `kiko-hero.png` with hidden areas painted in. An artist should finish the open-eye and beak shapes.
2. **Rigging and animation in the Rive editor**, by John, the frontend collaborator, or a hired Rive animator. A Cadet seat ($9 per month) at export time removes the splash screen.
3. **Integration:** `@rive-app/react-canvas-lite` (a new dependency), self-hosted WASM, the CSP change, lazy loading, the reduced-motion fallback and tests.

If 3D is the real goal: build the model with Meshy image-to-3D, rig and animate it in Blender, then pre-render a stacked-alpha video for the landing page. Real-time three.js can wait until Kiko needs to react live.

## Decisions needed

- Path: Rive, video or 3D. **Decided December 15, 2026: Rive** (John).
- Who makes the layered art and the rig. **Done in code for now** (see below); an artist or Rive animator can replace it later.
- Approvals: the new dependency, the CSP change, any paid plan, and any external AI service that would receive the mascot art. John approved Rive; the `_headers` change still needs the frontend collaborator's review. No paid plan or external service was used.
- Meanwhile: keep the current puppet version, or take Kiko off the landing page until the real animation exists. **The puppet was removed.**

## What was built (December 15, 2026)

- **Art.** Kiko's parts were traced from `kiko-hero.png` into vector shapes in his exact palette: head, face, eyes (open and happy), beak and mouth, cheeks, tuft, scarf, flippers and feet. The hero holds a clipboard over his lower body, so the torso and belly below the scarf were drawn to continue his outline. The open eyes follow `kiko-empty.png`.
- **File.** A Python script writes `frontend/public/mascot/kiko.riv` (about 21 KB) directly from Rive's open runtime format. It contains a clipped head and two independently rigged flippers, cubic easing, one 3.94-second animation and a state machine named `kiko`. Because it was generated, it can't be edited in the Rive editor. Changes go through the script.
- **Choreography.** Kiko peeks around the right edge, blinks, grips the card and reaches for Amihan?s Late button at 2.30 s. He smiles, releases the edge and ducks back. Only his head and flippers are drawn. The implied full figure is two-thirds of the card height, scaled down when space is tight.
- **Runtime.** `@rive-app/canvas-lite` 2.60.0, pinned. It loads only when Kiko plays, as a 63 KB gzipped JavaScript chunk plus a self-hosted WASM file of 385 KB gzipped (935 KB raw); the WASM fallback CDN is turned off. `frontend/src/app/kiko-rive.tsx` runs once per page load, on screens 1,200 px wide or wider with at least 94 px beside the card, and never under reduced motion. It changes the mark when the animation's own clock reaches the press, using `onAdvance`, so dropped frames can't put the press out of step.
- **Deprecations.** Version 2.60 deprecates Rive Events, state machine inputs and state-change listeners in favour of data binding. The integration uses none of them: only `stateMachine`, `onLoad`, `onLoadError` and `onAdvance`.
- **CSP.** `frontend/public/_headers` now allows `'wasm-unsafe-eval'` in `script-src`. On a local `wrangler dev` server, Kiko played with the change. Without it, the browser blocked the WASM and Kiko never appeared; the rest of the page still worked.
