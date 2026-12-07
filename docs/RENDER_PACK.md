# Render pack: a Blender baseline for a Flow scene

Status: **first step built.** The Production tab has a per-scene **Blender reference video** panel (camera, objects and what each becomes, stand-in figures, look) that writes the reference-video prompt, and a **Blender reference shots** card that exports `shotN.txt` prompt files (shot number = scene number). While a scene uses a reference video, that prompt replaces its text prompt for sending. The same card copies a **SHOTS block** (camera and walking numbers per scene) for a Colab notebook template, `docs/templates/render-shots.ipynb`, which renders every shot in one run as `shotN.mp4`. Not built: running the render from the app, checking framing automatically, and attaching the video in Flow from the app. This document records what was learned in manual tests. Each statement is marked *tested* (seen working in a test render) or *untested*.

## The idea

For a scene that needs exact camera movement, framing or character position, build a rough grey "clay" version in Blender, render it as a short video, and attach it to the Flow generation as a **reference video** (Google Flow, Omni models). Flow restyles the video and keeps the camera path, layout and timing. The Blender model carries geometry and motion. It does not carry appearance.

Flow has no way to read a Blender file, a camera path or a depth map. The rendered video is the only thing it sees.

## Test record

All tests used a plain grey set (ground plane, tall box, wide box, low box, sphere) and Omni in Flow. Evidence was four still frames from each clip plus the tester's description of the motion.

| Test | Reference | Result |
|---|---|---|
| 1 | 4 s, 90-degree camera arc, constant height | Layout, orbit, speed and length carried over. Camera height held for the first half, then eased toward eye level. |
| 2 | 4 s, locked camera, a clay figure walks left to right | Path, scale and timing carried over. The camera stayed locked. The figure became a person in a coat. One low box was dropped from the result. |
| 3 | 10 s, locked camera, figure walks left to right | A 10 s reference was accepted. Objects stayed in place. The figure sidestepped because the stand-in had no front. |
| 4 | Same, with a nose cone as a front marker | The sidestep stopped. The figure swerved around the crates, probably because its lane passed about 0.9 m from the low box (an inference). |
| 5 | Same reference, prompt adds "perfectly straight line, no swerving" | The walk went well: a straight left-to-right crossing, in front of the set and in front of the sphere. The camera stayed locked and the objects kept their places, but they stayed plain solid blocks, because the prompt said to keep them as in the reference without saying what they are. The figure's head was cropped in 3 of 4 frames (lane close to the camera). An extra low block appeared at the left. |
| 6 | 10 s, locked camera, two stand-in figures crossing in lanes 1 m apart (960 x 540, 16 samples) | Clean until the figures met. Then the woman jumped to another place and two red-parka figures appeared. The sphere became two tanks, one of them extra. Cost: 30 credits. |
| 7 | Same, lanes 1.8 m apart, near figure's walk shortened to 9 m | The figures crossed and kept their identities: the woman passed in front of the man, then each carried on in their own direction. The camera stayed locked, all four objects stayed in place (the sphere became a horizontal tank) and no extra object appeared. The man's legs were cropped at the bottom edge near the end (a guess: his lane runs toward the camera). |
| 8 | 15 s, same layout, lanes 1.8 m apart, walks of 14 m and 11 m (about 0.9 and 0.7 m/s), plus one anchor image of the woman attached with the reference video | A 15 s reference was accepted. The woman matched the anchor image. The crossing stayed clean and no legs were cropped. The man wandered off his straight path toward the stairwell door before heading right again. The crates became two crates side by side and the air-conditioning unit was seen from another side. |
| 9 | 15 s, camera moved back (radius 16, height 8), walks of 18 m and 14 m (1.2 and 0.9 m/s), lanes 1.8 m apart, anchor image of the woman attached | Both figures were fully in frame from entry to exit, with no cropping. Both walked straight at the natural pace and crossed cleanly, but each curved when it reached the edge of the building. The woman matched the anchor image. The camera stayed locked and all four objects stayed in place (the sphere became a horizontal tank, the low box became two stacked crates). Cost: 60 credits for 15 s, against 30 for 10 s in test 6; test 9 also had an anchor image, so the cause of the higher rate is unknown. |
| 10 | Same clay as test 9 (the reference's middle frame showed the figures clearly apart). The prompt named 2 of the 4 objects, asked the woman to wave at the man and the man to scan the horizon, and left out the sentence that the figures cross and stay separate | At 7 s the woman stood directly in front of the man. At 8 s the man had stopped and was facing her. The camera stayed locked. The two named objects became a casket and a beach ball; the two unnamed boxes became plain roof vents. The cause is an inference: the wave and the glance asked the figures to do more than walk. |
| 11 | A scene that is not the rooftop: a 13 s push-in toward a gate (15 clay objects: pillars, pumpkins, gate leaves, fences, a track and cart, trees, a hill with a cabin), a camera dolly from 11 m to 7.5 m away at 1.6 m high, and a top-hatted figure standing still that rises out of the ground at 6 to 8 s and nods at about 10 s. Attached: the scene's anchor image and one cropped view of the character | Layout, camera and look carried over: the gate, pillars with pumpkins, fences, track, cart, cabin and trees all landed where the clay put them, the camera was smooth and low, the figure matched the character image. Only the moment the figure appeared showed a small shift of the picture; everything else was smooth. Earlier runs of the same shot (possibly with an older version of the reference video, a different prompt, and the full four-view character sheet attached) had a cross-dissolve to a smaller framing at his appearance, ghosted double pumpkins, and up to three copies of him. The hat tip happened. Cost: 48 credits for 13 s. |
| 12 | The haunted gate again, but the whole set (18 objects, camera push from 9 m to about 7 m, the ghoul at x 1.4, 1.4 m in front of a flat grey gate leaf that stood behind him) suggested by Claude in the app, and the prompt written by the app and then edited by hand. One cropped character image attached. | Set, camera, look and the rise out of the ground all held; the character matched the image; the hat tip happened. But between about 8 and 10 s the ghoul shrank and sat inside the gate leaf (Flow put him behind it), his hand reached the hat behind the gate bars, and by 11 s he was in front again. Cost: 48 credits for 13 s. Cause is an inference: his grey shape overlapped the equally grey gate leaf, so nothing in the clay said which was in front. |
| 13 | The same clay and attachments, with the prompt edited to say he stands in front of the right gate leaf and pillar, closer to the camera than the gate at all times, and the gate never covers him. The prompt also called the gate leaves "slabs swung open" and mentioned fences that were not in the clay, and it wrongly said "character sheet" (the attachment was the single character image, so a multi-view sheet is ruled out as the cause) | At about 7.1 s the picture flickered and the frame held a double exposure: two ghouls (one at the top of the gate, one large in the foreground), two left pumpkins, a see-through cart, and a changed layout (stars, a curved track up the hill). The depth sentence did not stop the ghoul being placed behind the gate. Remaining suspects: the prompt describing fences and open gate leaves that the clay does not have, and the figure appearing mid-clip. Cost not reported. The double image began as he came up, the same moment as the small shift in test 11. |
| 14 | Same clay as test 13 but the ghoul rendered a darker grey than the set (`shade=0.2`), and the prompt corrected at the same time: one character image, no fences, "flat slabs between the pillars", all four trees, "the tall figure" without "grey", and the line that he stays in front of the gate | The best run of this scene. The ghoul rose and stayed in front of the gate for the whole clip, with no flip and no double exposure. Small problems remained: the house on the hill changed focus at about 5 s; the picture shifted slightly at about 7 s as the ghoul appeared (the ghoul himself did not change); the gate leaves closed (the clay's leaves were closed and the prompt no longer said "swung open"); the cart vanished at about 10.2 s; and the ghoul took his hat off and put it on again instead of tipping it. The shade and the prompt changes were made together, so which of them fixed the flip is not known. Cost not reported. |
| 16 | 8 s (not 13 s), the same gate set (camera push from 9 m to about 6.9 m, ride cart kept with its own grey), the ghoul walking in from the right frame edge instead of rising (`path` from x 4.6 to 1.7, walking 2.5 to 5 s, turning to the camera, nod at 5.5 to 7.5 s, `shade=0.2`). Omni, scene image and one cropped character image attached, the ghoul called `@ghoul` in the prompt, the hat tip written as touching the brim with the hat staying on, no lens effects in the look. | **Spot on.** No doubled ghoul, no vanishing, no whole-picture disturbance. The hat tip read as a tip, not a hat taken off. Cost 24 credits (3 per second). The walk-in is what fixed it (the rise is the likely cause of the disturbances in tests 11 to 15, but the 13 s control with the same walk-in was not run, so length alone is not ruled out). |
| 17 | Same clay, prompt and walk-in as test 16, but the ghoul is a slate-blue stand-in (`color=(0.076, 0.130, 0.195)`, linear; a muted blue-grey) instead of `shade=0.2`. Prompt: "Replace the solid slate placeholder figure with @ghoul, ..." plus "There is no slate colour cast anywhere in the scene." Omni, scene image and one cropped character image. | **Worked, no colour bleed.** The ghoul came out in his own purple coat, yellow vest and pale face; no blue on him, the fog, the ground or the set. Walk-in, stop, turn and hat tip (brim touched, hat stays on) as good as test 16. Cost 24 credits. Small inventions not from the clay: a glowing pumpkin on the ground behind the gate and more mushrooms than the two in the clay. |
| 18 | Same clay as test 17 plus a second stand-in: an ochre figure (`color=(0.381, 0.270, 0.156)`, 1.6 m, no hat) walking in from the left edge (0.8 to 3.3 s) and stopping in front of the left pillar, facing the camera, standing still; the slate ghoul walking in from the right as before. The two end 3.4 m apart and never cross. Omni, the Blender video and two cropped character images (the woman in the red parka as `@Name2`, and `@ghoul`), **no scene image**. Prompt: one replacement sentence per stand-in plus "There is no slate or ochre colour cast anywhere in the scene." | **Worked.** Each stand-in became its own character (woman in a red parka and green sweater; the ghoul), with no swap, merge or duplicate. No ochre or slate tint anywhere. Both walk-ins, stops and turns as designed; she stood still to the end; **no flicker or shift at either entrance**. Cost 24 credits. Without a scene image the look was invented from the prompt (more purple, an arched spiked gate, a domed hill, orange mushrooms), different from tests 16 and 17, but the layout and camera held. Glowing pumpkins on the gate and extra mushrooms were added again. The ghoul's hat tip was not reported. |
| 19 | Same video (`shot2.mp4` from test 18), same two character images (`@ghoul`, `@Woman`), no scene image. Only the prompt changed: four plain paragraphs with no headings, (1) the video as a blocking and camera guide, one job for each attached image, (2) the objects and the two replacement sentences with the colour-cast line, (3) the timed beats, (4) an audio line and a closing look footer ("Dark whimsical atmosphere, soft lighting, purples and blacks with green and orange accents, violet fog ... Single continuous 8-second shot, no scene cuts, no music, no on-screen text"). | **At least as good as test 18.** Identities held, no colour bleed, she stood still, the ghoul's hat tip held (brim touched, hat stayed on), the set was steady across frames. Fewer inventions than test 18 (no extra pumpkin on the gate; mushrooms stayed as small clusters). Cost 24 credits. No flicker. Audio: no music, only whistling wind (the prompt asked for ambience: wind, gate creaks, footsteps). |
| 20 | A different kind of scene: an apartment, 9 s, 27 credits (3 per second). Claude suggested the set from the scene text (8 objects: TV and its stand, desk top, two desk panels, lamp base and shade, bookshelf; one seated figure behind the desk as a standing slate stand-in, `body_h=1.1`, facing the TV; a straight camera push, 35 mm). Hand corrections before the render: a gentler end of the push so the TV and Dev stay in the picture (the first proposal cropped the TV at the left edge at the end; the app's frame check only looks at figures, so it gave no warning), Dev moved back off the desk edge. Omni, the Blender video, a scene image of the room (the first generated keyframe, with the politician already on the TV) and Dev's character image. | **Looks good.** The room, TV, desk, lamp, bookshelf and Dev kept the places the clay gave them, and the look followed the scene image almost exactly. The politician stays on the TV, steady, and gold confetti flecks appear on the screen late in the clip; no stutter, no flicker, no blue tint on Dev. The camera went further than the clay: by about 6 s the TV filled the frame and Dev had left it (it is unclear whether the prompt's "hard push in toward the TV" or the clay's move led; to check). Dev's pose barely changed from the scene image: seated, chin on hand, looking at the camera, not glaring at the TV. |
| 21 | **Workbench renderer (in progress).** The same apartment SHOTS block as test 20, rendered with `ENGINE = 'WORKBENCH'` in the notebook (flat studio shading, no light simulation) instead of Cycles. One variable only: the renderer. Checked in the sandbox with Blender 5.3 under a virtual screen: slate stand-in, hat and grey objects draw correctly, about 1 s a frame. Run in Colab: the whole 9 s shot (three check frames and the video) took about 1 minute. The frames matched the Cycles layout; the camera push and slate figure drew correctly; the figure's body is cropped at the right edge at the end, as in the Cycles clay. | _To fill in: render time, whether Flow keeps layout and camera as well as with the Cycles clay, flicker, colour bleed, credits._ |
| 22 | Test 21 again (Workbench clay, apartment, 9 s, 27 credits) with one change: the camera sentence. Old: "pushes in toward the TV, slow at first and faster through the middle, then settles." New: starts wide on the whole room, one slow gentle push of about two metres, easing in and out, "never gets closer than the end of the reference video", the TV and Dev both fully in the picture at the last frame, "do not zoom in on the TV screen and do not keep moving after the reference ends". | **Fixed the overshoot.** The push is gentle and the TV and Dev stay in the picture to the last frame (the TV grows from about 27% to about 35% of the width; in tests 20 and 21 it filled the frame). Layout, look and the politician on the TV held; no slate tint, no flicker. Dev stays seated and, late in the clip, turns his head a little toward the TV with his chin on his hand. At the end Flow keeps Dev fully in the picture where the clay crops his body. Wording that names the end point and what must still be in frame works; a bare "pushes in toward X" does not. |
| 23 | **Timed acts (to test).** The general motion format is built: any figure takes `acts` (look, turn, lean, nod, shake) with start and end seconds. Suggested first test: the apartment scene again with one added act, `('look', 3, 5, (-1, 0))` (Dev turns his head toward the TV) and a matching sentence in his motion text, to see whether Flow follows a head turn that is in the clay. | _To fill in._ |
| 24 | **Gemini API, edit mode (not Flow).** The test 23 clay (Workbench, Dev's head turn at 3 to 5 s) uploaded inline as base64 with the Room image and Dev's image to `gemini-omni-1.2-flash` through `POST /v1beta/interactions` from a browser page, at 360p and 8 s, with the attach-order prompt of test 23 (no @, "the first attached image is the scene, Room"). About $0.18 and 25 s. A follow-up edit by `previous_interaction_id` ("make the lamp warmer") was also run. | **Worked from the browser** with no server: inline upload, a Files API upload with the upload address readable, a result by address that downloaded, all with no CORS block. Layout and camera held (TV left, desk and Dev right, a push-in that grows the TV), the politician from the Room image came back correctly (the thing that went wrong in the Flow run of test 23), the cold cyan spill from the TV is there, and Dev looks at the camera first and then turns his head toward the TV and keeps watching. The follow-up edit kept the room and people but changed the framing: the camera had moved further and a lamp sat in the middle of the picture, so a follow-up edit does not guarantee the same camera. Not yet judged: audio, flicker in motion, 720p quality. |
| 25 | **Gemini API from the app's panel, first runs on scene 8** (apartment, 9 s, Workbench clay, Room and Dev images, 360p, about $0.18 each). The panel first sent `duration` (the scene's length) with the clay. | With `duration` the answer was **the grey clip followed by the new clip** in one 18 s file (the restyle is the second half). Leaving `duration` out in edit mode gave **only the new clip**. The app now sends none, and still plays from the new part and can cut it out if a file comes back with both. |
| 26 | **Prompt fixes on scene 8 through the API**, one change at a time at 360p (about $1.68 in all). (a) Camera end 2 m from the TV: Dev was cropped at the right edge, as in the clay, and the push ran a little past the clay's. Pulling the end back (y from -1 to -1.7, a move of about 1.3 m) fixed the framing. (b) The head turn disappeared when the figure's text said "sits still facing the TV" and the image sentence repeated "facing the TV"; it came back with an explicit sentence (looks toward the camera first, turns the head toward the TV between 3 and 5 s). (c) **A second Dev** appeared in the foreground when Dev was named in several sentences with a close portrait attached; one naming, "it shows only what he looks like" and "exactly one person in the video" fixed it. (d) The politician on the TV froze when the prompt said to keep "the person or picture on any screen exactly as in that image" and the TV "does not move"; adding "speaking and gesturing like live television" to the TV's description fixed it. | Final run: layout, camera, one Dev, head turn at the right time and a speaking politician all held. **Open:** a lamp light on the right switched off in the last few frames (fix to try: say the lamp "stays switched on at the same brightness for the whole clip"). The app now writes the one-person line, the look-only image sentence and a does-not-drift line for a moving camera itself (untested on other shots), and has fields for the camera path and each figure's facing and timed actions, so Copy SHOTS carries them. |
| 27 | **The Gemini app (probably Veo, not Omni)** with the same prompt, clay and images, one try. | A strong cinematic look, one Dev, a head turn, the politician right, but the **camera reversed**: it started close and pulled back (the TV went from about 48% to about 37% of the width), the clip was 10 s, and Dev drifted right. It follows the clay's layout loosely and its camera not at all, so use it for a second opinion on the look, not when the camera or timing must hold. It has a daily limit of about 5 videos for this account. |
| 28 | **A wider gap between the TV and the desk in the clay** (scene 8, Workbench, objects moved apart with the object fields; the app's map and numbers made the change). Run through the panel at 360p. | The TV and the desk moved apart as set, and the desk was moved back into frame afterwards. In a different try, a sentence in the prompt about the distance between the two objects produced a **doubled Dev and a re-staged room**, so the app does not write distances between objects into the prompt: move things in the clay instead. |
| 29 | **Clay made on GitHub** (the Actions job running the notebook's Blender Workbench render, 960×540, scene 8) through the panel at 360p, one try. | **Worked.** One Dev behind the desk, the head turn toward the TV at the set time, the politician moving, the lamp on in every frame, the camera push smooth, and the TV and desk staying apart. The first run of the job takes longer (it downloads Blender); later runs are about a minute. |
| 30 | **Clay made in the browser** (three.js in the tab, an H.264 MP4 from WebCodecs, scene 8) through the panel at 360p, two tries with the same prompt and images. | The render itself takes seconds. On a test shot it matched the Blender render frame for frame in shapes, camera move and timings, with grey levels within a few percent. **Try 1: Dev jumped from behind the desk to a large close-up in front, and an extra table lamp appeared.** **Try 2: worked** (one Dev behind the desk, looking at the TV, the picture alive, the lamp on). The same clay giving both results points at Omni's run-to-run variance, not the clay; the GitHub clay was not repeated, so its odds are not known. Repeat a generation once before blaming the render. |
| 31 | **Scene 1, no people, browser clay and a set suggested by Claude** (8 s: extreme macro on a router's red light, a slow dolly back, then a drift wide on a cramped dark apartment; room image attached; one try, resolution and cost not noted). The clay was drawn in the browser from Claude's suggested set: a wall shelf with the router, a bright small sphere for the red light, a dark box for the couch, a side table with a lamp cone, a post and a thin pipe. It was abstract: the router was a flat box on a slab. The panel's amber warnings were the cable bundle and the couch cut by the frame edge (ignored: macro start, scenery) and the cable bundle floating 0.7 m up (left as is). | **Worked, first try.** The macro opening on the red light, the pull-back to a wide, a router on a wall shelf with antennas and hanging cables, the couch at the left, an amber lamp and side table at the right, a bucket at the bottom, peeling wallpaper, a visible falling drip, teal shadows and amber light. Omni kept the layout of the clay and turned each grey shape into the thing the "what it becomes" text named. A grey shape that Claude described only roughly (the "floating" cable bundle) became hanging cables, which suited the shot. No person to place, so none of the figure problems seen in scene 8 could occur. |

A small camera bob seen in Flow came from the Blender reference itself (a vertical sine term), so Flow follows what it is given.

## Per location (build once, reuse)

- A grey ground plane and 3 to 6 landmark objects with different shapes and heights. *Tested with 4.*
- Real-world scale in meters.
- No decor. Flow adds its own set dressing (rooftop edges, skyline, signs, pipes).
- **Describe every object the grey set has** (four in the notebook template), not just some. In test 10 the two unnamed boxes became plain roof vents. The app lists the four objects itself (`src/lib/renderSet.ts`, kept identical to the notebook's list by a test), so the count is never guessed. Their names ("in front of it", "behind it") describe the start of a clip and are only right at the start when the camera moves.
- **Say what each object is in the prompt** (for example "the large central box is a rooftop air-conditioning unit with fan grilles"). If the prompt only says to keep the objects as in the reference, they stay plain blocks (test 5). If it does not mention them and just describes a setting, Flow decides what they become (tests 1 to 4), and may drop or add objects.
- A sun light, so objects cast shadows. Shadows give Flow depth cues.

## Per scene: camera

- One move type: locked off, arc, push-in or crane.
- A constant height and downward angle unless a crane move is intended. Any bob in the reference shows up in the result.
- *Tested:* locked off (4 s and 10 s), a 90-degree arc (4 s), a 360-degree orbit (4 s).
- Frames = seconds x 24.
- Flow may lower the camera toward eye level late in a clip unless the prompt states the angle (see the template).

## Per scene: characters

- Keep a cast list: id, height, silhouette, front marker, start, end and path.
- Stand-in: a cylinder body, a sphere head, and a **cone "nose" on the head to mark the front**. Without a front, the pose is ambiguous. *Tested.*
- A figure that appears partway through (rising out of the ground) caused a small shift of the picture in test 11. A figure present from the first frame was stable in every other test. *One run.*
- Walking pace of about 1.2 m/s. A slow shuffle (0.7 m/s) gave a worse gait. In test 8 the man's pace was about 0.9 m/s over 15 s and he wandered off his path. At 1.2 m/s (test 9) the same walk stayed straight, so the slow pace is the likely cause (an inference). A longer clip at a natural pace needs a longer walk, which needs a wider frame (a farther camera) so the figure does not end up under it.
- A **clear lane**: leave about 2 m between a path and any object. A 0.9 m gap made Flow swerve the figure around the objects.
- Enter and exit at the frame edges, so there is no pop-in. In test 9 both figures curved as they reached the roof edge Flow drew near the ends of their lanes, probably to avoid it (an inference). Make the walk end at or beyond the frame edge, so the figure leaves the picture before it gets there.
- **Check the framing before the full render.** Render one frame at the start, middle and end of the path and make sure the whole figure fits. In test 5 the head was cropped because the lane is close to the camera. Options: a wider lens (for example 35 mm instead of the default 50 mm) or a lane farther from the camera that still keeps the clearance above. *Untested.*
- With several characters, give each a different height and shape (they are all grey), and name each in the prompt by position, size and what they wear. *Tested with two.*
- **Keep each figure's motion to walking.** In test 10 "waving at the man" and "scanning the horizon" coincided with the man stopping and turning to face the woman. Describe any action in a separate clip. *One run, so the cause is a likely one.*
- Keep the line that the figures cross paths, pass without touching and stay separate people. Tests 7 to 9 had it; test 10 did not. *Not tested on its own.*
- **Do not let stand-ins overlap on screen.** Two figures crossing in lanes 1 m apart merged and Flow lost track of one (test 6). With lanes 1.8 m apart they crossed cleanly (test 7). Check one middle frame of the render before generating. *Tested with two figures crossing once; not tested with overlap, more than two, or other lane gaps.*
- A figure whose lane runs toward the camera ends up near the bottom of the frame and its legs may be cropped. Shorten the walk or check a late frame in the preview. *Seen once, cause not confirmed.*
- Optional, *untested:* thin leg cylinders hung from hip pivots that swing in opposite phase, for a stronger gait cue.

## Per scene: props

- **Static props** go in the set and in the prompt's keep-list with positions. Flow dropped an object that the prompt did not name. *Tested.*
- **Carried props:** a marker attached to the stand-in, moving with it, and named in the prompt. *Untested.*
- **Moving props:** their own keyframed path. *Untested.*

## Identity and look

Clay stand-ins carry position and motion, not appearance. The app's anchor images could be attached as image references with the reference video to set how each character looks. A reference video combined with an anchor image of one character worked: the woman matched the image (test 8) and so did a top-hatted figure (test 11). **Attach one view of the character, not a multi-view character sheet.** In test 11 the full four-view sheet came with a cut and up to three copies of the figure, and a single cropped view did not (the other differences between those runs mean this is likely, not proven). *Tested with one image and one character; not tested with an image for each character.*

## Render settings used

- Cycles on the GPU, 1280 x 720, 32 samples, plain grey material, PNG frames, then ffmpeg (libx264, yuv420p, 24 fps) to MP4.
- Blender 4.2 headless from the official Linux tarball, on a Colab L4. About 3.8 s per frame, so about 6 minutes for 96 frames and about 15 minutes for 240.
- Each new Colab runtime downloads Blender again, which adds a few minutes. Keeping the unpacked folder on Drive would avoid that.
- File name: `<scene file tag>_ref.mp4`.

## Flow prompt template

Attach the reference video, then:

```
Restyle this reference video. Keep the camera movement, speed and framing exactly as in the
reference: [move description]. Keep the camera elevated, looking down at the same steady angle
as the reference, [about N degrees], with no horizon visible. All [N] objects in the reference
must remain: [each object, its position and what it is]. [Each character: who, where, direction of travel,
facing, natural walking gait, walks in a perfectly straight line without swerving.]
Look: [style, light, setting]. Clip length: exactly N seconds.
Name the video: [file tag]
```

The length line matters: Flow otherwise generates the shortest clip.

## Checks after generating

1. Is the layout intact and every object present?
2. Did the camera height or angle drift?
3. Does each character's path, facing and speed match?
4. Did anything swerve, merge or swap?
5. Is the length right?

## Known limits and open questions

- 4 s, 10 s and 15 s references were accepted. Whether anything longer is accepted is unknown (third-party API docs suggest a frame limit of about 360 on one Omni model, which is 15 s at 24 fps).
- The credit cost of generating from a reference video was 30 credits for a 10 s clip (test 6), 60 for 15 s with an anchor image (test 9) and 48 for 13 s with an anchor image and a character image (test 11). Each was seen once.
- Other Flow models, as reported by the tester (not tried with a reference video): Veo 3.1 Lite 10 credits per generation, Veo 3.1 Fast 20, Veo 3.1 Quality 100. These are per generation, not per second, and Veo 3.1 renders 8 s clips only (the tester's report), so a 13 s scene like the Barker gate cannot use it. Tried with a reference video: Veo 3.1 Lite refused it with "Video-to-video restyling is not supported by your default model Veo 3.1 - Lite—video editing is only available on Omni models." The reference-video method needs an Omni model. The app's estimate (lib/flowCredits.ts) is for Omni 1.2 Flash, which is the model every test here used (13 s = 48 credits, as measured).
- A lower-resolution reference (960 x 540, 16 samples) worked (tests 6 and 7). Whether Flow keeps that resolution is unknown.
- The Flow to Agent bridge sends text only, so attaching the reference video is a manual step in Flow.
- Stills cannot show smoothness or gait. The motion observations came from the tester.
- How many characters Flow tracks reliably from a reference is unknown.

## Sharing it with other users (idea)

For a templated version other people could run, the Colab side would be a notebook with two cells:

1. **One-time setup cell.** Mounts the user's own Drive and saves the official Blender 4.2 Linux archive (about 340 MB) from blender.org into `MyDrive/BlenderRenders/tools/`. It needs no GPU, so it can run on a CPU runtime while the user waits for a GPU.
2. **Render cell.** Copies that archive from Drive to the runtime, unpacks it (about a minute, much faster than downloading again), builds the scene from the render pack, renders, encodes the MP4 and saves it to the user's Drive.

Notes for sharing:
- Each user keeps their own copy in their own Drive and runs on their own Colab account, quota and GPU availability. Nothing is shared or stored by the app.
- Download Blender from blender.org for each user, rather than hosting a copy.
- Running Blender straight from Drive is slow (thousands of small files), so keep it as one archive and unpack it locally.
- A keep-alive script is not part of this idea: Colab's terms treat idle-timeout workarounds as a violation (check the current FAQ). A render is a running cell, so the session stays alive without one.
- If a user has no GPU, running Blender locally with a real-time engine (EEVEE or Workbench) is an alternative that needs no cloud runtime. *Untested.*

## Where the app would fit

Per scene, the blueprint carries optional staging fields (camera, cast, props, and render numbers for the camera and each figure). The app produces the Flow prompt, the file name and a `SHOTS` block for the notebook template in `docs/templates/render-shots.ipynb`. Running the render in Colab and attaching the video in Flow stay outside the app. Defaults for the render numbers are the settings that held up in tests 7 to 9.

## Advice from another assistant, checked against these tests

Tips passed on by the tester from Gemini. None of these is a finding of this project; this is where each stands.

| Tip | Where it stands |
|---|---|
| Separate overlapping proxies by value or colour | Done for greys: `shade`, and the automatic spread (lib/greySpread.ts). A grey on the ghoul stopped the flip behind the gate in test 14; a shade on the cart is untested in Flow. Distinct *colours*: a `color` on the figure is built and untested (see test 15). |
| Name a coloured proxy as a placeholder to replace, never "the red character", and use a muted colour if a saturated one tints the scene | The app's prompt now says "Replace the solid red placeholder figure, ..., with @Name, keeping its exact position and movement from the video" and adds "There is no red colour cast anywhere in the scene"; `slate` and `beige` are the muted options. Untested. |
| Keep clips to 5 to 8 seconds | Google's recommendation for Flow, not a limit: 4, 10, 13 and 15 s references were all accepted by Omni. Veo is 8 s but refuses a reference video. Shorter clips may well be steadier; not compared. |
| Single-axis, smooth camera moves | Already how every test was built (a locked camera, a push-in, an arc). |
| Match focal length and aspect ratio to Flow | Read as: the Blender lens should agree with the lens the prompt names. The clay camera is 35 mm; the panel notes a prompt that names a different mm. Renders are 16:9. |
| A clean still alongside the video | Done: the middle frame is saved as `shotN_anchor.png` for this. |
| Say what each proxy becomes; do not contradict the video | Done; the prompt names every object and the camera move. Contradictions with the clay (fences and open gates that the clay lacked) were the likely cause of problems in test 13. |
| One or two camera or lens cues at most | Not tested. The panel now notes a prompt with more than two (anamorphic, bokeh, halation, a lens length, ...). The house on the hill changing focus in test 14 is the only hint. |
| Call the character with `@AssetName` | Flow supports it (tester). Not yet used in a test. |
| Refine with one change at a time and "Keep everything else identical" | Not tried. Cost of an edit in Flow is unknown. |

## Test 15

The Barker gate again with the new set, and the ghoul called by his Flow name with an @ in the prompt (`@Ghoul`; the character image was attached as a named Ingredient). Whether the colour or the other clay changes were also used was not reported. The ghoul no longer appeared behind the gate. He briefly disappeared between about 8 and 10 s; the tester suspects the prompt's timing (the rise was said to end at 8.5 s and the hat tip to come at about 10 s, so nothing said he stays there in between). Cost not reported. Before this, with greys only, the ghoul rose behind the gate, a second ghoul appeared in front of it and tipped the hat while the first vanished.

After the prompt was changed (he stays visible and in the same spot once risen; the hat-tip window matches the nod), he no longer vanished, but the picture flickered and the whole scene was redrawn at about 8.10 s. Across tests 11 to 15 every run has a disturbance of the whole picture where the ghoul comes into view (a shift at about 7 s, a double exposure, a vanish at 7.12, a redraw at 8.10), while stand-ins that walked in from the edge of the frame in tests 7 to 9 caused none.

Next (control): the ghoul standing from the first frame, with no rise, to see whether the rise is what disturbs the picture. If it is, the alternative is a ghoul who walks in from the frame edge.

Earlier next step, now done: say in the prompt that once he has risen he stays visible and in the same place until the end, and give the hat tip a window that matches the nod in the clay.

## Test 16

The 8 s walk-in test worked on the first try (see the test table). The ghoul entered from the right edge, stopped beside the right pillar, faced the camera and tipped his hat with the hat staying on. Cost 24 credits.

Next: run the same walk-in at 13 s to see whether length matters; then the colour test (`slate` stand-in with replacement wording). Build `path` and `face_end` figures into the app's SHOTS writer and the suggestion step, so the walk-in no longer needs hand editing.

## Test 17

One muted colour on the stand-in (slate) with replacement wording did not bleed into the result, so a coloured stand-in per character is safe at this strength. Next: a second character in a different muted colour (ochre `(0.381, 0.270, 0.156)`) to see whether two coloured stand-ins keep their identities. Note the app's palette (`src/lib/figureColors.ts`) is brighter than these values (the app's slate is `(0.25, 0.35, 0.55)`); replace it with the muted linear values before relying on it.

## Test 18

Two coloured stand-ins (slate and ochre) with one replacement sentence each kept their identities and did not bleed. Entrances staggered by about 1.7 s, from opposite edges, caused no disturbance. A scene image is not needed for the layout and characters to hold, but without one the place's look changes from run to run; keep attaching one when a scene must match the others.

Next: test the new four-paragraph prompt with a project footer (test 19), and the Workbench STUDIO render (test 20). App work waiting after the colour tests: muted linear palette in `src/lib/figureColors.ts`, `path`/`face_end` figures in the SHOTS writer and the suggestion tool, general timed motion, and the results log.

## Test 19

The four-paragraph prompt with a closing footer and a one-job-per-image line did not hurt anything seen in test 18 and may have reduced the invented extras. To build into the app: a project footer (the look text, stored once per project and appended verbatim), a role line for each attached image, and an audio line (ambience, no music). Cost 24 credits, no flicker. Audio followed the line: no music, whistling wind only; the creaks and footsteps were not reported.

## Test 20

The first scene that is not the haunted gate: an interior with a seated figure and a TV. A scene image that already shows the TV's picture carried that picture into the video. Open: whether the prompt's camera words or the clay's camera set the push (the result pushed in further than the clay); whether a seated stand-in needs the prompt to say where he looks (the result kept the scene image's gaze at the camera).
