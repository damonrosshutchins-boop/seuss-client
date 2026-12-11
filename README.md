# PolyTrack 0.4.1 + Seuss Client

A local copy of the PolyTrack 0.4.1 browser game (from Spike172/polytrack-4.1) with a cheat menu in the style of Meteor Client.

The original game is by Kodub. This copy is for personal, single-player use. The copied game files have no license: publish them only if you have permission.

**Live site:** <https://damonrosshutchins-boop.github.io/seuss-client/>

**Read this first:** No Collisions is an assisted, off-road cheat that flies through walls. **Auto Win** replays the fastest known PolyTrack 0.6.3 TAS world-record line 1:1: the car keeps the record position and speed at each moment. Nine official tracks in this older copy match the record line and finish near the record time. Three tracks (2, 6 and 10) are older layouts, so their record line is smoothly moved onto the local gates. **Auto Drive** stays an assisted gate fly at 55 m/s. All runs are marked assisted: they are cheats, not clean laps. The copied game files have no license.

## Start the game locally

All files must stay together. The game needs a web server; opening `index.html` as a file will not work.

```sh
node serve.mjs 8901
```

Then open <http://127.0.0.1:8901/>.

`serve.mjs` also answers the game's account and leaderboard requests locally. The answers are offline mocks: the profile is always "Driver" and the leaderboards are empty.

## Run on GitHub Pages

The site is fully static. `cheats.js` answers every `/api/` account and leaderboard request in the browser, so GitHub Pages needs no server.

1. Put this folder in your own GitHub repository.
2. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The included workflow (`.github/workflows/pages.yml`) publishes the folder.
4. Open `https://<your-user>.github.io/<your-repo>/`.

The workflow also runs from **Actions > Deploy to GitHub Pages > Run workflow**.

All asset paths are relative, so the site works from a repository subpath. `.nojekyll` stops GitHub from processing the files.

The workflow stages the site in `_site` before it uploads it. It leaves `.test-tracks.mjs` and `diag*.png` out, so test code and screenshots are not published.

**Publishing warning:** a public GitHub Pages site shares the game files, models, and tracks with everyone. Publish only if you have the rights to do that.

## Seuss Client

Press **Right Shift** to open or close the menu. Escape also closes it.

The GUI follows the Meteor Client layout:

- A top bar with the Seuss Client name and a close button.
- A **Modules** tab with one panel per category, plus a Search panel.
- A **HUD** tab with the screen and cosmetic modules.
- A **Mods** tab that loads script mods from a file or a URL.
- Toggle modules have a checkbox. Click the row or the checkbox to toggle a module. Action and custom modules have buttons or controls instead.
- Each panel header has a collapse arrow.
- Hover a module to see its description.

| Module | What it does |
| --- | --- |
| Auto Drive | Flies through every checkpoint and the finish at 55 m/s, with collisions off. Auto Win follows the TAS WR line instead. Toggle key V. Any driving key cancels. The run is marked assisted. |
| Auto Win | One click: resets the run and replays the fastest known 0.6.3 TAS world-record line for the current track: the record position at each moment, at the record speed. It does not steer gate to gate. Three local tracks are older layouts, so their record line is moved onto the local gates. The row shows the TAS WR time. Click it again, or click Reset Run, to stop. The run is marked assisted. |
| Speed | Multiplies the engine force (1x to 8x). |
| Auto Checkpoint | Teleports through every checkpoint and then the finish line. |
| Instant Finish | Jumps through all checkpoints and finishes the run. |
| Teleport to Next | Moves the car to the next checkpoint once. |
| Reset Run | Returns the car to the start and resets the timer and checkpoints. |
| Moon Gravity | Low gravity lift. Experimental: the headless test did not start the race with it. |
| Freeze Timer | Stops the race timer while the car moves. |
| No Clip | Passes through walls and objects. The car keeps its gravity and can still drive. |
| No Collisions | Passes through walls and obstacles. The car keeps its gravity and can still drive. |
| Path Overlay | Shows saved ghost paths, the next checkpoint and the target. O toggles it. L toggles the profiler. |
| HUD | Shows the active modules on screen. |
| FPS Counter | Shows the average FPS and the 1% low FPS on the HUD. The 1% low is the average FPS of the slowest 1% of frames in the last 600 frames. |
| HUD Layout | Drag, resize, recolor, scale and fade the HUD panel. Turn on Move HUD, close the menu and drag. Width, height, background, text and accent colors save. |
| Speedometer | Live speed from the game simulation, in km/h or mph. |
| Split Timer | Shows each checkpoint split and the gain or loss against your personal best for the track. |
| Delta Timer | Live time ahead of or behind the loaded ghost at the same point on the track. |
| Ghost Manager | Saves, loads, switches and deletes ghost runs. Every finished run records a ghost. |
| Input Display | Shows the W, A, S and D keys with throttle, left, brake and right labels. |
| Telemetry Graph | Draws speed, steering and drift angle for the whole run. |
| Run History | Saves every attempt: finished runs and runs that you reset. DNF marks an attempt that did not finish. A * marks an assisted run. |
| Rainbow UI | Cycles the menu and HUD text through colors. |
| Sky / Time | Day, Sunset, Night, Fog, Dawn and Neon presets, plus a hue slider. The tint is a screen overlay, not a new 3D skybox. |
| Accent | Changes the menu accent color. |
| Custom Car | Loads your own car model from a GLB file. |
| Camera | FOV, distance, height and shake. The cockpit button uses the game's own C view. |
| Trail Effects | Drift smoke, neon wheel trails and speed lines. |
| Car Livery | Four color pickers for body, stripe/secondary, frame and rims, six color presets and seven patterns, apply and reload. |
| Graphics Presets | High, Balanced, Low and Potato presets for the game's render scale, shadows, clouds, particles, skid marks and anti-aliasing. |
| Screenshot / Clip | Saves a PNG and records a WebM clip with the overlay and a small HUD card. Hide option for a clean game image. |
| Replay Viewer | Plays a saved ghost with pause, 0.25x/0.5x/1x speed, 0.1 s steps and stop. The game spectator camera (.) is a free camera. |
| Track Browser | Search, favorites and difficulty tags. Click a name to select that track in the game. |
| Sound Mixer | Game engine/effects, music and checkpoint volumes, plus custom music from a file. |
| Theme / Profiles | Theme presets, export, import and share links for the client settings. |

The menu saves the settings, the HUD layout, the run history, the personal bests, the ghosts and the profile in the browser.

## HUD, ghosts and run history

The HUD extra modules are on the **HUD** tab. On a new profile the speedometer, split timer, delta timer and input display are on; the telemetry graph is off. Each one is a normal module with a checkbox.

The FPS counter averages the last 600 frames, about 10 seconds at 60 FPS and about 4 seconds at 144 FPS. The 1% low is the average FPS of the slowest 1% of those frames, so a visible hitch stays in the sample. A hidden tab or a pause of 5 seconds or more resets the sample. The counter updates every 500 ms.

The speedometer reads `speedKmh` from the worker car state. It shows one decimal below 100 and a whole number above 100. The mph option multiplies by 0.621371.

The Split Timer records the race time at each checkpoint. A clean finished run saves the best time and the split list for that track. A split shows green when you are ahead of the best split and red when you are behind it. **Clear best for this track** removes the best and its splits. Assisted runs do not set a best.

The Delta Timer compares your current time with the loaded ghost. It finds the nearest ghost sample to the car on the track and subtracts that sample's time. A negative value is green (ahead); a positive value is red (behind). Sparse ghost samples can make the value jump, so treat it as a guide, not a frame-accurate comparison.

The Ghost Manager lists the ghosts for the current track. Every finished run records an array of samples at 120 ms: time, position and rotation. The client keeps 30 ghosts. **Load** sets the ghost for the delta timer, the best-path overlay and the replay viewer. **X** deletes a ghost. A * marks a ghost from an assisted run.

The Input Display reads the worker control state and the pressed W, A, S, D and arrow keys. The keys light green for throttle, red for brake and amber for steering. Auto Drive can drive with no keys pressed, so the display is dark in that mode.

The Telemetry Graph draws the whole run: speed (green), steering (cyan) and drift angle (purple). Drift is the angle between the movement direction and the car heading. A run with no data shows a short hint. **Clear graph** empties the current run graph.

The Path Overlay also has **Best run path** and **Your run path** switches. The best path is the loaded ghost path (dashed cyan); your path is the current run (white). These lines need the game's camera matrices and are drawn on the 2D overlay.

The HUD Layout module has X, Y, width, height, scale, opacity and three colors. Turn on **Move HUD**, close the menu, then drag the panel. Drag the corner handle to resize. Width and height at 0 use the content size. The layout saves with the other settings and survives a reload. The Reset layout button puts the HUD back at the top left. The colors change the whole panel, not each line.

Run History saves every attempt: the track name, the race time, the checkpoint count, the date and finished or DNF. The time comes from the game's simulation frames. A run is saved when the game marks the car as finished; a run that you reset is saved as DNF. The HUD shows the best clean finished time for the selected track and the last three attempts. The HUD tab lists the best clean run and the recent attempts, and has a **Clear** button. Runs that use Instant Finish, Auto Checkpoint, Teleport to Next, No Collisions, No Clip or Moon Gravity are marked assisted with a * and are not used for the best time. The history is stored in the browser.

## Camera, effects, livery, graphics and media

**Camera** changes the projection FOV and offsets the game view in camera space. FOV, distance, height and shake save. Shake moves the screen. **Cockpit view (C)** sends the game's own cockpit key, so it uses the game's cockpit camera. The client cannot move the game's camera rig itself, so the presets are FOV and offset presets, not a free camera.

**Trail Effects** draws on the track overlay: drift smoke at the rear wheels, neon wheel trails and speed lines. Drift smoke needs more than 10 degrees of drift and 30 km/h. Speed lines need more than 55 km/h. These are 2D effects, not new 3D particles.

**Car Livery** sets the four profile colors: body, stripe/secondary, frame and rims. Six color presets and seven pattern options are available: stock stripe, wide stripe, checker, dots, two-tone, camo and flames. **Apply livery (reload)** writes the colors to the mocked profile and reloads. The client replaces `images/car_stripe.svg` with a generated PNG so the game's shader uses the pattern. A custom GLB must use the material names `Main`, `Metal` and `Rim` for the colors to show.

**Graphics Presets** writes the game's own settings. High uses 2048 car shadows, track shadows, clouds, particles, skid marks, 100% render scale and anti-aliasing. Balanced uses 1024 car shadows. Low uses 50% render scale, no track shadow, no clouds and no anti-aliasing. Potato uses 25% render scale, no shadows, no clouds, no particles and no skid marks. **Apply and reload** writes the settings and reloads the page.

**Screenshot / Clip** uses the game canvas. The screenshot is a PNG. The clip is a WebM from a composite canvas and `MediaRecorder`, up to 60 seconds. The capture adds the client overlay, trails and a small HUD card with track, time, best, delta, speed and FPS. The menu and the DOM HUD are not part of the canvas, so they are not in the file. **Hide overlay and HUD card in capture** gives a clean game image and clip. The headless test browser could not encode a WebM; test clips in a normal browser.

**Replay Viewer** plays the selected ghost on the overlay. It has play/pause, 0.25x, 0.5x and 1x speed, a timeline, +/- 1 step (0.1 s) buttons and **Stop replay**. The timeline and clock update while it plays. The ghost sample interval is 120 ms, so a step is approximate. The replay draws the saved ghost path and marker; it does not re-render the 3D world. **Free camera (.)** sends the game's spectator camera key; use W, A, S and D to fly. **Cockpit camera (C)** sends the game's cockpit key.

## Track Browser, Sound Mixer and profiles

The **Track Browser** reads the names from the game's own track list. Open **Play** once so the game builds the list, then open the client menu. The list refreshes every 1.5 seconds. Search filters the list. The star marks a favorite and favorites sort first. The difficulty select is your own tag (Easy to Expert) and stays in this browser. Click a track name to close the menu and select that track in the game.

The **Sound Mixer** controls the game's own SoundEffectVolume, MusicVolume and CheckpointVolume. The engine is part of the sound effects group, so engine and effects share one slider. **Apply game volumes (reload)** writes the game settings and reloads. Custom music is stored in the browser (IndexedDB), plays in the page and is not mixed into the game. **Custom music volume** changes only that player.

**Theme / Profiles** has four themes: Midnight, Neon, Carbon and Ocean. **Export settings** downloads a JSON file. **Import settings** applies a file. **Copy share link** puts the base64 profile in the URL hash; opening that link loads the profile. A profile stores the theme, HUD layout, camera, effects, graphics choice, sound values, livery, overlay settings and module toggles. It does not store runs, ghosts or personal bests. An imported or shared profile also writes the game graphics and sound settings and the car colors, then reloads when those settings are in the file; the share link removes its hash before that reload.

## Advanced tools

Open **Advanced** in the menu tabs, or scroll to the **Advanced** panel at the end of the Modules tab. The panel groups the physics, time, practice, car, world and assist tools. Most tools save with the client and are sent to the game's physics worker.

**Air and surface:** Air brake freezes the car in midair for 1.5 seconds (H). Wall ride adds grip toward the wheel contact normal so the car can hold a wall or ceiling. Gravity direction sets down, up, left, right, forward, back or zero. Drift lock holds the chosen drift angle (5–60 degrees) at speed. Bounce-proof landings restore the horizontal speed from the last airborne frame. Momentum keeper restores speed after a crash. Nitro is an unlimited rechargeable boost bar (N); the bar drains in about 2.2 seconds and refills in about 7 seconds. Road magnet respawns the car at the last safe grounded point after a fall (below about -25 on Y).

**Time and run control:** Time scale runs from 0.1x to 3x and applies to the whole worker simulation. Pause stops the worker; Step advances exactly one physics frame. Practice mode enables checkpoint skip (K), restart with speed and direction kept (Y), and a practice loop point (J). Best-segment stitcher takes the fastest checkpoint segment from each clean saved ghost and builds a theoretical best ghost; it is an overlay, not a new driven run. Input recorder saves throttle, brake and steering at 200 Hz and plays them back; it stores the session only and has no separate drift channel. Tool-assisted mode combines slow time, pause, step, restart, rewind to the last safe point, and re-record.

**Car and world:** Car swap changes the handling preset (stock, light, heavy, drift, tiny, giant); it does not change the 3D car model. Mass, friction and size change live. Size changes the collision and handling scale, not the visible body shape; the worker limits size to 0.5x–2x. Obstacle remover and Wall remover share the collision-off flag, so either removes both object and wall collisions; the visible meshes stay. Shortcut painter places boost pads and ramps. Click the track or use **At car**. Pads stay on the track where you place them. **Reset pads** removes the pads on the current track; **Reset all** removes every pad. A pad is a 2D marker that applies a real forward or upward impulse when the car passes; it is not a new 3D ramp. Ghost collisions push your car away from the loaded ghost and shift the ghost marker; the ghost is a saved replay, so it cannot be pushed permanently.

**Hotkeys:** H air brake, N nitro, K checkpoint skip (practice only), Y restart keep speed, J loop point. The old V, O, L, C and . keys still work.

## Script mods

The **Mods** tab loads `.js` mods from a local file or a URL. The mod list is saved in this browser. Enabled mods run on the next page load. **Run** runs a mod now; it does not change the saved on/off state. The checkbox turns a mod on or off at the next load; a running mod stays until you reload the page.

A mod gets `window.SeussClient` and a `mod` object. The `mod` object has `id`, `name`, `source` and `url`.

```js
// Example mod: show a toast and raise the engine force.
const C = window.SeussClient;
C.toast("Hello from a mod");
C.setSpeed(1.5);
```

The mods API is `SeussClient.mods`:

- `list()` returns the saved mods.
- `add({ name, code })` adds and runs a mod.
- `remove(id)`, `run(id)` and `setEnabled(id, on)` change one mod.
- `reload()` runs every enabled mod.
- `open()` opens this tab.

The loader takes the mod-loader idea from PolyHack (GameBanana tool 17561). PolyHack mods target other game versions; this loader runs its own `.js` scripts.

Limits: 128 KB per mod and 10 mods. URL mods need CORS. A mod has full page access, so load only mods you trust.

## Feature limits

- The replay viewer and the racing-line comparison use saved ghost samples. They are overlays; they do not re-render the 3D scene.
- The sky presets are CSS tints and a screen gradient. They are not a 3D skybox or a real time-of-day light. Screenshots and clips use the game canvas, so they do not include the CSS tint.
- Moon Gravity remains experimental: its low-gravity lift did not start the race in the headless test. The other modules do not need it.
- The camera FOV and offsets change the game matrices. Camera collision, a free orbit camera and the game's camera rig are not exposed. Cockpit and free camera come from the game's own C and . keys.
- Engine and effects share one game volume setting. The client cannot split the game's engine sound from its other effects.
- Screenshots and clips show the game canvas plus the client overlay and a small drawn HUD card. The menu and the DOM HUD are not in the file. The hide option removes the overlay and card.
- The headless test browser did not encode a WebM file; it returned no data for canvas clips. Clip recording needs a normal browser. The PNG screenshot path was tested.
- The HUD colors change the panel background, text and accent, not each line.
- Assisted runs and DNF attempts are saved but are not used for the best time or best splits.
- Auto Drive and Auto Win are assisted and pass through walls, so they cannot set a clean best time. Auto Win replays the 0.6.3 TAS WR line. Tracks 2, 6 and 10 in this copy have older layouts, so their record line is moved onto the local gates. The custom `sus` track has no TAS WR and uses the gate fly.
- Car swap is a handling preset, not a 3D model swap. Size changes collisions and handling, not the visible body. Obstacle and wall removal change collisions only; the visible meshes stay.
- Shortcut pads are 2D markers with an impulse, not 3D ramps. Pads save with the track where you place them, and they only show and fire on that track. **Reset pads** removes the current track's pads; **Reset all** removes every pad. Old pads without a track move to the last track on load. Ghost collisions push your car and the ghost marker; a saved ghost cannot be moved permanently.
- Tool-assisted rewind and road magnet restart at the last safe point. The worker does not keep full state snapshots.
- Best-segment stitcher builds a theoretical ghost from saved clean ghost samples. It is not a real driven run.
- Input playback overrides the controls. It is exact to the recorded 5-frame samples, not to every physics frame.

## Auto Drive and Auto Win

Auto Drive is an assisted gate fly. The controller aims at the next checkpoint gate, then the finish, at 55 m/s. The car passes through walls. The run is marked assisted and is not used for the best time.

Auto Win is a one-click action. It resets the run and replays the track's 0.6.3 TAS world-record line. The race clock picks the point on the stored record line, so the car keeps the record position and speed at each moment. It does not steer gate to gate. Nine official tracks match the 0.6.3 layout and finish near the record time. Tracks 2, 6 and 10 are older layouts, so their record line is smoothly moved onto the local gates. It keeps the record shape and speed and passes the old gates. Their times are not a 0.4.1 record and are not comparable to the 0.6.3 WR. The toast says which line is in use. If the line misses a gate, Auto Win falls back to the local gate line and posts "older local layout".

Auto Drive is a toggle (V). It flies from the car's current position. Auto Win always starts from the reset position.

The path overlay no longer draws a planned racing line. It still draws saved ghost paths, the next checkpoint and the current target. The Auto Drive module has no quality, aggression, wall margin, lookahead or jump setting. There is no clean-lap controller in this build.

## Auto Win and the TAS WR

**Auto Win** is a one-click action in the Movement panel. It resets the run and replays the fastest known PolyTrack 0.6.3 TAS world-record line for the current track. The replay is 1:1: the race clock picks the point on the stored record line, so the car keeps the record position at each moment. It does not steer gate to gate. The local finish line can trigger a little before or after the record finish, so the time can differ by a few tenths. On Tracks 2, 6 and 10 the record line is moved onto the older local gates; those times are not comparable to the WR. The car passes through walls and the run is marked assisted, so it is not used for a clean best. Click **Win** again, or **Reset Run**, to stop. The row shows the TAS WR time for the current track.

The route file `tas-routes.js` is about 400 KB. It loads only when Auto Win first needs the record line, not on every page load. The custom `sus` track never loads it. The browser caches the file after the first load.

The record data comes from the public PolyTrack TAS project by wjairplane (0.6.3 inputs, `tools/makeroute.js`). The car cannot replay the raw 0.6.3 key inputs in this 0.4.1 copy because the physics changed. Auto Win replays the record positions and timing, not the inputs. The stored route has a point every 20 ms and keeps the record speed (about 90 m/s; the speed can be higher at a section link). After the record's last point, the car keeps the last direction for up to 0.5 s, so a local finish line just past the record point still triggers.

Tracks 2 (Winter 1), 6 (Summer 4) and 10 (Summer 6) in this copy use older 0.4.1 layouts. I found no public 0.4.1 TAS inputs or recordings, and the old leaderboard server is offline. The 0.4.1 physics differ from 0.6.3, so the raw 0.6.3 runs do not fit. Auto Win uses the same 0.6.3 record line, smoothly moved onto the local gate positions: each local gate pulls the nearby part of the line onto the gate, and the rest keeps the record shape. The start toast says "Auto Win: TAS WR line, adapted to local gates (assisted)". Nine official tracks run the pure record line: 1, 3, 4, 5, 7, 8, 9, 12 and 13. The line keeps a safety fallback: if it misses a gate, Auto Win switches to the gate fly and posts "older local layout".

### Rebuild the routes

`tas-routes.js` is generated. Rebuild it with:

```sh
node tools/build-tas-routes.cjs
```

The script reads `tools/tas-routes-063.json` (the original 0.6.3 routes for all 12 tracks, kept in the repo) and `tools/local-gates.json` (the 0.4.1 gate positions for Tracks 2, 6 and 10). It moves the 0.6.3 line onto the local gates, keeps the record speed profile, and writes `tas-routes.js`. Tracks without local gates keep the 0.6.3 route. The tool checks the nearest distance to each local gate and stops if a gate is more than 2 m away. The routes match the committed file. The archived 0.6.3 originals for Tracks 2, 6 and 10 are kept next to the nine routes the client already uses.

TAS WR times (0.6.3) and the local track numbers:

| Track | 0.6.3 track | TAS WR |
| --- | --- | --- |
| 1 | Summer 1 | 21.818 s |
| 2 | Winter 1 | 16.959 s |
| 3 | Summer 2 | 15.152 s |
| 4 | Summer 3 | 20.150 s |
| 5 | Winter 3 | 34.219 s |
| 6 | Summer 4 | 33.992 s |
| 7 | Desert 1 | 20.546 s |
| 8 | Summer 5 | 49.577 s |
| 9 | Winter 2 | 26.669 s |
| 10 | Summer 6 | 36.920 s |
| 11 | custom "sus" | none |
| 12 | Desert 3 | 20.150 s |
| 13 | Summer 7 | 31.029 s |

The local track numbers come from the 0.5.0 track renames. Track 11 in this copy is the custom "sus" track, not Desert 2, so it has no TAS WR and uses the Auto Drive gate fly. Its note says "No official TAS WR for this track"; the other rows show the matching 0.6.3 time. Desert 1 uses the shortcut TAS line (20.546 s); the fastest no-shortcut human run is 25.161 s.

Auto Win headless test, one click on the real button for each track:

| Track | Line | Checkpoints | Time | Result |
| --- | --- | --- | --- | --- |
| Track 1 | record | 3/3 | 21.818 s | finished, assisted |
| Track 2 | adapted record, local gates | 2/2 | 16.931 s | finished, assisted |
| Track 3 | record | 2/2 | 15.156 s | finished, assisted |
| Track 4 | record | 3/3 | 19.968 s | finished, assisted |
| Track 5 | record | 4/4 | 34.217 s | finished, assisted |
| Track 6 | adapted record, local gates | 4/4 | 33.814 s | finished, assisted |
| Track 7 | record | 2/2 | 20.751 s | finished, assisted |
| Track 8 | record | 8/8 | 49.294 s | finished, assisted |
| Track 9 | record | 2/2 | 26.673 s | finished, assisted |
| Track 10 | adapted record, local gates | 10/10 | 36.887 s | finished, assisted |
| sus (custom) | gate fly | 6/6 | 127.770 s | finished, assisted |
| Track 12 | record | 2/2 | 20.147 s | finished, assisted |
| Track 13 | record | 4/4 | 31.036 s | finished, assisted |

All 12 official tracks finish. The nine record-line tracks keep the WR path and finish near the WR time. The three older-layout tracks use the record line moved onto their local gates. Their times are not comparable to the 0.6.3 WR: the local finish can trigger before the record's last point, so they can be a little lower. The custom "sus" track has no route, so it uses the gate fly. These are headless times; a real GPU run can differ by a few hundredths.

## Custom car

The game loads the car model from `models/car.glb`. The Custom Car module stores your GLB in the browser (IndexedDB) and serves it in place of that file, then reloads the page.

The livery uses the game's four profile colors (body, stripe/secondary, frame and rims). The stock GLB and a custom GLB must use the material names `Main`, `Metal` and `Rim` for the colors to show. The stripe pattern is the game's fixed texture.

The GLB must use the game's part names:

`Body`, `Suspension`, `SuspensionFL`, `SuspensionFR`, `SuspensionBL`, `SuspensionBR`, `WheelFL`, `WheelFR`, `WheelBL`, `WheelBR`, `Collision`

The upload checks the names and refuses a file that is missing any of them. Use **Reset** to go back to the stock car.

## Notes

- The repository was missing the physics worker, audio, fonts and the matching models. These come from another 0.4.1 build.
- The game's server address is `/api/`; `cheats.js` answers those calls in the browser, and `serve.mjs` also answers them for local play.
- The cheats work by patching `simulation_worker.bundle.js`, which is readable but large. The menu and path overlay are in `cheats.js` and `cheats.css`.
- The sky/time effect is a CSS filter on the game canvas. It changes the look, not the game's time of day.
