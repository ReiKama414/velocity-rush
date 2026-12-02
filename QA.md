# QA log

Environment: built-in browser pane, Chromium/ANGLE on NVIDIA RTX 5060 Ti, 1024x768 viewport, DPR 1. Screenshots were reviewed in-session (not yet archived to disk).

## Measured
| Metric | Value | Notes |
|---|---|---|
| Track build + world load (Metro) | 271 ms | `performance.now()` around `loadRace` |
| Draw calls / triangles (Metro, race view) | 275 / 104k | `renderer.info` over 30 forced frames |
| Draw calls / triangles (Granite Pass) | 315 / 108k | `__perf` |
| GPU+CPU render cost | 0.65 ms/frame (30 forced renders, 1024x768) | gl.finish may not fully block; treat as lower bound |
| Frame rate | 30 fps | The pane throttles rAF to 30 fps; NOT a game limit. 60 fps not yet proven |
| Min corner radius (Metro) | 92 m | `track.minRadius` |
| Lap time (autopilot, Granite Pass, rally) | 42.99 s | 2.6 km lap |
| Memory | not measured | TODO |

## Functional tests
| Feature | Result |
|---|---|
| Title -> setup -> race via real clicks | Pass |
| Countdown -> GO -> racing | Pass |
| Accelerate to 223 km/h on keyboard injected input | Pass |
| HUD (rank, lap, times, speedo, nitro, minimap) | Pass (visual) |
| Lap crossing + finish + results table | Pass (1-lap autopilot, Granite Pass) |
| Dynamic resolution does not wrongly downscale under capped rAF | Pass after fix (verify-and-revert) |
| Tracks load without errors: Metro, Coast, Pass, Lava, Neon | Pass (no console errors seen) |
| Pause / resume / restart / quit | Not tested yet |
| Settings panel persistence | Not tested yet |
| Touch controls, portrait layout | Not tested yet |
| Audio output | Not listened to |
| Jump airtime, collisions, wall hits | Not individually tested |

## Bugs found and fixed
- `scatter` produced negative `s` -> crash in `instanced` (fixed with `wrap`).
- Curb mesh covered the whole road (extra middle quad) -> fixed.
- Stand back-wall quad z-fought the crowd slope (grey stands) -> fixed.
- Banners mirrored when approached -> rotated.
- Rank shown as 1st during countdown -> ranks computed in countdown.
- Dynamic resolution collapsed to 0.55 under 30 fps rAF cap -> verify-and-revert logic.
- Steering did not create slip (no drift) -> yaw now rotates the car-frame velocity.

## Round 2 (polish pass)
| Item | Result |
|---|---|
| Azure Coast: water, houses, palms, bridge arches | Visible and working; looked over-bright, exposure lowered to 0.88 (not re-checked) |
| Granite Pass tunnel | Works; interior was too pale, added tunnel fog/exposure darkening and darker walls (not re-checked) |
| Mobile 375x812: HUD, touch pads, minimap | Pass (screenshot); left pad steering confirmed (steer = -1) |
| Pause menu (mobile) | Pass |
| Portrait race setup | RACE button now fixed at bottom; showroom car still partly covered, margin raised (not re-checked) |
| Quality low/medium/high/auto switching | Pass, no console errors. Draw calls 396 / 540 / 530 / 468 incl. shadow pass |
| Jump (Metro, 68 m/s) | Airborne ~0.3 s, short; ramp raised 4.2 -> 5.6 m and landing penalty halved (not re-measured) |
| `npm run build` | Pass: JS 914 KB (252 KB gzip), CSS 19 KB |
| Portrait camera | FOV widened and camera pulled back when aspect < 1 (not re-checked) |

## Round 3 (user feedback: collisions, spectators, cars, trees in front of stands)
| Item | Result |
|---|---|
| Trees/lamps/buildings in front of stands | Removed: scenery is excluded from stand ranges (screenshot, Metro start straight) |
| Spectators | Added 3 rows of instanced 3D cheering people (bodies + heads, bobbing in the vertex shader) on top of the crowd texture |
| Car-vs-car collision | Replaced with oriented-rectangle SAT, mass-weighted impulse, spin. 12 s of 8 AI racers: 0 NaN values |
| Wall collision | Uses oriented car footprint (half width/length projected); max |d| 10.5 vs wall face 11.6 in test; hit at 60 m/s and 0.5 rad slows to 24 m/s (maybe harsh, not tuned) |
| Car models | Corners rounded with quadratic arcs, 3 bevel segments, grille, side skirts, exhaust tips, mirrors, wheel arches, 20-segment tyres. Only Phantom/Apex checked visually; others not re-inspected |
Not yet verified: wheel arches on every car, spectator performance on mobile (about 1900 instances per stand set), object collisions with scenery (scenery sits behind the walls, so the walls are the only solid boundary; no obstacles on the road).

## Round 4 (handling and AI, measured with `simulateRace` headless runs and scripted stepRacer tests)
| Finding | Fix | Result |
|---|---|---|
| AI cars rode the walls (2 of 8 cars had 240-290 wall hits per 2 laps) | Wall contact multiplied heading by 0.55 every physics step, so steering could never turn the car away. Heading is now only reduced on a real impact | Max 5-6 hits per car per 2 laps on Metro, Coast, Lava, Neon, Pass |
| AI corner speed too optimistic for low-grip cars | Lateral limit now `13 + grip * 20` (and lower near the wall) | see above |
| Handbrake drift ran to 53 m/s sideways | Yaw can no longer deepen a slide past ~0.7 rad of slip; extra grip grows with slip; drift speed bonus cut to 0.05 | Scripted drift holds ~9.7 m/s slip (about 8 degrees at 70 m/s), counter-steer recovers |
| Acceleration too explosive (0-100 km/h in 1.3 s) | `accelBase = 6.5 + accel * 9` | 0-100 in 2.1-2.6 s, 0-200 in 5.4-7.2 s, top 228-271 km/h; cars now clearly differ |
| Full-lock yaw at speed too twitchy | `1.9 / (1 + (v/48)^2)` | Net turn ~0.8 rad/s at 60 m/s (about 74 m radius) |
| Wall impact penalty | 0.18 -> 0.12 per unit impact | not re-tested in play |
| Difficulty spread (Coast, 2 laps, winner time) | | Rookie 94.4 s, Pro 90.3 s, Legend 85.0 s; field spread 7-11 s |
Not done: real hands-on playtest of keyboard/touch feel; this round is numeric only. Rubber-banding strength is untested against a human who drives well or badly.

## Round 5 (car review: wheels, per-car identity, team logos)
All 6 cars inspected in the showroom (screenshots, not archived).
- Bug found: the earlier "wheel arch" cylinders covered the outer face of every wheel (black discs). Removed.
- Wheels rebuilt: lathe tyre with rounded shoulders, rim barrel, lip ring, recessed dish, hub + cap, 5 lug nuts, 5/6/10 spokes (per car), brake disc (spins) and caliper (does not spin).
- Team logos (procedural canvas decals, fictional brands): APEX MOTORSPORT, VORTEX RACING, BRUTE OFF-ROAD, RS RALLY TEAM, PHANTOM HYPERCARS, MUSTANG SINCE 1966; each has its own emblem, on doors and hood/trunk.
- Flank liveries: apex twin pinstripe, brute hazard stripes, rally checker band, phantom slash pattern, muscle GT stripe.
- Signature parts: apex shark fin + full-width tail bar + round lamps; vortex halo, sidepods, engine cover; brute lifted stance, roof light bar, bull bar, roll bar, fender flares; rally roof scoop, fog lamps, mud flaps; phantom LED strip lamps, side intakes, centre fin; muscle supercharger, triple tail lamps, chrome bumper.
Known: vortex nose lamps look detached; exhaust tips float a little on some cars; logo text partly clipped on rally and brute doors; not yet checked in race view or at distance.

## Round 6 (self-made cars continued, mute)
| Item | Result |
|---|---|
| Round "clock-like" number sticker | Replaced by a rounded race-number plate with team colour band; redrawn once fonts load (not zoomed in to verify the final look) |
| Logo/number placement | Placed in the free span between the wheels so wheels no longer clip decals (rally/brute checked only before the change) |
| Aero kit (diffuser + fins, canards, floor plank), tyre compound colour ring, double wishbone + pushrod on Vortex | Added; Vortex seen in race view, others not re-inspected |
| Vortex nose lamps / exhaust tips | Moved onto the nose / attached to the body (not re-inspected) |
| Mute | Default MUTED. Button on every screen (beside pause during a race), `M` key, "MUTE ALL" in Settings. Measured with the game's audio instance: master gain 0 at start, 0.8 after click, 0 after `M`; setting persists in localStorage (`vr.settings2`) |
Note: because audio starts muted, the sound mix is still unheard by anyone; first-time players must unmute.

## Round 7 (car review, number plate centring, player paint)
| Item | Result |
|---|---|
| All 6 cars re-inspected from front-quarter and rear (apex, rally, brute, phantom, muscle seen at both angles; vortex only in race view earlier) | Tail lights were hidden inside the bodies (z offset too small) -> moved out; stray pink tow strap on Rally removed |
| Logo text clipped ("PHANTOM", "MUSTANG") | Wordmark now shrinks until it fits the plate (fix written; Phantom/Mustang not re-inspected after the fix) |
| Number plate | Digit centred in the plate area under the colour band, auto-sized for 1 or 2 digits; showroom used 7 for every car, now shows the player's own number |
| Player customisation | Setup screen has PAINT: body colour (10 swatches + free colour picker), accent colour (same), race number 1-99, reset button. Applies live to the showroom car and to the race car; saved in localStorage (`vr.paint`). AI numbers avoid the player's number |
| Verified | Selected Rally, body #ff3d8b: showroom car turned pink, number plate band followed the body colour, number "2" centred |
Caveats: accent swatch click in my scripted test did not register (rapid scripted clicks use stale state); the accent control was not verified by hand. Dev server note: Vite sometimes served a stale App.tsx after shell `sed` edits (needed `touch`).

## Round 8 (accent colour, scrollbars, title screen)
| Item | Result |
|---|---|
| Accent colour | Verified with real clicks: blue accent swatch saved (`#2a7bf0`), highlighted in the editor, showroom car's wing, stripes, logo emblem turned blue, and the race car (Apex, pink body) kept body + accent + number 2. Paint survives a page reload |
| Scrollbars | Global thin slanted orange thumb, transparent track (Chrome + Firefox rules). Not seen on screen because nothing overflowed in my test windows; the look itself is unverified |
| Title screen | Rebuilt: neon-highway hero scene (3 cars driving at the camera, skyline, light poles, sun, scrolling road, player's paint on the lead car), new logo lockup, tagline, key-cap hint bar. Seen at 800x595 only; portrait layout and hero framing in portrait not checked |
| Setup screen at 800x420 | Fits without scrolling but the showroom car is hidden behind the panels; stat label column widened to avoid overlap (not re-checked) |

## Round 9 (portrait title check, buildings and lighting, overlapping cars)
| Item | Result |
|---|---|
| Portrait title (375x812) | Found: tagline/logo overflow, cars cut off and overlapping each other (three cars lined up on a diagonal viewed from the side), big pale smear on the road |
| Fixes | Cars now side by side with staggered depth, camera straight ahead, wider FOV in portrait; logo sized by vmin; headlight cones off in the hero scene; light pools / reflection streaks dimmed; poles start in front of the camera |
| Buildings | New `city.ts` tower kit: podium + setback tiers, corner pilasters, rooftop plant, antenna with beacon, neon crown, shopfront band, world-aligned window atlas (frames, mullions, spandrels, blinds, lit/unlit rows) with separate emissive map. Used by the title scene and by the Metro and Neon tracks. Verified visually: title (portrait) and Neon track |
| Lighting | Hero scene: wet-asphalt road with low env reflection, additive neon reflection streaks and light pools, glow sprites on street lights, magenta/cyan/warm point lights on the cars, sun halo. Night window emissive lowered 1.5 -> 0.7 after the first pass blew out |
| Cost | Neon track now 622 draw calls / 236k triangles (was about 275-315 / 105k). 60 fps in the visible pane at 375x812, but mid-range phones are untested |
Not checked: Metro (daytime) buildings after the kit swap, landscape title screen after these changes, the lava/coast/pass themes (they do not use the kit), race-time AI cars bunching together (the user's screenshot was the title scene, but "cars touching" may also refer to races).

## Round 10 (Metro daytime buildings review)
| Item | Result |
|---|---|
| Dev server note | Another project's Vite server listens on `[::1]:5173`, so `http://localhost:5173` opened the wrong app ("ASCII PASSTHRU"). Use `http://127.0.0.1:5173` |
| First look | Towers had a real window grid but were dark and muddy (dark frames x pastel tints). Window atlas, roof and pilaster colours lightened for day, palette tints made near-white |
| After | Bright blue-glass towers with visible storeys, setbacks and rooftop plant, pastel trees in front (screenshot, Metro lap start area, chase cam) |
| Performance problem found | 1349 draw calls / 285k triangles: the cause was NOT the buildings but the rebuilt cars (about 140 meshes per car x 8 cars) |
| Fix | `bakeByMaterial` merges each car's body, each wheel and its loose parts into one mesh per material. Draw calls 1349 -> 659, scene meshes 1306 -> 549 |
| Cost now | 659-682 draw calls, 310k triangles. Forced-render timing (readPixels sync, 40 frames, 800x596): 1.9 ms/frame full, 1.7 without bloom, 1.4 without shadows. Live fps read 14 while the pane was throttled, then 60 |
Not measured: mid-range phones, the Metro track on a battery-powered device. Dynamic resolution had dropped to 0.85 during the throttled stretch and recovers slowly; not re-observed. Merged cars still use the earlier wheel/livery code; I did not re-inspect all six cars after the merge (only the Apex in race view).

## Round 11 (all six cars re-inspected after mesh merge)
Showroom, front-quarter and rear views of Apex, Vortex, Brute, Rally, Phantom and Mustang (Vortex and Brute rear views were not captured: the showroom keeps rotating, so my angle setting was overwritten; their front-quarter views were checked).
| Check | Result |
|---|---|
| Wheels after merge (rim, 5-10 spokes, hub, compound ring, brake disc) | Intact on all six |
| Number plate | Digit centred, shows the player's number (1) |
| Logos | PHANTOM and MUSTANG now fit completely; APEX, VORTEX, BRUTE, RS visible and unclipped |
| Tail lights | Visible on Apex, Rally, Phantom, Muscle, Brute |
| Remaining nits | Vortex wishbones/pushrods are thin and hard to see at this size; Rally diffuser fins show as small dark teeth under the bumper; no car checked at far distance in a race |

## Round 12 (number cut off on every car)
User screenshot: the digit sat too low and its bottom was cut off, on every car.
| Cause | Fix |
|---|---|
| The livery stripe decal overlapped the lower part of the number plate and was drawn over it | Plate raised 0.07, stripe lowered 0.4 and thinned; plate has stronger polygon offset and higher render order; digit smaller (62 / 54 px) and centred at y=74 in the plate |
| Check | Side view of all six cars with fixed camera: 1 (Apex, Vortex, Brute), 23 (Rally), 88 (Phantom), 66 (Muscle). Every digit sits fully inside the plate, centred |
Not checked: how the plate looks in motion at race distance.

## Round 13 (overlap measurement, cost reduction)
| Item | Result |
|---|---|
| Car-vs-car overlap in AI races (90 s, 8 cars, rough 4.2 x 1.9 m box test) | Metro 201 and Neon 270 overlapping pair-frames out of about 2.5 million pair-frames; worst 0.5 m penetration; 0-3 at the start grid. The user's "cars touching" screenshot was the title scene (fixed in Round 9), not a race |
| Triangle breakdown (Metro) | instanced vertex-colour meshes 111k (crowd bodies about 68k, tower roofs), cars 59k, terrain/road 37k, neon + heads 34k |
| Changes | Crowd bodies now a single box (arms removed); far towers drop pilasters, side neon rings and extra roof plant; AI cars use 14-segment tyres and skip lug nuts, brake disc and caliper (player keeps full detail); fewer tower variants |
| Result | Metro 299k -> 253k triangles, 647 -> 564 draw calls; Neon 294k -> 223k, 662 -> 402. Cars 59k -> 48k triangles |
Not measured: real frame time on phones; live fps read 14 in this throttled pane, forced-render timing was not repeated after these changes.

## Round 14 (Coast / Pass / Lava structures and lighting)
Before: Coast hazy and sparse (distant towers only), Pass washed out with no buildings, Lava dramatic but empty and flat-lit.
| Track | Added | Lighting change |
|---|---|---|
| Azure Coast | Seaside town beside the road: pastel plaster houses with terracotta gable roofs, panes and shutters, striped awnings, chimneys; hotels with balconies and a neon sign (`makeCoastal`) | Sun 3.3 -> 3.9 and lower elevation, ambient 1.0 -> 0.62, exposure 0.88 -> 0.8, fog pushed out (260-1500) so the haze is gone; warm point light on the player |
| Granite Pass | Snow-roofed wooden chalets and bigger lodges with lit windows, chimneys, decks (`makeChalet`) | Sun 2.8 -> 3.6, ambient 0.9 -> 0.6, exposure 1.0 -> 0.85, deeper sky, fog 240-1300 |
| Lava Canyon | Forge complexes: dark furnace halls, glowing furnace mouths, tall stacks with fire cones, pipes (`makeForge`) | Three orange point lights travel with the player so cars pick up the lava glow; neon track got magenta + cyan rim lights the same way |
Verified in screenshots (chase cam, autopilot): Coast houses and sea, Pass chalets with snow-capped mountains, Lava forge stacks silhouetted against the sky and glowing cars.
Cost (forced renders, readPixels sync, about 800x730): Coast 1.0 ms, 361 calls, 272k tris; Pass 1.13 ms, 363 calls, 181k tris; Lava 1.61 ms, 413 calls, 210k tris. Coast is the heaviest in triangles.
Not checked: Coast hotels up close, bridge section lighting, tunnel interior after the exposure change, any of this on a phone. Rim point lights add shader work on every material (not measured separately).
Dev server note: it had stopped; restarted with preview_start, it now answers on both localhost and 127.0.0.1.

## Round 15 (tunnel and bridge lighting check)
Checked in race view with the bumper camera (tunnels) and chase camera (bridges), autopilot player.
| Section | Result |
|---|---|
| Granite Pass tunnel (0.14-0.27) | Now dark and moody after the fog/exposure changes: grey ribbed walls, orange wall stripes, white ceiling light bars. `tunnelBlend` read 0.91-0.99 inside. The ceiling bars bloom to fat white streaks; walls are plain grey with no colour accent besides the stripes |
| Neon tunnel (0.7-0.8) | Strong: magenta ceiling lights, cyan wall strips, magenta/cyan rim lights on the car. One cyan bloom streak on the left wall is heavy |
| Azure Coast bridge (0.52-0.72) | Bright and clear: red arches, blue/white rails, sea both sides, mountains. Slight white glare on the left rail near the camera; the sea has no sun sparkle |
| Lava bridge (0.3-0.42) | Glowing orange arches, forge stacks beyond, car lit by orange point lights. Good |
Not verified: the smoothness of the light change when entering/leaving a tunnel. The pane only advanced about 0.005 of a lap in 2.6 s (throttled), so my samples could not show the ramp over time; the values themselves (blend 0.91 to 0.99, sun 0.66 to 0.41, fog near 88 to 75) moved in the expected direction.
The dev server stopped again between rounds and was restarted with preview_start.

## Round 16 (pack density and crowd coverage)
| Change | Detail |
|---|---|
| Field size | 14 racers on High/Auto, 11 on Medium, 8 on Low (was 8). Player now starts mid-grid, not last. 16 AI names |
| Pack cohesion | Rubber band widened (+9% / -6% by 350 m gap on Rookie/Pro, +6% / -4% on Legend) |
| Crowd coverage | Up to 5 extra grandstand sections spread around the lap (both sides, 125 m each, 2 rows of 3D spectators), skipping tunnels, bridges, jumps and the start zone; scenery is kept out of them. Plus the start-straight stands |
| AI car cost | AI cars bake their colours into vertices (one draw call for the body, one per wheel) so 14 cars cost about the same as 8 did |
Measured (headless AI race, 14 cars): cars within 100 m of the player 12-13 at 10-20 s, 8-9 at 50 s, 4-6 at 80 s (the field spreads out over time); max 9 wall hits per car in 80 s.
Measured cost (1280x720 forced renders): Metro 625 calls / 321k tris / 2.6 ms; Neon 619 / 314k / 1.85 ms; Coast 650 / 384k / 2.4 ms. Before flattening AI cars it was about 1000-1130 calls (14 cars).
Evidence: `qa/14_grid_start_pack.png` (start pack with boost fire, stands and gate), `qa/15_mid_stand.png` (mid-lap stand section with a pack), `qa/11-13_pack_*.png`, `qa/compare_pack.jpg` (vs Sonnet frames).
Not measured: phones (about 620 draw calls and 320k+ triangles is likely too heavy for low-end devices; the Low setting uses 8 cars but still the same scenery). Results table now has up to 14 rows; not checked on small screens.

## Round 17 (tyre smoke and spark density)
| Change | Detail |
|---|---|
| Smoke | Rear-tyre smoke now emitted from rates with per-car accumulators: light dust that scales with speed, cornering-load smoke, drift 85/s, hard braking 95/s, start burnout 120/s for the first 3 s after GO, kerb/off-line dust 70/s. Colour by theme (white day, dim blue night, grey ash on Lava). AI cars within 170 m emit too, at half rate beyond 60 m |
| Sparks | Wall scraping now throws sparks continuously (140/s at speed, not only on impact); boost sparks 150/s; exhaust pops when lifting off above 40 m/s. Spark size cut about 4x after the first test showed sparks as big soft blobs |
| Pools | Smoke pool 900 -> 2600, spark pool 900 -> 1800 |
| Shader | Crisper puff edge; particles fade out near the camera so the player's own smoke cannot white out the screen (a forced full-lock drift with nitro at night had done exactly that) |
Evidence: `qa/16_burnout_start.png` (start burnout cloud around the pack), `qa/17_drift_smoke.png` (drift trail, taken before the crisper shader), `qa/18_drift_boost_neon.png`, `qa/19_wall_scrape_sparks.png`, `qa/compare_smoke.jpg` (vs Sonnet/Fable frames).
Measured: 1622 live smoke particles at the start burnout, 1.64 ms per forced render (1280x720, 14 cars, Metro).
Not verified: sparks in a real wall scrape (my staged tests spun the car sideways, so no clean scrape frame); smoke density on phones; smoke in Lava (not viewed).

## Round 18 (mobile performance)
No phone was available, so a real device frame rate was NOT measured. What was done instead:
- Added a mobile profile: automatic on phones/tablets (user agent or coarse pointer), forced with `?profile=mobile` (or `?profile=desktop`). Mobile profile: pixel ratio capped at 1.5 (desktop 2), no MSAA (desktop 4x), bloom at half resolution, shadows off, Auto quality behaves like Medium, scenery density 0.6, 10 cars (8 on Low). Dynamic resolution still applies.
- Added timing probes: `__perf.cpuMs` (simulation + visual updates) and `__perf.submitMs` (render submit), and the "Show FPS" setting now prints FPS, draw calls, triangles, pixel ratio and profile.
Measured in the 375x812 emulation on an RTX 5060 Ti (GPU is far too fast to expose a phone GPU):
| | Desktop profile (Metro) | Mobile profile (Metro) | Mobile profile (Neon) |
|---|---|---|---|
| Cars | 14 | 10 | 10 |
| Draw calls | 512 | 332 | 324 |
| Triangles | 281k | 196k | 182k |
| Render target | 750x1624 (1.22 MP) | 562x1218 (0.68 MP) | same |
| MSAA / shadows | 4x / on | off / off | off / off |
| Render submit (CPU) | 1.52 ms | 0.88 ms | 1.04 ms |
| Forced render incl. GPU sync | 1.41 ms | 1.33 ms | 1.01 ms |
Reading: the mobile profile cuts calls 35%, triangles 30%, pixels 44% and removes MSAA and the shadow pass. On this machine render submit costs about 1 ms; a phone CPU is commonly 3-6x slower, so roughly 3-6 ms for submit plus simulation, which fits a 60 fps budget on a good phone and probably only 30 fps on a weak one. The post pass (radial blur, about 10 texture reads per pixel at 0.68 MP) and particles are the likeliest GPU costs on a phone; neither could be measured here.
Live frame readings in the pane (14-16 fps, `submitMs` 4-11) were distorted by the pane throttling and are not valid.
How to test on a phone: run `npx vite --host --port 5199` on the PC, open `http://192.168.22.171:5199` (same Wi-Fi; allow the port in the Windows firewall), turn on Settings > Show FPS, and read the line `FPS / calls / tris / pixel ratio / profile`. If FPS is low, try Settings > Quality > Low.

## Round 19 (full test pass)
Run in the in-app browser, game served on port 5199, desktop profile unless stated. "Fast-forward" = the race was stepped with `simulate()` instead of waiting in real time.
| Area | Test | Result |
|---|---|---|
| Full flow | Real UI clicks (title > setup > pick track > 1 lap > RACE > HUD > fast-forward to finish > results > MENU), all 5 tracks | Pass on all five: load 219-374 ms, 14 racers, results table 14 rows, player row highlighted, back to setup. No page errors |
| Quality tiers | Low / Medium / High / Auto, one race each | Low: 8 cars, no shadows, no bloom, 0.75 res, 253 calls; Medium: 11 cars, shadows, 508 calls; High and Auto: 14 cars, 559 calls |
| Settings UI | Clicked units, quality, show FPS, shake, mute, laps, music slider, DONE | All applied to the engine and saved to localStorage, modal closes |
| Touch controls (375x812) | Synthetic pointer events: auto-throttle, left, right, release, multi-touch (right + nitro + drift), brake, pointercancel, pause button | Pass. BUG FOUND AND FIXED: with an invalid pointer id `setPointerCapture` threw before the control state was set, so presses could be ignored (5 uncaught errors). State is now set first and the capture is wrapped in try/catch; re-test had 0 errors |
| Results, portrait (10 rows) | Screenshot | Fits, buttons visible |
| Results, 800x420 (14 rows) | Measured | BUG FOUND AND FIXED: table was 490 px tall in a 390 px dialog and the RACE AGAIN button was off screen. Compact layout for short screens + sticky button row: no scrolling, button visible |
| Jumps (6 jumps, entry 62 and 25 m/s) | Autopilot, per-step air state | All launch, airtime 0.52-0.59 s, peak 5.2-5.5 m, all land and continue; no stuck car. Landing speed dips in the data come from the warp helper placing AI cars right ahead (collisions), not from the landing |
| Memory soak | 25 race loads across all themes, plus menu/hero cycles | BUG FOUND AND FIXED: geometries grew 709 > 2159 and textures 135 > 403 over 20 loads (car meshes, canvas textures and world textures were never disposed). New `dispose.ts` frees geometries, materials and their textures for racers, world, showroom, hero and sky. Re-test: counts repeat per track (e.g. metro 631/67 on every visit, coast 259/32), JS heap oscillates 90-144 MB with no upward trend |
| Focus and keys | blur, Esc, P, Resume button, C, R, M, RESTART | blur pauses and the car freezes; Esc and P toggle; C cycles camera; R recovers (d 9 > 0); M toggles mute; RESTART resets to countdown with 14 racers |
| Resize | 375x812 > 800x420 mid-race | App, canvas and camera aspect (1.90) follow; no page scrolling |
| Page errors | Listener during each run | None after the fixes |
Limits: the pane throttles frame rate, so real-time sequences (finish timer, results delay) were slow and some steps used fast-forward. Not covered: real phones, other browsers, real audio, long manual play, tunnel light transitions in real time, Lava scrape sparks.
