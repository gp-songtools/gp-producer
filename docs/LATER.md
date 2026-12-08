# Ideas for after the full video

Ideas the user asked to keep, to pick up once every scene of the current video is done.

## Grey 3D stills of each scene for continuity in the anchor frames (asked 2026-12-08)

Design each scene as a still 3D image too, and pass it with the prompt when generating the scene's anchor frame, so the scenes' layouts agree with each other.

Suggested order:

1. **One shared set per location.** Scenes 1, 2, 3 and 8 are all the apartment, but each has its own set suggested by Claude with its own layout (scene 3's room came out about 8 m wide, far larger than the cramped flat in the frames). One apartment set, with the couch, shelf, TV, lamp, bucket and door always in the same place, keeps the room's layout the same in every scene; each scene then adds only its camera, figures and any props of its own.
2. **A grey still from each scene's camera.** The browser renderer (`src/lib/clay/`) already draws a set from any camera, so the first frame of each scene's move is free to make.
3. **Test it once** before building more: send the still with the place and character anchors to the frame model on a scene that is already done (scene 3), and see how closely the frame follows the layout and the camera angle.
4. **Wire it into frame generation** if the test holds.

Status (2026-12-08): steps 1 and 2 are built (a clay model on each Environment anchor, used by every scene that calls for that environment; the grey still under each scene's frame). Step 3 has a button, **Test: make a frame from this still**, waiting for the run on scene 3. Step 4 waits for the user's go-ahead after that test.

Why: in test 33 the start of the generation matched the room image almost exactly because the frame happened to agree with the clay; where they disagreed (the TV already on), the image won. A frame made from the clay's own first frame removes most such conflicts.
