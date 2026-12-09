# PolyTrack 0.4.1 + Seuss Client

A local copy of the PolyTrack 0.4.1 browser game (from Spike172/polytrack-4.1) with a cheat menu in the style of Meteor Client.

The original game is by Kodub. This copy is for personal, single-player use. The copied game files have no license: publish them only if you have permission.

**Live site:** <https://damonrosshutchins-boop.github.io/seuss-client/>

**Read this first:** No Collisions is an assisted, off-road cheat that flies through walls. Normal Auto Drive still does not finish track 1. The copied game files have no license.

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
- Toggle modules have a checkbox. Click the row or the checkbox to toggle a module. Action and custom modules have buttons or controls instead.
- Each panel header has a collapse arrow.
- Hover a module to see its description.

| Module | What it does |
| --- | --- |
| Auto Drive | Builds a racing line through every checkpoint and follows it. Toggle key V. Has quality, aggression, wall margin, lookahead and jumps settings. It keeps normal collisions unless No Collisions is on. With No Collisions, it flies straight to the checkpoint gates. |
| Speed | Multiplies the engine force (1x to 8x). Auto Drive uses the base force. |
| Auto Checkpoint | Teleports through every checkpoint and then the finish line. |
| Instant Finish | Jumps through all checkpoints and finishes the run. |
| Teleport to Next | Moves the car to the next checkpoint once. |
| Reset Run | Returns the car to the start and resets the timer and checkpoints. |
| Moon Gravity | Turns off gravity for the car. W and S push the car forward and back while it floats. |
| Freeze Timer | Stops the race timer while the car moves. |
| No Clip | Turns off collision and gravity, then flies the car forward. |
| No Collisions | Turns off collision and gravity. The car floats and can pass through walls. |
| Path Overlay | Shows the racing line, speed colors, brake/apex/turn/jump markers, checkpoints, the target and the predicted path. O toggles it; P cycles line only, line + markers and full debug. L toggles the profiler. |
| HUD | Shows the active modules on screen. |
| FPS Counter | Shows the average FPS and the 1% low FPS on the HUD. The 1% low is the average FPS of the slowest 1% of frames in the last 600 frames. |
| HUD Layout | Moves, scales and fades the HUD. Turn on Move HUD, close the menu and drag the panel. X, Y, scale and opacity also save. |
| Run History | Saves each finished run in this browser. The HUD shows the best clean time for the selected track and the last three runs. A * marks an assisted run. |
| Rainbow UI | Cycles the menu and HUD text through colors. |
| Sky / Time | Tints the sky and track: Day, Sunset, Night or Neon, plus a hue slider. |
| Accent | Changes the menu accent color. |
| Custom Car | Loads your own car model from a GLB file. |

The menu saves the settings, the HUD layout and the run history in the browser.

## FPS counter, HUD layout and run history

The FPS counter averages the last 600 frames, about 10 seconds at 60 FPS and about 4 seconds at 144 FPS. The 1% low is the average FPS of the slowest 1% of those frames, so a visible hitch stays in the sample. A hidden tab or a pause of 5 seconds or more resets the sample. The counter updates every 500 ms.

The HUD Layout module has X, Y, scale and opacity controls. Turn on **Move HUD**, close the menu, then drag the panel. The layout saves with the other settings and survives a reload. The Reset layout button puts the HUD back at the top left.

Run History saves each finished run: the track name, the race time, the checkpoint count and the date. The time comes from the game's simulation frames. The HUD shows the best clean time for the selected track and the last three runs. The HUD tab lists the best clean run and the recent runs, and has a **Clear** button. A run is saved when the game marks the car as finished. Runs that use Instant Finish, Auto Checkpoint, Teleport to Next or No Collisions are marked assisted with a * and are not used for the best time. The history is stored in the browser.

## Auto Drive and the path overlay

Auto Drive plans one line for the whole track: start, every checkpoint in order, then the finish. It uses A* over the road cells, resamples the route, then moves points sideways to reduce curvature. The sample spacing and the number of smoothing passes come from the **Quality** setting. The line stays inside the road width minus the wall margin. A forward and backward speed profile gives the grip-limited corner speed and the braking points.

A pure-pursuit controller follows the line with a speed-dependent lookahead. A PI loop sets throttle and brake. The controller counter-steers when the car slides, reverses when it is stuck, and sends a clear error to the overlay when the track data cannot be read or the car flips. The speed module is ignored while Auto Drive is on.

The game steps physics at 1000 Hz. The controller only runs at 60 Hz and the overlay path is sent at 15 Hz. A* uses a binary heap. Jump directions are built once, jumps are only tried at the edge of the road, and ray results are cached. The line is stored in typed arrays, distances are squared, the remaining time is a suffix array, and the control loop reuses its vectors. A track line is cached by track and settings. A second plan on the same track reuses the cached line instead of running the A* search again. The table shows first-plan times.

The path overlay uses the game camera matrices and a 2D canvas. It adds no Three.js objects and creates no garbage per frame.

- The line color is the planned speed: red is slow, yellow is medium, green is fast. The color blind palette uses orange and blue.
- The white ring is the lookahead target.
- BRAKE, TURN and APEX markers show the brake points, turn-in points and apexes. JUMP marks a drop.
- Checkpoint rings show the next checkpoint in green.
- The dashed cyan line is a 1.8 second prediction from the current speed and steering.
- The faint dashed line is the raw centerline before the line is moved sideways.
- The panel shows live speed and target speed, the lap estimate, the time left, the next checkpoint and the distance to the next brake point.
- The profiler (L) shows the last, average and worst plan time, the last, average and worst control time, the quality and whether the line came from the cache.

The overlay settings are in the HUD tab. They cover the line width, opacity, distance ahead, palette, target, markers, checkpoints, alternative path, predicted path, profiler and the three display modes. The browser saves them. O shows or hides the overlay; P changes the mode; L shows or hides the profiler.

Settings in the Auto Drive module: quality, aggression, wall margin, lookahead and use jumps. Quality has three levels:

| Quality | Line points on track 0 | Plan time, this machine |
| --- | --- | --- |
| Low | 141 | 7.7 ms |
| Medium | 244 | 12.4 ms |
| High | 325 | 27.1 ms |

The control loop averaged 0.22 to 0.24 ms per 60 Hz tick in the first profiler snapshot. The worst spike was 2.2 ms on the high-quality run. These are headless SwiftShader numbers from `diag.png` runs; a real GPU run can differ.

Auto Drive uses normal collisions unless the **No Collisions** module is on. With No Collisions, the wheel contact is off, so normal steering does nothing. Auto Drive then flies the car straight to the next checkpoint gate and keeps the car upright. The car starts from the gate, does not flip, and passes every checkpoint without a teleport. This is a cheat mode: the car passes through walls.

**Known limit:** With normal collisions, Auto Drive is not yet a clean lap bot. The all-track test did not finish any of the 13 tracks. The car still drives under the line at elevated sections, and the controller still flips or stalls there. The reverse rescue still runs, so there are no clean times. The start is slow and stable: the car starts on the road and does not flip at the start gate. The line, the speed profile, the overlay and the profiler work. The lap result with normal collisions is still open.

With No Collisions on, Auto Drive finishes track 1. The headless test result: finished, 52.8 s, 3/3 checkpoints, 0 jumps and no error. The car flies the gate route, not the racing line. The off-road counter ticks in this mode because the car is not on the road, and the overlay shows FLYING. A run with No Collisions is marked assisted in Run History and is not used for the best time. This is a cheat mode: the car passes through walls.

`diag.png` shows the overlay, the profiler, the HUD and the FPS counter. Plan times vary by a few ms between runs.

## Custom car

The game loads the car model from `models/car.glb`. The Custom Car module stores your GLB in the browser (IndexedDB) and serves it in place of that file, then reloads the page.

The GLB must use the game's part names:

`Body`, `Suspension`, `SuspensionFL`, `SuspensionFR`, `SuspensionBL`, `SuspensionBR`, `WheelFL`, `WheelFR`, `WheelBL`, `WheelBR`, `Collision`

The upload checks the names and refuses a file that is missing any of them. Use **Reset** to go back to the stock car.

## Notes

- The repository was missing the physics worker, audio, fonts and the matching models. These come from another 0.4.1 build.
- The game's server address is `/api/`; `cheats.js` answers those calls in the browser, and `serve.mjs` also answers them for local play.
- The cheats work by patching `simulation_worker.bundle.js`, which is readable but large. The menu and path overlay are in `cheats.js` and `cheats.css`.
- The sky/time effect is a CSS filter on the game canvas. It changes the look, not the game's time of day.
