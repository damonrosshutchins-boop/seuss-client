# PolyTrack 0.4.1 + Seuss Client

A local copy of the PolyTrack 0.4.1 browser game (from Spike172/polytrack-4.1) with a cheat menu in the style of Meteor Client.

The original game is by Kodub. This copy is for personal, single-player use. The copied game files have no license: publish them only if you have permission.

**Live site:** <https://damonrosshutchins-boop.github.io/seuss-client/>

**Read this first:** No Collisions is an assisted, off-road cheat that flies through walls. Normal Auto Drive follows the Track 1 road through all three gates. Low can finish with an assisted No Collisions fly at the raised finish gate; a clean lap is still open. **Auto Win** finishes all 12 official tracks with an assisted fly; the custom `sus` track reaches its gates but its finish line does not trigger. It is a cheat, not a clean lap and not a TAS WR replay: the tested public TAS WR inputs are for PolyTrack 0.6.3 and do not fit this 0.4.1 copy. The copied game files have no license.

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
| Auto Drive | Builds a racing line through every checkpoint and follows it. Toggle key V. Has quality, aggression, wall margin, lookahead and jumps settings. It keeps normal collisions unless No Collisions or No Clip is on. With either module on, it flies straight to the checkpoint gates. |
| Auto Win | One click: resets the run and flies through every checkpoint and the finish at 55 m/s. Finishes the 12 official tracks; the custom `sus` track reaches its gates but its finish line does not trigger. It is an assisted cheat run, not a TAS WR replay. The row shows the fastest known TAS WR time for the current track. Click it again, or click Reset Run, to stop. |
| Speed | Multiplies the engine force (1x to 8x). Auto Drive uses the base force. |
| Auto Checkpoint | Teleports through every checkpoint and then the finish line. |
| Instant Finish | Jumps through all checkpoints and finishes the run. |
| Teleport to Next | Moves the car to the next checkpoint once. |
| Reset Run | Returns the car to the start and resets the timer and checkpoints. |
| Moon Gravity | Low gravity lift. Experimental: the headless test did not start the race with it. |
| Freeze Timer | Stops the race timer while the car moves. |
| No Clip | Passes through walls and objects. The car keeps its gravity and can still drive. |
| No Collisions | Passes through walls and obstacles. The car keeps its gravity and can still drive. |
| Path Overlay | Shows the racing line, speed colors, brake/apex/turn/jump markers, checkpoints, the target and the predicted path. O toggles it; P cycles line only, line + markers and full debug. L toggles the profiler. |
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

The Racing Line overlay also has **Best run path** and **Your run path** switches. The best path is the loaded ghost path (dashed cyan); your path is the current run (white). These lines need the game's camera matrices and are drawn on the 2D overlay.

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

**Assists:** Perfect-turn assist steers through corners while you control speed. Auto-brake brakes before corners while you steer. Both use the worker's racing controller in assist mode.

**Hotkeys:** H air brake, N nitro, K checkpoint skip (practice only), Y restart keep speed, J loop point. The old V, O, P, L, C and . keys still work.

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
- Car swap is a handling preset, not a 3D model swap. Size changes collisions and handling, not the visible body. Obstacle and wall removal change collisions only; the visible meshes stay.
- Shortcut pads are 2D markers with an impulse, not 3D ramps. Pads save with the track where you place them, and they only show and fire on that track. **Reset pads** removes the current track's pads; **Reset all** removes every pad. Old pads without a track move to the last track on load. Ghost collisions push your car and the ghost marker; a saved ghost cannot be moved permanently.
- Tool-assisted rewind and road magnet restart at the last safe point. The worker does not keep full state snapshots.
- Best-segment stitcher builds a theoretical ghost from saved clean ghost samples. It is not a real driven run.
- Input playback overrides the controls. It is exact to the recorded 5-frame samples, not to every physics frame.

## Auto Drive and the path overlay

Auto Drive plans one line for the whole track: start, every checkpoint in order, then the finish. It uses A* over the road cells, including every tile of the long slopes and turns, resamples the route, then moves points sideways to reduce curvature. The sample spacing and the number of smoothing passes come from the **Quality** setting. On the road cells, the line stays inside the road width minus the wall margin. A forward and backward speed profile gives the grip-limited corner speed and the braking points.

A pure-pursuit controller follows the line with a speed-dependent lookahead. A PI loop sets throttle and brake. The controller counter-steers when the car slides and reverses when it stays off the road for too long. It does not reverse only because the car is slow. It sends a clear error to the overlay when the track data cannot be read or the car flips. The speed module is ignored while Auto Drive is on.

Low quality uses the same steering and speed control as medium. It looks at the next path points and shortens the lookahead when the line turns hard. It builds a 4 m line in one pass, so it plans faster. A short ray scan finds walls and objects ahead. The rays follow the planned road height, so a slope is not reported as a wall. The controller brakes only when the car is above the speed that the next section allows, or when the path is blocked. It does not hold the brake for the whole lap.

The line is planned once from the car's spawn and is not rebuilt during a run. There is no gate rescue and no teleport. If the car stays off the road for too long, the controller reverses for a short time; it does not move the car to a gate and does not plan a new line. The overlay counts these reverse recoveries. The gate point uses the gate's road height, not the next cell height, so the line does not climb a step at the gate. A steep ramp that is not on a gate can still stop the car. The separate **Auto Checkpoint** module teleports through the gates by design. It is not part of Auto Drive; turn it off for a line run.

The game steps physics at 1000 Hz. The controller only runs at 60 Hz and the overlay path is sent at 15 Hz. A* uses a binary heap. Jump directions are built once, jumps are only tried at the edge of the road, and ray results are cached. The line is stored in typed arrays, distances are squared, the remaining time is a suffix array, and the control loop reuses its vectors. A track line is cached by track and settings. A second plan on the same track reuses the cached line instead of running the A* search again. The table shows first-plan times.

The path overlay uses the game camera matrices and a 2D canvas. It adds no Three.js objects and creates no garbage per frame.

- The line color is the planned speed: red is slow, yellow is medium, green is fast. The color blind palette uses orange and blue.
- The white ring is the lookahead target.
- BRAKE, TURN and APEX markers show the brake points, turn-in points and apexes. JUMP marks a drop.
- Checkpoint rings show the next checkpoint in green.
- The dashed cyan line is a 1.8 second prediction from the current speed and steering.
- The faint dashed line is the raw centerline before the line is moved sideways.
- The **Best run path** (dashed cyan) and **Your run path** (white) compare your line with the loaded ghost.
- The panel shows live speed and target speed, the lap estimate, the time left, the next checkpoint and the distance to the next brake point.
- The profiler (L) shows the last, average and worst plan time, the last, average and worst control time, the quality and whether the line came from the cache.

The overlay settings are in the HUD tab. They cover the line width, opacity, distance ahead, palette, target, markers, checkpoints, alternative path, predicted path, profiler and the three display modes. The browser saves them. O shows or hides the overlay; P changes the mode; L shows or hides the profiler.

Settings in the Auto Drive module: quality, aggression, wall margin, lookahead and use jumps. Quality has three levels:

| Quality | Line points on track 0 | Plan time, this machine |
| --- | --- | --- |
| Low | 300 | 76–108 ms |
| Medium | 299 | 85–175 ms |
| High | 404 | 329 ms |

The control loop averaged 0.12 to 0.23 ms per 60 Hz tick in the profiler. The worst spike was 1.3 ms on the high-quality run. These are headless numbers from `diag.png` runs; a real GPU run can differ.

Auto Drive uses normal collisions unless the **No Collisions** or **No Clip** module is on. With either module on, the wheel contact is off, so normal steering does nothing. Auto Drive then flies the car straight to the next checkpoint gate and keeps the car upright. The car starts from the gate, does not flip, and passes every checkpoint without a teleport. This is a cheat mode: the car passes through walls. Moon Gravity only changes the car gravity; it does not change the steering or the collisions. A No Collisions or No Clip run is marked assisted in Run History. The Track 1 finish gate sits above the road, so a normal low lap cannot finish. Use No Collisions; Auto Drive then flies the gates and finishes, and the run is assisted.

**Known limit:** With normal collisions, Auto Drive is not yet a clean lap bot. Low cannot reach the raised Track 1 finish gate by road. Normal low is still not reliable and can flip before the finish. The only low finish is the helped fly: with No Collisions on, Auto Drive flies the gates and finishes Track 1 in about 52.8 s; the run is marked assisted. The separate **Auto Win** button flies the gates at 55 m/s and finishes Track 1 in about 20.7 s; that run is also assisted. That is the limit. Medium runs cross the gates and then stop or flip on the finish climb, about 20 m below the finish gate. The car can still stall, drive under the line at an elevated section, or flip after the gates. The start is stable: the car starts on the road and does not flip at the start gate. There is no gate rescue and no line rebuild. The line, the speed profile, the overlay and the profiler work. The clean-lap result is still open. The all-track test has not finished a clean lap. The 22.293 s Track 1 record is xtuov's PolyTrack 0.6 run. This copy is PolyTrack 0.4.1. The public 0.6.3 TAS input does not fit this copy; in the headless test it reached the first gate and then left the line. The under-26 target and the other-track tuning need a 0.6.3 build or a 0.4.1 reference run.

Medium quality, Track 1, normal collisions, headless run: in one 106 s run the car crossed all three checkpoint gates at about 61 s, with 6 short reverse recoveries. It then reached the finish at ground level, about 20 m below the finish gate, and did not finish. In a second 75 s run it crossed the gates and flipped after the third gate. The line was planned once and was not rebuilt. This is not a clean time. Neither run had a "No usable line" error or a teleport. Short high-quality runs built one line and reached the first gate; they were not full laps.

With No Collisions on, Auto Drive finishes track 1. The headless test result: finished, 52.8 s, 3/3 checkpoints, 0 jumps and no error. The car flies the gate route, not the racing line. The off-road counter ticks in this mode because the car is not on the road, and the overlay shows FLYING. A run with No Collisions is marked assisted in Run History and is not used for the best time. This is a cheat mode: the car passes through walls.

`diag.png` shows the overlay, the profiler, the HUD and the FPS counter. Plan times vary between runs; the table gives the measured values.

## Auto Win and the TAS WR

**Auto Win** is an action in the Movement panel. One click resets the run and flies the car through every checkpoint and the finish at 55 m/s. The car passes through walls. The run is marked assisted in Run History and is not used for the best time. Click **Win** again, or click **Reset Run**, to stop. The row shows the fastest known TAS world record for the current track.

The records are from the public PolyTrack 0.6.3 TAS projects. This copy is PolyTrack 0.4.1, so the two record inputs tested do not drive it: the 0.6.3 Summer 1 input reached the first gate and then left the line at the first jump; the Summer 2 input did not reach the first gate. The other 11 inputs were not tested. The tracks and the car physics changed between the versions. Auto Win therefore does not play the TAS inputs and does not claim a WR. It is a fast assisted fly; the time in the toast is the fly time, not a TAS time. The TAS WR time is a reference, not a target: the fly goes straight from gate to gate and does not follow the record path.

TAS WR times (0.6.3) and the local track numbers:

| Track | 0.6.3 track | TAS WR |
| --- | --- | --- |
| 1 | Summer 1 | 21.818 s |
| 2 | Winter 1 | 16.959 s |
| 3 | Summer 2 | 15.152 s |
| 4 | Summer 3 | 20.152 s |
| 5 | Winter 3 | 34.219 s |
| 6 | Summer 4 | 33.992 s |
| 7 | Desert 1 | 25.009 s |
| 8 | Summer 5 | 49.577 s |
| 9 | Winter 2 | 26.669 s |
| 10 | Summer 6 | 36.920 s |
| 11 | custom "sus" | none |
| 12 | Desert 3 | 20.150 s |
| 13 | Summer 7 | 31.029 s |

The local track numbers come from the 0.5.0 track renames. Track 11 in this copy is the custom "sus" track, not Desert 2, so it has no TAS WR. Its note says "No official TAS WR for this track"; the other rows show the matching 0.6.3 time.

Auto Win headless test, one click on the real button for each track:

| Track | Checkpoints | Fly time | Result |
| --- | --- | --- | --- |
| Track 1 | 3/3 | 20.7 s | finished, assisted |
| Track 2 | 2/2 | 16.2 s | finished, assisted |
| Track 3 | 2/2 | 13.1 s | finished, assisted |
| Track 4 | 3/3 | 27.5 s | finished, assisted |
| Track 5 | 4/4 | 40.0 s | finished, assisted |
| Track 6 | 4/4 | 38.6 s | finished, assisted |
| Track 7 | 2/2 | 15.5 s | finished, assisted |
| Track 8 | 8/8 | 65.4 s | finished, assisted |
| Track 9 | 2/2 | 50.2 s | finished, assisted |
| Track 10 | 10/10 | 49.6 s | finished, assisted |
| sus (custom) | 6/6 | over 90 s | finish line did not trigger |
| Track 12 | 2/2 | 25.3 s | finished, assisted |
| Track 13 | 4/4 | 31.2 s | finished, assisted |

All 12 official tracks finish with all checkpoints and an assisted flag. The custom "sus" track reaches its 6 checkpoints but its finish line does not trigger for the fly; the test stopped at 90 s. These are headless PWA times; a real GPU run can differ by a few tenths.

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
