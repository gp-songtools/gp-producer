# The SHOTS format

`SHOTS` is the list the render notebook (`docs/templates/render-shots.ipynb`) reads. It is plain Python: one `dict(...)` per scene that starts from a Blender reference video. The format is declarative and general, so any scene can describe its own set, camera path and figures. The app fills it in two ways: the older rooftop form (`orbit_deg`, `radius`, `height`, lane figures) when a scene has no layout of its own, and the full form below when a scene has one (the "Suggest the set from this scene" button asks Claude to lay it out, `src/lib/api/stagingFlow.ts`). The notebook reads every key below. The full form from the app has been run through a Python syntax check and mock-tested; only the hand-written Barker entry has run in real Blender so far.

All lengths are metres, angles are degrees, `z` is up. The camera ends up looking along +y when it starts at negative y.

```python
dict(
    n=2,              # the scene number: the render is saved as shot2.mp4
    seconds=13,       # the clip length; frames = seconds x 24
    lens=35,          # focal length in mm
    camera=dict(start=(0, -11, 1.6), end=(0, -7.5, 1.6), target=(0, 0, 1.8)),   # optional
    objects=[dict(shape='cube', loc=(-2.6, 0, 1.3), scale=(0.4, 0.4, 1.3)), ...],
    figures=[dict(x0=1.4, y=-1.4, body_r=0.28, body_h=1.5, head_r=0.2, face=(0, -1), span=0,
                  hat=True, rise=(6, 8), nod=(9.5, 11.5, 25))],
)
```

## Camera

- **No `camera`:** an orbit, from `orbit_deg`, `radius` and `height`. `orbit_deg=0` is locked off.
- **`camera=dict(start, end, target)`:** a straight move from `start` to `end` while looking at `target`. A push-in or pull-out is a move along the viewing line; a crane is a change in z. Optional `target_end` moves the look-at point; `ease=True` starts and stops softly. Keep the height constant unless a crane is meant: any bob in the reference shows up in Flow's result.

## Objects

`shape` is `cube`, `sphere`, `cylinder` or `cone`. Every shape spans -1 to 1 before `scale`, so `scale` is **half** the size: a cube with `scale=(0.4, 0.4, 1.3)` is 0.8 x 0.8 x 2.6 m, and a cylinder's scale is (radius, radius, half-length). `rot=(rx, ry, rz)` turns it about each axis. `shade=0.3` gives an object its own grey (0 black to 1 white; the default is 0.5), for a low object that is the same grey as the ground (in test 14 a cart whose top face matched the ground vanished at about 10 s; whether the shade prevents that is untested). Large flat things are cubes with one small scale (a wall, a floor slab, a gate leaf). A hill is a flattened sphere sunk in the ground (`z=0`).

## Figures

Grey stand-ins: a body cylinder, a head and a cone "nose" that marks the front. They are built facing +x and turned to face their travel.

- **Walking in a lane:** `y`, `direction` (1 left to right, -1 right to left), `span` (metres walked over the clip), optional `x0` (middle). About 1.2 m/s looks natural.
- **Walking a path:** `path=[(x, y), (x, y), ...]` at an even pace, over `t=(start s, end s)` (default: the whole clip).
- **Standing:** `span=0` with `x0` and `y`. `face=(dx, dy)` sets which way it looks; it also overrides the facing of a walker.
- **Extras:** `hat=True` (top hat), `rise=(start s, end s)` to come up out of the ground (it is hidden below the ground plane until then), `nod=(start s, end s, degrees)` to tip the head forward and back, `shade=0.2` for the figure's own grey (0 black to 1 white; the objects are 0.5) so it does not merge with an object it overlaps on screen. `path=[(x, y), (x, y), ...]` with `t=(start s, end s)` makes it walk along points, standing at the first until `t` starts and at the last after it ends; `face_end=(dx, dy)` turns it to look that way about 0.8 s after the walk (`(0, -1)` faces the camera). The app writes these for a scene's own layout: no `y`, `direction` or `span` then. A path starting outside the picture is a walk-in, which caused no disturbance in tests 16 to 19. `color=(r, g, b)` gives it a flat colour instead (it wins over shade); the numbers are linear, not sRGB hex. The app's names are `slate (0.076, 0.13, 0.195)`, `ochre (0.381, 0.27, 0.156)` and `olive (0.156, 0.178, 0.089)` (muted), plus saturated red, blue, green, orange, yellow, purple and a light beige. In tests 17 and 18 a slate and an ochre stand-in, each replaced by its character with the prompt wording "Replace the solid slate placeholder figure with @Name", did not tint the result. `shade` worked first in test 14, and `color` after that. In test 12 (grey) the ghoul stood in front of a flat gate leaf in the same grey and Flow flipped him behind it.
- **Timed acts:** `acts=[(kind, start s, end s, value), ...]` on any figure, in any order, for small actions while it stands, sits or after it has walked. `('look', 3, 4.5, (-1, 0))` turns only the head toward that direction (x, y; the camera is at negative y, so `(0, -1)` faces it) and holds; the angle is relative to the body, so after a `turn` give a new `look` if the head should come back. `('turn', 3, 4, (0, -1))` turns the whole body and holds. `('lean', 5, 6, 10)` tips the body forward by that many degrees (negative: back) and holds; it tips about the feet, so keep it small for a seated figure. `('nod', 5, 5.8, 20)` and `('shake', 6.5, 7.5, 20)` move the head and come back. Each should last at least 0.8 s. Only the head turn has any Flow evidence (test 22: a seated figure turned its head toward the TV on its own while the clay stood still); the rest are untested.

## Greys

The clay is one grey (0.5) unless a shade is given. In the app, a scene's layout can switch on **Spread the greys automatically** (`lib/greySpread.ts`): objects and figures that overlap on the picture at a similar distance from the camera, checked at five moments of the clip, get greys between 0.3 and 0.8 that stand apart from their neighbours, and low objects lying on the ground get a grey that differs from the ground. A distant hill behind a gate is not compared with the gate. A `shade` set by hand always wins. The notebook only reads `shade`; the choosing happens in the app, so the block already carries the numbers. Untested in Flow: so far only a figure (test 14) and a cart (preview) have been given a shade by hand.

## Limits that came from testing

- The sky is plain dark grey (`sky=0.2` by default; a shot can set another level from 0 to 1). Without a sky a low camera sees a black void above the horizon, and a sky as light as the objects makes them blend into it (seen in the first Barker preview). Keep it well away from the objects' grey.
- Clay carries position and motion, not looks. Fog, light, ironwork, textures and glows come from the anchor image and the prompt.
- Keep figure lanes about 2 m from objects, and keep figures from overlapping on screen (docs/RENDER_PACK.md, tests 6 to 10).
- Keep a figure's motion to walking. Waving or looking at another figure made Flow stop and turn it (test 10). A rise worked in tests 11 to 14, with a small shift of the picture as the figure appears. A nod (head tip only, no hand) was read by Flow as taking the hat off and putting it on again; say in the prompt that the hat stays on and he touches the brim.
