# Comfort Zone: music video handoff

A brief for picking up the **Comfort Zone** video in GP Producer. It holds what Gemini worked out from the old video, what needs fixing before the app can use it, text ready to paste into Setup, and the steps from Setup to lip sync. Written 2026-12-08.

## Status

- **Source:** a plan Gemini wrote from the old music video (its full answer is in the appendix).
- **The owner has:** images for every character and environment.
- **The owner wants:** the scenes and prompts developed in GP Producer, with **clay models** keeping the two places consistent from scene to scene, and lip sync on RunPod.
- **Not done yet:** no project exists in the app. Nothing has been generated.

## The song

| | |
| :--- | :--- |
| Title | Comfort Zone |
| Runtime | 3:40 (220 s) |
| Tempo | 148 BPM |
| Genre | Post-grunge / alternative rock |
| Lip syncing | On |

## Open items (blocking)

1. **The full `.lrc` is missing.** Gemini said the timed lyrics were in its ledger, but only the first line of each section is there. The app needs every sung line with a timestamp: they place the scenes, mark the lip-sync scenes and cut the RunPod slices. Get it from Framecut or the song spec's "Timed lyrics", or ask Gemini for "the complete lyrics as an .lrc file, every sung line with [mm:ss.xx] timestamps, backing vocals in parentheses". Then check it by ear on Setup.
2. **How the band images are set up.** If there is one image per member, ask Claude for the guitarist, bassist and drummer as **separate character anchors**, so each stays the same person across scenes. Gemini lumped them into one `@Char_Band` anchor.

## Where Gemini's ledger breaks the app's rules

GP Producer's Blueprint (Claude) rewrites the ledger, so these get fixed there. Don't copy Gemini's table into the app.

- **Scene 15 is 28 s.** Flow's longest clip is 15 s, or up to 19 s with a 3 to 4 s extension. It must become two scenes.
- **"10 s base covers an 8 s window" is not how it works.** A clip is as long as its scene: scene 6 is an 8 s clip.
- **Most "extensions" are really a second shot.** In the app an extension is 3 or 4 s, used only when a move has to finish, with a stated reason. The rest of each idea belongs in the scene's base prompt.
- **Scene 1 has a lyric but is marked "no lip sync".** The app decides lip sync from the lyrics, the audio brief and who is on screen.
- **Lip-sync scenes by Gemini's count:** 03, 04, 05, 08, 10, 12, 13, 14 and 15. Expect the app's list to differ once the real `.lrc` is in.

## Steps in GP Producer

1. **Setup**
   - Paste or upload the `.lrc`, then enter `3:40` as the runtime.
   - Leave **Lip syncing** on.
   - Paste the five vision boxes and the audio brief below.
   - Add the song (and a vocal stem, if you have one) under Local audio.
2. **Blueprint**
   - Choose **Long takes (12–15 s)**, then click **Generate blueprint**.
   - On each anchor card, click **Upload** to use the owner's own images. On the vocalist, click **Make character sheet**.
3. **Clay models (continuity)**
   - On the two environment anchors (the suburban cul-de-sac, and the glass box in the warehouse), click **Build the clay model with Claude**.
   - Every scene set in that place then shares one grey set: houses, street, the cube and the mic stand stay in fixed places. Storyboard frames are drawn from its grey stills.
   - On Production, tick **This scene starts from a Blender reference video** on a scene to render its grey camera move as Flow's reference video.
4. **Production:** make each scene in Flow, or with the Gemini API, from the frame and the references.
5. **Lip sync:** use **Lip-sync all on RunPod** (Post tab) or **Lip-sync on RunPod ($0.25)** on a scene. It runs InfiniteTalk at 720p, takes about 2 minutes, and the result becomes the scene's clip.
6. **Assembly:** use **Save clips to Drive**, then Framecut's **Place clips from Drive…**.

## Anchors (from Gemini; the owner has images for these)

- **Characters**
  - **Lead vocalist:** male, late 20s to early 30s, expressive eyes, messy dark hair, dark distressed denim/streetwear jacket. Sings conversationally in the verses and belts with strain in the choruses and bridge.
  - **Band:**
    - lead guitarist (power chords, headbanging, sunburst electric guitar)
    - bassist (shouts call-and-response backing vocals into a second mic)
    - drummer (punchy grooves, crash cymbals)
  - **Mannequin silhouettes:** featureless, motionless figures on the suburban lawns and outside the glass box.
- **Environments**
  - **Uncanny suburban street:** a twilight cul-de-sac with wet asphalt, identical empty houses with glowing yellow windows, manicured hedges, ground mist and streetlamps. The sky goes from bruised purple to radioactive magenta-amber.
  - **Glass specimen box:** a glowing acrylic/glass cube in a pitch-black industrial warehouse, with ankle-deep fog, cyan and amber beams, and clinical overhead surgical lamps.
- **Props**
  - a glowing smartphone
  - a vintage chrome condenser mic on a metal stand
  - a sunburst electric guitar
  - a red laser measurement grid (bridge)

## Paste into Setup

**Narrative arc**
```
A post-grunge psychological simulation thriller. The singer is trapped in an artificial reality that alternates between two worlds: an uncanny, deserted suburban cul-de-sac (identical houses, manicured hedges that turn out to be fake, featureless mannequin silhouettes standing motionless on the lawns) and a glass specimen cube in a pitch-black warehouse where the full band (guitarist, bassist, drummer) performs while shadowy figures watch from outside. Intro: he sits alone on a curb at night, lit by his phone, then looks up into the camera. Verse 1: walking the street, he touches a hedge that glitches like a plastic tarp; the silhouettes watch. Chorus 1: the band explodes inside the glass box. Verse 2: the sky turns radioactive magenta-amber; he walks, then sprints, and the silhouettes turn their heads in unison. Chorus 2: he presses his hands and face against the glass; the camera pulls back to reveal the observers. Bridge: from overhead, on his knees, red laser measurement grids on his torso, smoke rising. Pre-chorus: the two worlds flicker in double exposure, faster and faster, ending in a white flash. Final chorus: the cube shatters outward in slow motion and the band plays at full force in falling glass. Outro: the band plays on the wet asphalt among the shards; on the final drum stop they vanish, leaving the guitar leaning on the mic stand in a frozen wide shot.
```

**Visual tone**
```
35mm anamorphic film: lens flares, halation, shallow depth of field, film grain. Clinical surgical lighting in the box, CRT scanlines and 16mm film burn as glitch accents. Camera: a still observational frame at first, smooth Steadicam backward tracking and 360-degree orbits in the street, kinetic handheld weaving and whip-pans inside the glass box, an overhead rotating push-in for the bridge, a static wide shot for the outro.
```

**Mood**
```
Claustrophobic, paranoid, alienated and raw, escalating from eerie isolation to high-voltage catharsis and then abrupt silence.
```

**Color palette**
```
Cold cyan and slate with bruised-purple shadows at first; high-contrast cyan against fiery amber in the glass box; the sky shifts to radioactive magenta-amber from verse 2 on; red laser lines in the bridge.
```

**Film aesthetic**
```
Gritty 2020s post-grunge music video on 35mm anamorphic, with CRT and 16mm glitch artifacts, double exposures between the two worlds in the pre-chorus.
```

**Audio brief** (paste into "Paste Gemini's answer")
```
Comfort Zone. Post-grunge / alternative rock, 148 BPM, 3:40.
Sections:
00:00.00–00:15.12 Intro, quiet, solo vocal line "I'm living outside of my comfort zone".
00:15.12–00:27.04 Instrumental intro, full band explodes in. No singing.
00:27.04–00:51.68 Verse 1, conversational lead vocal.
00:51.68–01:12.71 Chorus 1, belted lead vocal; the bassist shouts call-and-response backing vocals.
01:12.71–01:48.40 Verse 2, lead vocal.
01:48.40–02:15.82 Chorus 2, belted, bassist backing vocals.
02:15.82–02:30.76 Bridge, strained lead vocal.
02:30.76–02:57.78 Pre-chorus, intense vocal over a building snare roll that peaks at 02:57.78.
02:57.78–03:26.00 Final chorus, maximum energy.
03:26.00–03:40.00 Outro, heavy syncopated riff, no singing, ends on one sharp drum stop at 03:40.
Singing stop tags: [INSTRUMENTAL] at 00:15.12, [INSTRUMENTAL] at 03:26.00.
```

## RunPod lip sync: where the feature stands

- **Built and live (version bd82a74):**
  - the RunPod key in Settings, with a free **Check RunPod** button
  - **Lip-sync on RunPod ($0.25)** on each LIP-SYNC scene
  - **Lip-sync all on RunPod** on the Post tab
- **How it works:**
  - The scene's frame (or its clip's first frame) and its masked audio slice go to RunPod's public InfiniteTalk endpoint at 720p, as temporary Google Drive links that the app deletes afterwards.
  - The result becomes the scene's clip, marked lip-synced.
  - Code: `src/lib/api/runpod.ts`, `src/lib/runpodScene.ts`, `src/lib/driveTemp.ts`, `src/components/production/RunpodLipSync.tsx`, `src/components/post/SlicePackPanel.tsx`.
- **Results from the notebook:** 720p moved the mouth well, at $0.25 and about 2 min 12 s for a 10-second scene. 480p barely moved it. The stem's quality limits how well the words are pronounced.
- **Not confirmed in a real browser:**
  1. whether `api.runpod.ai` accepts calls from a web page (Check RunPod answers this)
  2. whether the finished video can be downloaded by the page (if not, the status line shows **Open the video**, and **Add the lip-synced video** takes the file)
  3. whether the result host is allowed by the app's content security policy (it allows `*.runpod.ai` and `*.runpod.io`)
- **Tested 2026-12-08:** the browser reaches api.runpod.ai, and a run worked end to end. RunPod's health check answers 401 even for a good key, so Check RunPod no longer judges the key. The finished video's server (image.runpod.ai) only allows `https://console.runpod.io` (CORS), so the page can't download it. Fix: the user's own Cloudflare Worker relay (`src/lib/runpodRelayWorker.js`, address in Settings); without it, the video plays in the app to be saved by hand.
- **Confirmed 2026-12-08:** the relay is deployed, Check relay answered, and the first result came in by its link as the scene's clip. The whole path works in the browser.
- **Next:** run a scene start to finish with the relay set, then Lip-sync all on RunPod once the Comfort Zone scenes have frames.

## Appendix: Gemini's ledger (as given; see the fixes above)

## 3. SCENE LEDGER & TIMESTAMPD DIRECTION

| Scene ID & File Tag | Timestamp | Section & Lyrics | Lip-Sync | Duration | Anchor Assets | Google Flow Base Prompt (10s) | Extension Prompt (if >10s) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Scene 01**<br>`01_Intro_00-15.mp4` | `00:00.00 – 00:15.12` | **Intro**<br>*"I'm living outside of my comfort zone..."* | ❌ NO | 15s | `@Char_Vocalist`<br>`@Env_Suburbs`<br>`@Prop_Phone` | `Generate a 16:9 video: Cinematic wide shot using attached character and street environment. Vocalist sits alone on suburban curb at night holding glowing smartphone illuminating his face. Eerie quiet atmosphere, slow camera push-in.` | `Extend the video: Vocalist looks up slowly from phone screen directly into the camera with an uneasy expression as streetlamps flicker.` |
| **Scene 02**<br>`02_BandIntro_15-27.mp4` | `00:15.12 – 00:27.04` | **Instrumental Intro**<br>*(Full band explosion)* | ❌ NO | 12s | `@Char_Band`<br>`@Env_GlassBox` | `Generate a 16:9 video: Explosive band performance inside glowing glass specimen box in dark warehouse. High-energy rock energy, drummer slamming cymbals, guitarist heavy power chords, cyan/amber strobe lighting.` | `Extend the video: Handheld camera orbits rapidly around lead singer grabbing mic stand as intense fog swirls around his boots.` |
| **Scene 03**<br>`03_Verse1A_27-39.mp4` | `00:27.04 – 00:38.36` | **Verse 1A**<br>*"This place doesn't look familiar..."* | 🎤 YES | 12s | `@Char_Vocalist`<br>`@Env_Suburbs` | `Generate a 16:9 video: Steadicam backward tracking shot leading vocalist down middle of uncanny suburban sidewalk. He sings conversationally, reaches out hand, and touches a manicured green hedge.` | `Extend the video: The hedge glitches like fake plastic tarp on touch. Vocalist pulls back hand in shock, looking confused and shaking his head.` |
| **Scene 04**<br>`04_Verse1B_39-51.mp4` | `00:38.36 – 00:51.68` | **Verse 1B**<br>*"The air seems empty..."* | 🎤 YES | 13s | `@Char_Vocalist`<br>`@Env_Suburbs`<br>`@Char_Silhouettes` | `Generate a 16:9 video: 360-degree orbiting camera shot in misty suburban street. Vocalist stops in center, lightly clawing at temples as if scraping off static while silhouettes watch on lawns.` | `Extend the video: Camera tilts into accelerating Dutch angle. Vocalist grabs both sides of his head and screams silently toward sky in panic.` |
| **Scene 05**<br>`05_Chorus1A_51-04.mp4` | `00:51.68 – 01:04.62` | **Chorus 1 (Part 1)**<br>*"I'm living outside of my comfort zone..."* | 🎤 YES | 13s | `@Char_Vocalist`<br>`@Char_Band`<br>`@Env_GlassBox` | `Generate a 16:9 video: Gritty 2020s rock music video shot inside foggy glass box. Vocalist belts anthemic lines into chrome mic while bassist shouts backing vocals in background under amber strobes.` | `Extend the video: Fast handheld camera whip-pans to guitarist headbanging violently, then pans back to singer gripping mic stand with both hands.` |
| **Scene 06**<br>`06_Chorus1B_04-12.mp4` | `01:04.62 – 01:12.71` | **Chorus 1 (Part 2)**<br>*"I really need some way to depart..."* | ❌ NO | 8s | `@Char_Band`<br>`@Env_GlassBox`<br>`@Prop_Guitar` | `Generate a 16:9 video: Low-angle extreme close-up inside acrylic box. Guitarist shredding power chords and drummer hitting crash cymbals while singer steps to glass wall in cyan/amber strobe lighting.` | *(No extension needed - 10s base covers 8s window)* |
| **Scene 07**<br>`07_Verse2A_12-22.mp4` | `01:12.71 – 01:22.72` | **Verse 2 (Part 1)**<br>*"The world's a different color..."* | ❌ NO | 10s | `@Char_Vocalist`<br>`@Env_Suburbs` | `Generate a 16:9 video: Slow low-angle camera push-in on vocalist standing in street as twilight sky shifts rapidly into radioactive magenta-amber, casting neon shadows across asphalt and identical houses.` | *(No extension needed - 10s base covers 10s window)* |
| **Scene 08**<br>`08_Verse2B_22-36.mp4` | `01:22.72 – 01:36.84` | **Verse 2 (Part 2)**<br>*"Surrounded by the uncanny..."* | 🎤 YES | 14s | `@Char_Vocalist`<br>`@Env_Suburbs` | `Generate a 16:9 video: Smooth side-profile tracking camera following vocalist walking restlessly down center of suburban street under magenta sky past empty identical houses as mist swirls around boots.` | `Extend the video: Vocalist stops walking, looks directly up toward glowing sky with desperate expression, wiping brow nervously on "Kiss this place goodbye."` |
| **Scene 09**<br>`09_Verse2C_36-48.mp4` | `01:36.84 – 01:48.40` | **Verse 2 (Part 3)**<br>*"No one in charge..."* | ❌ NO | 12s | `@Char_Vocalist`<br>`@Env_Suburbs`<br>`@Char_Silhouettes` | `Generate a 16:9 video: Fast low-angle tracking shot parallel to vocalist sprinting down street under magenta sky as mannequin silhouettes on lawns turn heads in unison to follow him.` | `Extend the video: Vocalist leaps upward toward glowing sky at end of street while camera tilts sharply up into the light.` |
| **Scene 10**<br>`10_Chorus2A_48-02.mp4` | `01:48.40 – 02:03.00` | **Chorus 2 (Part 1)**<br>*"I'm living outside of my comfort zone..."* | 🎤 YES | 14s | `@Char_Vocalist`<br>`@Env_GlassBox`<br>`@Char_Silhouettes` | `Generate a 16:9 video: High-grit 35mm film shot inside glass box with blinding white rim-light. Vocalist presses hands and face against glass wall singing through condensation as camera pulls back.` | `Extend the video: Camera continues smooth pullback outside glass cube, revealing dark shadowy warehouse observers watching band thrash inside.` |
| **Scene 11**<br>`11_Chorus2B_02-15.mp4` | `02:03.00 – 02:15.82` | **Chorus 2 (Part 2)**<br>*"I really need some way..."* | ❌ NO | 13s | `@Char_Band`<br>`@Env_GlassBox` | `Generate a 16:9 video: Medium close-up inside acrylic box with cyan/amber halation lighting. Bassist and guitarist headbanging heavily while singer belts anthemic lines with intense passion.` | *(No extension needed - 10s base covers window)* |
| **Scene 12**<br>`12_Bridge_15-30.mp4` | `02:15.82 – 02:30.76` | **Bridge**<br>*"The air suffocating, trapped in glass..."* | 🎤 YES | 15s | `@Char_Vocalist`<br>`@Env_GlassBox`<br>`@Prop_Lasers` | `Generate a 16:9 video: Overhead rotating top-down camera looking into glass roof in surgical lighting. Vocalist on knees gasping and singing as red laser measurement grids project onto his torso.` | `Extend the video: Dense white smoke rises to vocalist's chest as camera pushes closer while he reaches up toward camera in desperation.` |
| **Scene 13**<br>`13_PreChorusA_30-44.mp4` | `02:30.76 – 02:45.50` | **Pre-Chorus (Part 1)**<br>*"I feel extreme discomfort..."* | 🎤 YES | 14s | `@Char_Vocalist`<br>`@Env_Suburbs`<br>`@Env_GlassBox` | `Generate a 16:9 video: Locked-off camera on vocalist with CRT scanlines and camera shake. Rapidly flickering double-exposure between glass box and suburban street as facial features glitch.` | `Extend the video: Flickering accelerates into chaotic blur over singer's face during building snare roll, ending in bright flash.` |
| **Scene 14**<br>`14_PreChorusB_44-57.mp4` | `02:45.50 – 02:57.78` | **Pre-Chorus (Part 2)**<br>*"I'm living deep outside..."* | 🎤 YES | 13s | `@Char_Vocalist`<br>`@Env_Suburbs`<br>`@Env_GlassBox` | `Generate a 16:9 video: Strobe-lit cross-fade sequence between suburban street and glass box with camera shake as vocalist sings intensely during snare climax.` | `Extend the video: Rapid cuts build tension to maximum peak, ending abruptly on bright white lens flare right before chorus drop.` |
| **Scene 15**<br>`15_FinalChorus_57-26.mp4` | `02:57.78 – 03:26.00` | **Final Chorus**<br>*"I'm living outside of my comfort zone..."* | 🎤 YES | 28s | `@Char_Vocalist`<br>`@Char_Band`<br>`@Env_GlassBox` | `Generate a 16:9 video: Glass specimen cube shatters outward in slow-motion flying shards as band plays at maximum energy amidst swirling smoke and streetlamps under strobing cyan/amber lights.` | `Extend the video: Handheld camera charges toward band, whip-panning rapidly across guitarist, drummer, and singer belting amidst falling glass debris.` |
| **Scene 16**<br>`16_Outro_26-40.mp4` | `03:26.00 – 03:40.00` | **Outro**<br>*(Heavy syncopated riff & final stop)* | ❌ NO | 14s | `@Char_Band`<br>`@Env_Suburbs`<br>`@Prop_Guitar` | `Generate a 16:9 video: Band plays heavy syncopated final riff on wet asphalt surrounded by shattered glass with staccato shutter strobing and fast jerky zoom-ins.` | `Extend the video: On final sharp drum stop, band vanishes instantly into thin air, leaving electric guitar leaning against mic stand vibrating slightly in frozen static wide shot.` |
