# Sunset Coast

[Play Sunset Coast](https://magenta67.g-datalabs.com/), the main game since 23 December 2026, [compare the two looks](https://magenta67.g-datalabs.com/coast/compare.html?v=22) or [play the original](https://magenta67.g-datalabs.com/classic/). Both versions use the same online rooms. Open Online, select Make a room, then Copy invite link to invite a friend to this version. Players on the original can join with the room code.

From the web root, run `python3 -m http.server 6767 --bind 127.0.0.1`. Open [Sunset Coast](http://127.0.0.1:6767/), [the original game](http://127.0.0.1:6767/classic/) or [the comparison slider](http://127.0.0.1:6767/coast/compare.html?v=22). The preview needs HTTP because it fetches the shared page layout.

The game's page is `index.html` in the web root, made by `build.py` from `tools/home.html`. It fetches its menus from `classic/`. `coast/index.html` only forwards old links to the root. Saves sit under the `sunset-coast:` prefix. On a first visit with no career there, `preview.js` copies the original's progress across once and leaves the original's saves alone. The root page registers the service worker, which keeps the files in this folder for playing offline, so run `build.py` after any change here.

## How the look works

- `preview.js` reuses the original layout and its matching game module. The preview import map loads the same Three.js build through `three.js` so the cave floor can keep its puddle shader on devices using simple lighting.
- `drive.js` shares the sun, weather, time of day and the repeating brush texture from `brush.js`. `paint.js` wraps the sky illustration around the dome, shades the fastback and places colored reflections under the car and streetlights.
- `night.js` paints the reach of the headlamps, the pools under the nearest three streetlights and the spray behind the tyres. `paint.js` and `land.js` share its beam function and the car positions. It adds no lights to the scene.
- `sun.js` adds a glow and eight-step light shafts to the High grading pass when the low sun is in view. The vertex shader samples the sun's disc nine times to find how much is hidden. The shafts stop at the first automatic graphics reduction and never run on iPhone or iPad.
- `stars.js` fades in a fixed star field as the atmosphere thins. Its stars have a minimum size in rendered pixels so they stay visible when the game reduces resolution.
- `horizon.js`, `sea.js`, `land.js` and `palms.js` draw the headlands, cloud banks, breaking waves, fields and trees. `bayview.js` fits the two original signs to the cinema walls, marquee and garage roundel.
- `wildlife.js`, `animal-models.js` and `coats.js` reuse the game's animated joints and instancing. Shared markings line up on both levels of detail. `tracks.js` batches contact shadows. `birds.js` and `marine.js` handle the airborne and underwater flocks.
- `deep.js` paints Atlantis: the water in every direction, the surface from below, pools of light on the sea bed, and new coral, kelp, anemones, rocks and crystals on the game's own positions and colliders. `land.js` colours the deep sand.
- `fire.js` draws every flame as four translucent inks with torn edges: nitrous, afterburner, burning tyre tracks, the derby's gas jets, the rocket, the cave torches, re-entry and lava. It also draws the geysers' steam.
- `verge.js` lays the dirt beside every road again so that it follows the ground and frays into the grass. It also draws a one-metre map of the asphalt, which tells junctions where they end, and gives the road its worn patches, cracks and, on Cinder Isle, ash and embers.
- `props.js` carves the boulders, with a lighter model for the distance, and stands the race boards on posts. A board turns to face the camera.
- `town.js` draws the town: thirteen building designs made from walls, windows, doors and roofs in code, with one material that paints clapboard, brick, shingles, logs and stone. They replace the scanned models and keep their footprints, because the car collides with the outline of the originals. Houses take their colour from the lot.
- `oldtown.js`: Magnolia Bluff, Wharf Row, Mossport, the chalet, the live oaks and their moss.
- `cabin.js` paints the interior. The trim leans towards olive before the colour grade so that black stays black. Sunlight is traced back through the windshield and side windows.
- `coast.css`, `wordmark.svg` and the instrument canvas in `drive.js` style the menus and driving displays. `map.js` tints the shared map image once while preserving terrain gradients and bright roads. The game still draws the live GPS, vehicles, pins and race route.
- `traffic.webp` contains 14 stock minimap portraits. Custom colors and cars use the normal photo queue. To rebuild the sheet, sort `Roamers.cast(__game)` by kind then color, append player Shelbys in magenta and `Split.PAINT`, and use `CarIcons.shoot` for each cell in a four-column grid. Update the matching keys in `map.js`.
- `original.webp` and `poster.webp` are gameplay captures for `compare.html`. Both use the Bayview spawn, golden hour, chase camera, High graphics, upscaling off and HUD off at 1366 × 768. They load only on the comparison page.
- [Compare the wildlife](https://magenta67.g-datalabs.com/coast/compare.html?v=22#alligator) using ten pairs of in-game close-ups. The files in `wildlife/` use matching camera positions for Coast 5 and Coast 6. Only the selected pair loads.

## Rendering and controls

- `ink.js` adds the print colors and edge shading to the existing High and upscaling passes. Direct and split-screen views use a framebuffer copy. On supported iPhones and iPads the main camera shares linear-light shaders with the mirrors. The mirror gets its colors in its existing pass. VR skips screen-space ink.
- On High, the first automatic graphics reduction keeps the existing shaders and antialiasing. When the game is still rendering at full size, the 3D target drops to 7/8 on each axis. The HUD stays at full size. The copied smoothness report includes `settings.art` and `settings.artScale` alongside the engine's own resolution setting.
- `scope.js` replaces `InstLod.update`. It keeps trees, clouds, streetlamps and meadow grass that are inside a padded cone around the view or within 172 m, and repacks them before drawing when the camera turns 4.3 degrees or moves five metres. The mirror draws only the nearby part of each buffer. It also skips herds outside the picture, seabed tubes far from the shore and the matrices of hidden groups. Distances for near and far models still come from the engine. VR draws every instance.
- `render.js` prepares materials during startup and simplifies reflections. `traffic.js` checks road connectivity, stages the opening drivers and substitutes lighter models for distant roaming cars while drawing. The original simulation still picks their routes and handles collisions.
- `handling.js` removes launch wobble and puddle pull from both local drivers' steering on asphalt. It keeps the rain grip penalty and limits the extra loss of steering in deep water.

## iPhone and iPad graphics

- New Coast saves default to Low with upscaling off. Existing choices remain available in Settings. The 3D view runs without multisampling. A single-sample ink pass softens strong edges using the same four texture samples as the outlines.
- `three.js` reduces the size of chrome, sky and weather reflections and the lit window masks before upload. Check the PMREM generator's size hook when upgrading the pinned Three build.
- `mobile.js` packs static scenery colors, normals and texture coordinates within their valid ranges. Vertex positions stay full precision. The engine retains the CPU data and can upload it again when a player returns. The cache starts evicting unused GPU buffers after three seconds and ordinary material textures after 6.5 seconds. It spreads the work across frames.
- If the graphics context is lost, the local simulation stops until it returns. Coast switches to Low, rebuilds reflections and resets GPU timers. The engine can still reload on Low after four seconds if the browser cannot restore the view. A copied smoothness report includes object counts, releases and losses under `settings.coastCache`. These counts do not measure bytes or driver memory.

## Checking changes

The hooks target game build `828fd23bd5`. When updating the shared game, check the shader insertion points, the first adaptive graphics step, the steering calculations in `Vehicle.drive` and the Three.js import map.

Once the start button appears, run `(await import('/coast/check-handling.js?v=22')).checkHandling()` in the preview console. The 36 wet-road checks use a separate car and restore the weather. In split-screen, pass `Split.P2` to the same function to check the second driver's controls.

For a repeatable local drive, start the server above and run `node coast/check-drive.mjs` with Chrome and the optional Playwright package available to Node. Use `--rain` for a wet night, `--lite` for the lightest adaptive setting or `--touch` for an emulated landscape phone. The test opens an isolated profile, checks steering, shaders and save separation, then samples 340 frames per road after 20 settling frames. It follows the same camera path on each run. Traffic still varies. These figures exclude loading and the first frames after moving between roads. A touch viewport tests layout and shader selection on the host GPU. Use a physical phone to measure mobile performance.

Use `--wildlife` to visit eight groups of animals. The route targets nearby members of each species because the lighter forest changes where they spawn. Use `--iphone` for the iOS settings at 852 × 393 with touch controls, or `--recover` to also simulate losing and restoring the WebGL context. Set `BROWSER_PATH` to a local Chromium-based browser executable to run the same checks there.

Run `node coast/check-drive.mjs --handheld` for a 1920 × 1200 viewport at 1× density. It checks that green terrain survives on the shared map, then compares bright patches of sky at full resolution and 55% render scale as the camera turns slightly. This runs on the host GPU.

## Opening artwork

The built-in image generator used `../assets/garage_shelby.webp` as the reference for `bayview.webp`. The original prompt follows.

Use case: stylized-concept
Asset type: widescreen 16:9 full bleed illustration, 2048x1152, background art for a premium arcade driving game. Pure illustration only. No words or graphic overlays.
Reference: use the attached vehicle as the car design guide only. Draw a custom, highly dynamic low camera front three-quarter view, speeding towards the left, of this glossy HOT PINK magenta 1967 fastback with chrome bumper, glowing round headlights, recessed grille with two inner rally lights, hood scoop, chrome rims, large black tires. No racing stripes or decals, no text.
Composition IMPORTANT: Asymmetrical! Large entire car occupying the RIGHT 60 percent of the painting between x=39% and x=96%, its roof at y=40%, tires at y=83%. Low, wide, powerful, the star. Leave the upper left quadrant spacious open sky in a deep rich dusky violet where a title will be added separately later. Bottom left is deep navy asphalt with a few long motion streaks. No frame or borders. Horizon about 55% from top. Driver hidden in dark indigo reflections.
Scene: One glorious sunset drive at speed on a curving ocean cliff highway by a tropical seaside town. Behind the car a brilliant large glowing pale yellow low setting sun disc at x=68%, y=36%, scattered long windswept golden coral peach and pink clouds, violet and periwinkle overhead sky. A few tall iconic dark richly illustrated palm silhouettes framing the RIGHT edge. Layered lavender coastal headlands, far tiny lighthouse on a point near the center, shimmering sunlit ocean on the left. A thin guardrail, long speed streaks and hot pink and gold specular reflections on the road.
Art direction: extraordinarily polished hand inked and screenprinted retro Japanese city pop racing cover art, cinematic anime background painting meets bold graphic vintage motorsport poster. Gorgeous painterly cel shaded highlight shapes on hot fuchsia body reflecting peach sky, sparkling white glints, confident deep purple-black ink contours, fine hatching, clean graphic shadows, subtle paper grain. Intense rich saturation and atmospheric perspective. Soulful and nostalgic, not photographic, not 3D render. No text, no type, no logo, no watermark, no other cars, no UI elements.

## Sky artwork

The built-in image generator used `bayview.webp` as the style reference for `cirrus.webp`. The prompt follows.

Use case: stylized-concept. Create a new game texture. Use the reference ONLY as inspiration for the SKY palette, painted highlights and art style. Very wide 3:1 panoramic seamless horizontally tileable band of pure luminous SUNSET SKY ONLY, edge to edge. Japanese city pop vintage animation background. Make an exquisitely hand-painted and screenprinted sky asset with confident crisp stylized cel-shaded long wisps, small and medium thin scattered clouds across the WHOLE panorama. Delicate elongated, peach-gold streaks of sunlight on underside of flamingo pink broken cloud tendrils over rich violet. Sweeping and atmospheric with detailed expressive dry brush strokes. Gradient across height, deep indigo grape at TOP, hot coral with fuchsia at middle, glowing orange-gold and pale apricot light at very bottom. Clouds scattered all the way down the sky with more detail in bottom half. Left and right edges should match. Striking golden hour tropical skies. No sun disc, no moon, no stars. STRICTLY ONLY SKY AND CLOUDS. No ground, no water, no skyline, no mountains, no horizon line, no birds, absolutely no cars, no palms, no objects, no text, no frames.
