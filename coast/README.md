# Sunset Coast

[Play Sunset Coast](https://magenta67.g-datalabs.com/coast/) or [play the original](https://magenta67.g-datalabs.com/). Both versions use the same online rooms. Open Online, select Make a room, then Copy invite link to invite a friend to this version. Players on the original can join with the room code.

A separate art direction for Magenta '67. From the web root, run `python3 -m http.server 6767 --bind 127.0.0.1`. Open [Sunset Coast](http://127.0.0.1:6767/coast/?v=4) for the preview, [the original game](http://127.0.0.1:6767/) or [the comparison slider](http://127.0.0.1:6767/coast/compare.html). The preview needs HTTP because it fetches the shared page layout.

The preview uses its own browser saves under the `sunset-coast:` prefix. It starts with a fresh car and career. The original game keeps its own progress. The preview registers no service worker.

- `preview.js` reuses the existing interface and loads its matching game module. It attaches the new visuals when the game becomes ready.
- `drive.js` sets the instrument panel and day and night colors. `paint.js` wraps the sky illustration around the dome, shades the fastback and adds brushed reflections to asphalt. `palms.js` replaces the near and middle distance models of the street palms.
- `ink.js` applies outlines, stepped shading and halftone to the rendered world. It uses a full-screen color copy on each frame, including when graphics are set to Balanced or Low. VR and the rear-view mirror skip this pass.
- `original.webp` and `poster.webp` are gameplay screenshots for `compare.html`. Both use the same position in Bayview, golden hour, chase camera, High graphics, upscaling off and HUD off. The game does not load these comparison images.
- `coast.css` and `wordmark.svg` style the launch screen, HUD and menus. The preview uses the original control bindings and race logic.
- `handling.js` removes launch wobble and puddle pull from the driver's steering on asphalt. It keeps the rain grip penalty and reduces the extra loss of steering in deep water. The adjustment depends on the yaw calculations in `Vehicle.drive` from build `828fd23bd5`. After updating the shared game, run `(await import('/coast/check-handling.js')).checkHandling()` in the preview console once the start button appears. This runs the bundled physics on a separate car.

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
