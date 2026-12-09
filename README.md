# PolyTrack 0.4.1 + Seuss Client

A local copy of the PolyTrack 0.4.1 browser game (from Spike172/polytrack-4.1) with a cheat menu in the style of Meteor Client.

The original game is by Kodub. This copy is for personal, single-player use. The copied game files have no license: publish them only if you have permission.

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
| Auto Drive | Builds a racing line through every checkpoint and follows it. Toggle key V. Has a No collisions setting. |
| Speed | Multiplies the engine force (1x to 8x). Auto Drive uses the base force. |
| Auto Checkpoint | Teleports through every checkpoint and then the finish line. |
| Instant Finish | Jumps through all checkpoints and finishes the run. |
| Teleport to Next | Moves the car to the next checkpoint once. |
| Reset Run | Returns the car to the start and resets the timer and checkpoints. |
| Moon Gravity | Turns off gravity for the car. W and S push the car forward and back while it floats. |
| Freeze Timer | Stops the race timer while the car moves. |
| No Clip | Turns off collision and gravity, then flies the car forward. |
| No Collisions | Turns off collision and gravity. The car floats and can pass through walls. |
| Path Overlay | Shows the racing line, speed colors, brake/apex/turn/jump markers, checkpoints, the target and the predicted path. O toggles it; P cycles line only, line + markers and full debug. |
| HUD | Shows the active modules on screen. |
| Rainbow UI | Cycles the menu and HUD text through colors. |
| Sky / Time | Tints the sky and track: Day, Sunset, Night or Neon, plus a hue slider. |
| Accent | Changes the menu accent color. |
| Custom Car | Loads your own car model from a GLB file. |

The menu saves the settings in the browser.

## Auto Drive and the path overlay

Auto Drive plans one line for the whole track: start, every checkpoint in order, then the finish. It uses A* over the road cells, resamples the route every 4 units, then moves points sideways in four passes to reduce curvature. The line stays inside the road width minus the wall margin. A forward and backward speed profile gives the grip-limited corner speed and the braking points.

A pure-pursuit controller follows the line with a speed-dependent lookahead. A PI loop sets throttle and brake. The controller counter-steers when the car slides, reverses when it is stuck, and sends a clear error to the overlay when the track data cannot be read or the car flips. The speed module is ignored while Auto Drive is on.

The path overlay uses the game camera matrices and a 2D canvas. It adds no Three.js objects and creates no garbage per frame.

- The line color is the planned speed: red is slow, yellow is medium, green is fast. The color blind palette uses orange and blue.
- The white ring is the lookahead target.
- BRAKE, TURN and APEX markers show the brake points, turn-in points and apexes. JUMP marks a drop.
- Checkpoint rings show the next checkpoint in green.
- The dashed cyan line is a 1.8 second prediction from the current speed and steering.
- The faint dashed line is the raw centerline before the line is moved sideways.
- The panel shows live speed and target speed, the lap estimate, the time left, the next checkpoint and the distance to the next brake point.

The overlay settings are in the HUD tab. They cover the line width, opacity, distance ahead, palette, target, markers, checkpoints, alternative path, predicted path and the three display modes. The browser saves them. O shows or hides the overlay; P changes the mode.

Settings in the Auto Drive module: aggression, wall margin, lookahead, use jumps, and **No collisions**. No collisions lets the car pass through walls and gates. The car floats while it is on, so it can miss the road. The headless test still flips the car after about 14 seconds on the first track, so the Auto Drive is not yet a clean lap bot. The overlay, the line and the settings are visible in `diag.png`.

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
