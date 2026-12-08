# Ideas for after the full video

Ideas the user asked to keep, to pick up once every scene of the current video is done.

## Grey 3D stills of each scene for continuity in the anchor frames (asked 2026-12-08)

Design each scene as a still 3D image too, and pass it with the prompt when generating the scene's anchor frame, so the scenes' layouts agree with each other.

Suggested order:

1. **One shared set per location.** Scenes 1, 2, 3 and 8 are all the apartment, but each has its own set suggested by Claude with its own layout (scene 3's room came out about 8 m wide, far larger than the cramped flat in the frames). One apartment set, with the couch, shelf, TV, lamp, bucket and door always in the same place, keeps the room's layout the same in every scene; each scene then adds only its camera, figures and any props of its own.
2. **A grey still from each scene's camera.** The browser renderer (`src/lib/clay/`) already draws a set from any camera, so the first frame of each scene's move is free to make.
3. **Test it once** before building more: send the still with the place and character anchors to the frame model on a scene that is already done (scene 3), and see how closely the frame follows the layout and the camera angle.
4. **Wire it into frame generation** if the test holds.

Status (2026-12-08): done. Each Environment anchor has a clay model, used by every scene that calls for that environment; each scene's grey still is drawn under its frame, and Generate frame sends it first (step 4, on the user's go-ahead, before the scene 3 test was run). The first frames made this way are still to be logged in docs/RENDER_PACK.md.

Why: in test 33 the start of the generation matched the room image almost exactly because the frame happened to agree with the clay; where they disagreed (the TV already on), the image won. A frame made from the clay's own first frame removes most such conflicts.

## Lip sync to the real song, scene by scene

Status (2026-12-08): built. Per-scene audio slices masked to where the on-screen singer sings (src/lib/audioSlice.ts), an optional vocal stem on Setup, the clip played muted against its slice, **Add the lip-synced video**, the pack on the Post tab with a LatentSync Colab notebook (docs/templates/lipsync-shots.ipynb), and two one-call Gemini Omni tests (Spike 0: audio as its own part; audio inside an edited video). Omni test A (audio as its own part), run 2026-12-08: refused with a 400, "audio input modality is not enabled": closed until Google enables audio input. Omni test B (audio inside the video to edit), 2026-12-08: refused for "sensitive words" with the lip-sync wording and with plain wording that mentioned a person singing; with "Animate this still picture into a short, gentle video shot: slight natural movement, same framing and light, the camera holds still. Keep the audio of this video exactly as it is." it went through with the song but came back as the still frame with the audio and nothing moving. So Omni gives no lip sync to the user's audio either way: the Colab notebook is the route. Notebook, 2026-12-08: LatentSync 1.5 ran on a T4 (after install fixes) on a close-up with a vocal stem, GUIDANCE 2.5, STEPS 30: the mouth barely moves; it redraws lips sized for speech, not singing. Added a third cell, InfiniteTalk (Wan2.1-I2V-14B with audio; quantized single-GPU, its own Python 3.10 env with flash-attn 2.7.4 wheel; 8-step int8 model by default, which appears to have FusionX merged: unconfirmed), for L4/A100: not run yet. If InfiniteTalk works but is not enough, the next candidate is LongCat-Video-Avatar 1.6 (meituan-longcat/LongCat-Video; same team; Whisper-large audio; documented only on 2 GPUs). InfiniteTalk on a Colab L4 (int8 8-step model, offloaded), first run 2026-12-08: worked. The singer mouths the words; the user judged the vocal stem's quality the only limit. 896x448, 25 fps. About 277 s a step, 37 min a 3-second piece, 155 min for the 10-second scene: too slow for whole songs. The user chose RunPod's public InfiniteTalk endpoint ($0.25 a video at 480p, flat; fal and WaveSpeed rejected on price): notebook cell 5, inputs passed as temporary Drive links; first run 2026-12-08: worked, 10-second scene in about 2 minutes, charged $0.25. The cell now sends all scenes at once. At 480p the mouth barely moved (640x360). At 720p it worked a lot better, and was charged $0.25, not the listed $0.50: 720p is now the cell's default. Added a cell for a rented 48 GB RunPod pod (JupyterLab) with the L4's recipe, no offloading: speed not measured yet. A paid lip-sync API in the browser (Sync.so, fal.ai) is not wired: both want the key kept off the browser (a server proxy), which this app does not have.

## Editor timeline export (or an editor MCP)

Place each scene's clip at its start time over the song automatically.

- Simplest: export a timeline file from the app, either FCPXML (Final Cut and Resolve), an EDL (Premiere and Resolve), or a Resolve Python script, with clips named by file tag.
- Later: look at the community MCPs. DaVinci Resolve's are built on its official scripting API, so they're probably the most solid; some features need the paid Resolve Studio. Premiere's use a plugin. CapCut has only unofficial draft-file projects such as CapCutAPI/VectCutAPI, which may break.
- Framecut already places clips from Drive, so check whether that's enough first.
