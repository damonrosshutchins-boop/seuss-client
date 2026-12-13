# PolyTrack 0.6.3 TAS + speed and fly

Live site: <https://damonrosshutchins-boop.github.io/seuss-client/>

The GitHub Pages site runs the PolyTrack 0.6.3 browser game with a TAS menu and two real controls. The game is by Kodub. The TAS records come from the public PolyTrack TAS project by wjairplane.

## TAS menu

The menu is at the top right.

1. Pick a track. Winter 1 has a TAS time of 00:16.959.
2. Click **Start**. It leaves a race, demo, replay or finish screen, opens the track list, picks the track and starts the run. You do not need to click Exit.

The Winter 1 TAS run finishes in 00:16.959 with 2/2 checkpoints. The menu status shows "running Winter 1".

## Speed and fly

- **X**: speed x1, x2, x4, x8.
- **F**: fly on and off. In fly mode, **E** goes up, **Q** goes down, and **WASD** moves forward, left, back and right.

These are not visual effects. The speed control steps the car's physics more often per race frame, so the car really moves faster while the race timer counts normal time. The fly control writes the car's velocity in the physics engine, so the car really flies. Both change the race time and checkpoints.

A run with speed above x1 or fly on does not match normal physics, so it will not verify on the leaderboard. With speed x1 and fly off, the TAS runs are unchanged.

## Source and permission

The copied game files have no license. Publish them only if you have permission. The original game is by Kodub. The TAS inputs are from the public PolyTrack TAS project by wjairplane.
